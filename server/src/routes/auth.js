import { config } from '../config.js'
import { hashPassword, verifyPassword } from '../password.js'
import {
  clearSessionCookie, createSession, destroyOtherSessions, destroySession, publicUser, setSessionCookie,
} from '../auth.js'
import { requireAccount } from '../guards.js'
import { MIN_ADMIN_PASSWORD } from './admins.js'
import { readSubscriptionSettings } from '../subscriptionSettings.js'
import { clientIp } from '../limiter.js'
import { deleteUserAccount, exportUserData } from '../userData.js'
import { buildChangedMail, buildResetMail, createResetToken, findValidReset } from '../passwordReset.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD = 6
const MAX_PASSWORD = 200
// מייל אחד יכול לשמש כמה חשבונות (תאומות, אחיות). התקרה מגבילה את מספר אימותי הסיסמה בכניסה
const MAX_ACCOUNTS_PER_EMAIL = 20
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
export const TERMS_VERSION = '2026-12.2'
const clean = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '')

// ללא הבדל בהודעה בין "משתמש לא קיים" ל"סיסמה שגויה", כדי לא לחשוף אילו משתמשים קיימים
const BAD_LOGIN = { error: 'שם משתמש או סיסמה שגויים' }

export default async function authRoutes(app) {
  const { pool } = app
  const strict = { config: { rateLimit: { max: app.authRateLimitMax, timeWindow: '1 minute' } } }

  app.post('/register', strict, async (request, reply) => {
    const body = request.body || {}
    const firstName = clean(body.firstName)
    const lastName = clean(body.lastName)
    const city = clean(body.city)
    const email = clean(body.email).toLowerCase()
    const phone = clean(body.phone)
    const password = typeof body.password === 'string' ? body.password : ''

    if (body.acceptTerms !== true) return reply.code(400).send({ error: 'יש לאשר את תנאי השימוש ומדיניות הפרטיות' })
    if (!(await app.verifyTurnstile(body.turnstileToken, clientIp(request)))) {
      return reply.code(400).send({ error: 'אימות האבטחה נכשל, נסו שוב' })
    }
    if (!firstName || !lastName) return reply.code(400).send({ error: 'יש למלא שם פרטי ושם משפחה' })
    if (!EMAIL_PATTERN.test(email)) return reply.code(400).send({ error: 'כתובת המייל אינה תקינה' })
    if (password.length < MIN_PASSWORD) return reply.code(400).send({ error: `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD} תווים` })
    if (password.length > MAX_PASSWORD) return reply.code(400).send({ error: 'הסיסמה ארוכה מדי' })

    // חשבון נוסף עם אותו מייל נפתח רק באישור מפורש, כדי שמי ששכחה שנרשמה לא תפתח בטעות חשבון כפול
    const existing = await pool.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])
    if (existing.rowCount >= MAX_ACCOUNTS_PER_EMAIL) {
      return reply.code(409).send({ error: 'יש כבר הרבה חשבונות עם כתובת המייל הזו. אפשר לפנות למנהל המערכת' })
    }
    if (existing.rowCount > 0 && body.anotherAccount !== true) {
      return reply.code(409).send({ error: 'כבר קיים חשבון עם כתובת המייל הזו', emailExists: true })
    }

    // שם משתמש אוטומטי מהשם המלא (השרת קובע אותו ולא הלקוח, כדי שלא ינחשו כתובת מייל של אחר).
    // כשיש כמה תלמידים עם אותו שם מתווסף מספר סידורי
    const base = `${firstName} ${lastName}`.replace(/@/g, '').trim().slice(0, 80) || 'תלמיד'
    const passwordHash = await hashPassword(password)
    // תאריך סיום הניסיון נקבע ונשמר בהרשמה, כך ששינוי ברירת המחדל בניהול לא משפיע על מי שכבר נרשם
    const { trialDays } = await readSubscriptionSettings(pool)
    const trialUntil = new Date(Date.now() + trialDays * 86400000)
    let username = base
    for (let suffix = 2; suffix < 200; suffix += 1) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO users (username, email, password_hash, first_name, last_name, city, phone, birth_date, terms_accepted_at, terms_version, subscription_until)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), $9, $10) RETURNING *`,
          [username, email, passwordHash, firstName, lastName, city, phone, clean(body.birthDate), TERMS_VERSION, trialUntil],
        )
        const user = rows[0]
        const session = await createSession(pool, user.id, request.headers['user-agent'], user.role)
        setSessionCookie(reply, session.token, session.expiresAt)
        return { success: true, user: publicUser(user) }
      } catch (error) {
        if (error.code !== '23505') throw error
        username = `${base} ${suffix}`
      }
    }
    return reply.code(500).send({ error: 'לא הצלחנו ליצור שם משתמש, נסו שוב' })
  })

  app.post('/login', strict, async (request, reply) => {
    const identifier = clean(request.body?.identifier).toLowerCase()
    const password = typeof request.body?.password === 'string' ? request.body.password : ''
    if (!identifier || !password || password.length > MAX_PASSWORD) return reply.code(400).send(BAD_LOGIN)

    const ip = clientIp(request)
    if (app.loginLimiter.isBlocked(ip, identifier)) {
      return reply.code(429).send({ error: 'יותר מדי ניסיונות כושלים. נסו שוב בעוד כמה דקות' })
    }

    // שם משתמש הוא ייחודי וקודם למייל. מייל יכול להיות משותף, ואז הסיסמה קובעת לאיזה חשבון נכנסים
    const byName = await pool.query('SELECT * FROM users WHERE lower(username) = $1', [identifier])
    const candidates = byName.rowCount > 0
      ? byName.rows
      : (await pool.query('SELECT * FROM users WHERE lower(email) = $1 ORDER BY created_at LIMIT $2', [identifier, MAX_ACCOUNTS_PER_EMAIL])).rows
    // גם כשהמשתמש לא קיים מריצים אימות מול hash דמה, כדי שזמן התגובה לא יחשוף אם המשתמש קיים
    if (candidates.length === 0) await verifyPassword(password, DUMMY_HASH)
    const matches = []
    for (const candidate of candidates) {
      if (await verifyPassword(password, candidate.password_hash)) matches.push(candidate)
    }
    if (matches.length === 0) {
      app.loginLimiter.recordFailure(ip, identifier)
      return reply.code(401).send(BAD_LOGIN)
    }
    const active = matches.filter(match => !match.disabled)
    // אותו מייל ואותה סיסמה בכמה חשבונות: אי אפשר לדעת מי נכנסת. הסיסמה נכונה, ולכן מותר להציג את השמות
    if (active.length > 1) {
      const names = active.map(match => match.username).join(', ')
      return reply.code(409).send({ error: `יש כמה חשבונות עם המייל והסיסמה האלה. כתבי את שם המשתמש במקום המייל: ${names}` })
    }
    const user = active[0] || matches[0]
    // הודעה ייעודית לחשבון חסום רק אחרי שהסיסמה נכונה, כדי לא לחשוף מי קיים במערכת
    if (user.disabled) return reply.code(403).send({ error: 'חשבונך חסום. יש לפנות למנהל המערכת', blocked: true })
    app.loginLimiter.recordSuccess(ip, identifier)

    // גם כשהמנוי פג נכנסים: הגישה מוגבלת לחשבון ולחידוש (השרת חוסם את התוכן)
    await pool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id])
    const session = await createSession(pool, user.id, request.headers['user-agent'], user.role)
    setSessionCookie(reply, session.token, session.expiresAt)
    return { success: true, user: publicUser(user) }
  })

  app.post('/logout', async (request, reply) => {
    await destroySession(pool, request.cookies?.[config.cookieName])
    clearSessionCookie(reply)
    return { success: true }
  })

  app.get('/me', async request => ({ user: request.user ? publicUser(request.user) : null }))

  app.patch('/me', { preHandler: requireAccount }, async (request, reply) => {
    const body = request.body || {}
    const firstName = clean(body.firstName)
    const lastName = clean(body.lastName)
    const city = clean(body.city)
    if (!firstName || !lastName) return reply.code(400).send({ error: 'יש למלא שם פרטי ושם משפחה.' })
    const { rows } = await pool.query(
      `UPDATE users SET first_name = $2, last_name = $3, city = $4, phone = $5, birth_date = $6
       WHERE id = $1 RETURNING *`,
      [request.user.id, firstName, lastName, city, clean(body.phone), clean(body.birthDate)],
    )
    return { success: true, user: publicUser(rows[0]) }
  })

  // שינוי סיסמה עצמי: באישור הסיסמה הנוכחית, ומנתק את שאר המכשירים
  app.post('/change-password', { preHandler: requireAccount, ...strict }, async (request, reply) => {
    const current = typeof request.body?.currentPassword === 'string' ? request.body.currentPassword : ''
    const next = typeof request.body?.newPassword === 'string' ? request.body.newPassword : ''
    const limiterKey = `pw:${request.user.id}`
    const ip = clientIp(request)
    if (app.loginLimiter.isBlocked(ip, limiterKey)) return reply.code(429).send({ error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות' })
    if (!(await verifyPassword(current, request.user.password_hash))) {
      app.loginLimiter.recordFailure(ip, limiterKey)
      return reply.code(403).send({ error: 'הסיסמה הנוכחית שגויה' })
    }
    const minLength = request.user.role === 'admin' ? MIN_ADMIN_PASSWORD : MIN_PASSWORD
    if (next.length < minLength) return reply.code(400).send({ error: `הסיסמה החדשה צריכה להכיל לפחות ${minLength} תווים` })
    if (next.length > MAX_PASSWORD) return reply.code(400).send({ error: 'הסיסמה ארוכה מדי' })
    await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [request.user.id, await hashPassword(next)])
    await destroyOtherSessions(pool, request.user.id, request.cookies?.[config.cookieName])
    app.loginLimiter.recordSuccess(ip, limiterKey)
    return { success: true }
  })

  // שחזור סיסמה במייל. התשובה זהה בין אם המייל קיים ובין אם לא, כדי לא לחשוף מי רשום באתר.
  // המייל נשלח ברקע, כך שגם זמן התשובה לא מלמד על קיום החשבון
  app.post('/forgot-password', strict, async (request, reply) => {
    if (!app.mailer.enabled) return reply.code(503).send({ error: 'שחזור סיסמה במייל אינו זמין כרגע. אפשר לפנות למנהל המערכת' })
    const email = clean(request.body?.email).toLowerCase()
    if (!EMAIL_PATTERN.test(email) || email.length > 200) return reply.code(400).send({ error: 'כתובת המייל אינה תקינה' })

    const ip = clientIp(request)
    if (app.resetLimiter.isBlocked(ip, email)) return reply.code(429).send({ error: 'נשלחו כבר כמה בקשות. נסו שוב בעוד כמה דקות' })
    app.resetLimiter.recordFailure(ip, email)

    // מייל משותף: קישור נפרד לכל חשבון, עם שם המשתמש, כדי שתדע איזה חשבון מאפסים
    const { rows } = await pool.query(
      'SELECT id, first_name, email, username FROM users WHERE lower(email) = $1 AND NOT disabled ORDER BY created_at LIMIT $2',
      [email, MAX_ACCOUNTS_PER_EMAIL],
    )
    for (const user of rows) {
      const token = await createResetToken(pool, user.id)
      const link = `${config.publicUrl.replace(/\/$/, '')}/reset-password#token=${token}`
      app.mailer.send({ to: user.email, ...buildResetMail({ firstName: user.first_name, username: rows.length > 1 ? user.username : '', link }) })
        .catch(error => request.log.error({ userId: user.id, mail: error.message }, 'שליחת מייל שחזור סיסמה נכשלה'))
    }
    return { success: true }
  })

  // בדיקה מוקדמת שהקישור עדיין תקף, כדי שלא יקלידו סיסמה לקישור שפג
  app.post('/reset-password/check', strict, async (request, reply) => {
    const found = await findValidReset(pool, request.body?.token)
    if (!found) return reply.code(400).send({ error: 'הקישור כבר לא תקף. אפשר לבקש קישור חדש' })
    return { success: true }
  })

  // בחירת סיסמה חדשה: האסימון חד-פעמי, וכל המכשירים מתנתקים. לא מתחברים אוטומטית
  app.post('/reset-password', strict, async (request, reply) => {
    const password = typeof request.body?.password === 'string' ? request.body.password : ''
    if (password.length < MIN_PASSWORD) return reply.code(400).send({ error: `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD} תווים` })
    if (password.length > MAX_PASSWORD) return reply.code(400).send({ error: 'הסיסמה ארוכה מדי' })
    const found = await findValidReset(pool, request.body?.token)
    if (!found) return reply.code(400).send({ error: 'הקישור כבר לא תקף. אפשר לבקש קישור חדש' })
    const target = await pool.query('SELECT role FROM users WHERE id = $1', [found.id])
    if (target.rows[0]?.role === 'admin' && password.length < MIN_ADMIN_PASSWORD) {
      return reply.code(400).send({ error: `סיסמה למנהל צריכה להכיל לפחות ${MIN_ADMIN_PASSWORD} תווים` })
    }

    const passwordHash = await hashPassword(password)
    // בתנאי שהאסימון עוד לא נוצל: שתי בקשות במקביל לא יצליחו שתיהן
    const claimed = await pool.query('UPDATE password_resets SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id', [found.reset_id])
    if (claimed.rowCount === 0) return reply.code(400).send({ error: 'הקישור כבר לא תקף. אפשר לבקש קישור חדש' })
    await pool.query('UPDATE users SET password_hash = $2 WHERE id = $1', [found.id, passwordHash])
    await pool.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [found.id])
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [found.id])
    app.mailer.send({ to: found.email, ...buildChangedMail({ firstName: found.first_name }) })
      .catch(error => request.log.error({ userId: found.id, mail: error.message }, 'שליחת הודעת שינוי סיסמה נכשלה'))
    return { success: true }
  })

  // זכות עיון: הורדת כל הנתונים של המשתמש המחובר
  app.get('/me/export', { preHandler: requireAccount }, async request => exportUserData(pool, request.user.id))

  // זכות מחיקה: מחיקת החשבון וכל נתוניו, באישור סיסמה. מנהלים נמחקים רק ע"י מנהל אחר (לא כאן)
  app.delete('/me', { preHandler: requireAccount, ...strict }, async (request, reply) => {
    if (request.user.role === 'admin') return reply.code(403).send({ error: 'חשבון מנהל לא נמחק מכאן' })
    const password = typeof request.body?.password === 'string' ? request.body.password : ''
    if (!(await verifyPassword(password, request.user.password_hash))) return reply.code(403).send({ error: 'הסיסמה שגויה' })
    await deleteUserAccount(pool, request.user.id)
    clearSessionCookie(reply)
    return { success: true }
  })
}
