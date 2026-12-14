// ניהול מנהלים מתוך האתר: רשימה, הוספה והסרת הרשאה.
// כל שינוי דורש את הסיסמה של המנהל המחובר, כדי שמחשב שנשאר פתוח לא יספיק להוספת מנהל.
// אי אפשר להסיר את עצמך, ולכן תמיד נשאר לפחות מנהל אחד. seed:admins נשאר לשעת חירום
import { requireAdmin } from '../guards.js'
import { hashPassword, verifyPassword } from '../password.js'
import { UUID_PATTERN } from '../validators.js'
import { clientIp } from '../limiter.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MIN_ADMIN_PASSWORD = 10
const MAX_PASSWORD = 200
const clean = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '')

export async function adminAccountRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)
  const strict = { config: { rateLimit: { max: app.authRateLimitMax, timeWindow: '1 minute' } } }

  // מחזיר true אם נשלחה כבר תשובת שגיאה
  async function rejectBadPassword(request, reply) {
    const password = typeof request.body?.currentPassword === 'string' ? request.body.currentPassword : ''
    const key = `admin-confirm:${request.user.id}`
    const ip = clientIp(request)
    if (app.loginLimiter.isBlocked(ip, key)) {
      reply.code(429).send({ error: 'יותר מדי ניסיונות כושלים. נסו שוב בעוד כמה דקות' })
      return true
    }
    if (!password || password.length > MAX_PASSWORD || !(await verifyPassword(password, request.user.password_hash))) {
      app.loginLimiter.recordFailure(ip, key)
      // 400 ולא 401, כדי שהאתר לא יתייחס לזה כניתוק
      reply.code(400).send({ error: 'הסיסמה שלך שגויה' })
      return true
    }
    app.loginLimiter.recordSuccess(ip, key)
    return false
  }

  const audit = (actorId, action, entityId, after) => pool.query(
    'INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after) VALUES ($1, $2, \'user\', $3, NULL, $4)',
    [actorId, action, entityId, after],
  )

  app.get('/admins', async request => {
    const { rows } = await pool.query(
      `SELECT id, username, email, first_name, last_name, disabled, last_login_at FROM users
       WHERE role = 'admin' ORDER BY created_at`,
    )
    return { admins: rows.map(row => ({ ...row, self: row.id === request.user.id })) }
  })

  app.post('/admins', strict, async (request, reply) => {
    if (await rejectBadPassword(request, reply)) return reply
    const body = request.body || {}
    const email = clean(body.email).toLowerCase()
    if (!EMAIL_PATTERN.test(email)) return reply.code(400).send({ error: 'כתובת המייל אינה תקינה' })

    const existing = await pool.query(
      `SELECT id, role FROM users WHERE lower(email) = $1 ORDER BY (role = 'admin') DESC`, [email],
    )
    if (existing.rowCount > 0) {
      const target = existing.rows[0]
      if (target.role === 'admin') return reply.code(409).send({ error: 'הכתובת הזו כבר שייכת למנהל' })
      // מייל משותף: אסור לנחש איזה חשבון להפוך למנהל
      if (existing.rowCount > 1) return reply.code(409).send({ error: 'יש כמה חשבונות עם הכתובת הזו. להוספת מנהל השתמשו בכתובת אחרת' })
      // חשבון קיים הופך למנהל רק באישור מפורש, והסיסמה שלו לא משתנה
      if (body.promote !== true) return reply.code(409).send({ error: 'כבר קיים חשבון עם הכתובת הזו', exists: true })
      await pool.query(`UPDATE users SET role = 'admin', disabled = false WHERE id = $1`, [target.id])
      await pool.query('DELETE FROM sessions WHERE user_id = $1', [target.id])
      await audit(request.user.id, 'grant_admin', target.id, { email })
      return { success: true, promoted: true }
    }

    const firstName = clean(body.firstName).slice(0, 60)
    const lastName = clean(body.lastName).slice(0, 60)
    if (!firstName) return reply.code(400).send({ error: 'יש למלא שם פרטי' })
    const password = typeof body.password === 'string' ? body.password : ''
    if (password.length < MIN_ADMIN_PASSWORD || password.length > MAX_PASSWORD) {
      return reply.code(400).send({ error: `סיסמה למנהל צריכה להכיל לפחות ${MIN_ADMIN_PASSWORD} תווים` })
    }
    const passwordHash = await hashPassword(password)
    const base = `${firstName} ${lastName}`.replace(/@/g, '').trim() || 'מנהל'
    let username = base
    for (let suffix = 2; suffix < 200; suffix += 1) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO users (username, email, password_hash, role, first_name, last_name, subscription_status)
           VALUES ($1, $2, $3, 'admin', $4, $5, 'active') RETURNING id`,
          [username, email, passwordHash, firstName, lastName],
        )
        await audit(request.user.id, 'create_admin', rows[0].id, { email })
        return { success: true, username }
      } catch (error) {
        if (error.code !== '23505') throw error
        username = `${base} ${suffix}`
      }
    }
    return reply.code(500).send({ error: 'לא הצלחנו ליצור שם משתמש, נסו שוב' })
  })

  // הסרת הרשאת ניהול: החשבון נשאר (כחשבון רגיל) ולא נמחק
  app.post('/admins/:id/revoke', strict, async (request, reply) => {
    const { id } = request.params
    if (!UUID_PATTERN.test(id)) return reply.code(400).send({ error: 'מזהה משתמש לא תקין' })
    if (await rejectBadPassword(request, reply)) return reply
    if (id === request.user.id) return reply.code(400).send({ error: 'אי אפשר להסיר את ההרשאה של עצמך' })
    const { rowCount } = await pool.query(`UPDATE users SET role = 'student' WHERE id = $1 AND role = 'admin'`, [id])
    if (rowCount === 0) return reply.code(404).send({ error: 'המנהל לא נמצא' })
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [id])
    await audit(request.user.id, 'revoke_admin', id, null)
    return { success: true }
  })
}
