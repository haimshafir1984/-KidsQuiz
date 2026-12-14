// נתיבי קודי קופון: מימוש קוד ע"י תלמידה, ויצירה, השבתה ומעקב ע"י מנהל.
import { requireAccount, requireAdmin } from '../guards.js'
import { clientIp } from '../limiter.js'
import { confirmWithClient, createPendingPayment, lockUser, publicPlan, withTransaction } from '../billing.js'
import { CODE_PATTERN, COUPON_PROVIDER, findUsableCoupon, hasRedeemed, normalizeCode } from '../coupons.js'
import { UUID_PATTERN } from '../validators.js'

const BAD_CODE = 'הקוד לא תקין או שאינו בתוקף'
const ALREADY_USED = 'כבר השתמשתם בקוד הזה'
const MIN_PRICE_AGOROT = 500
const MAX_PRICE_AGOROT = 10_000_000
const intInRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const isRealDate = text => /^\d{4}-\d{2}-\d{2}$/.test(text)
  && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text)

export async function userCouponRoutes(app) {
  const { pool } = app

  // פתוח גם למי שהמנוי שלה לא בתוקף. קוד חינם פותח גישה מיד; קוד מחיר רק מחזיר את המחיר (נספר כשמשלמים)
  app.post('/billing/coupon', { preHandler: requireAccount }, async (request, reply) => {
    const userId = request.user.id
    const ip = clientIp(request)
    if (app.couponLimiter.isBlocked(ip, userId)) return reply.code(429).send({ error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה' })
    if (request.user.role === 'admin') return reply.code(400).send({ error: 'חשבון מנהל לא צריך מנוי' })
    const code = normalizeCode(request.body?.code)

    const result = await withTransaction(pool, async client => {
      const user = await lockUser(client, userId)
      const coupon = CODE_PATTERN.test(code) ? await findUsableCoupon(client, code, { lock: true }) : null
      // קוד שכבר נוצל על ידה מקבל הודעה משלו גם אם המכסה מלאה
      const known = coupon || (await client.query('SELECT * FROM coupons WHERE code = $1', [code])).rows[0]
      if (known && await hasRedeemed(client, known.id, userId)) return { status: 409, error: ALREADY_USED }
      if (!coupon) return { status: 404, error: BAD_CODE }

      if (coupon.kind === 'price') {
        const plan = (await client.query('SELECT * FROM plans WHERE id = $1 AND active', [coupon.plan_id])).rows[0]
        if (!plan) return { status: 404, error: BAD_CODE }
        return { body: { kind: 'price', code, plan: { ...publicPlan(plan), priceAgorot: coupon.price_agorot, originalPriceAgorot: plan.price_agorot } } }
      }

      if (user.subscription_status === 'active' && !user.subscription_until) {
        return { status: 409, error: 'כבר יש לכם מנוי ללא הגבלת זמן' }
      }
      const pending = await createPendingPayment(client, {
        userId, plan: { id: null, name: `קוד ${code}` }, amountAgorot: 0, durationDays: coupon.duration_days,
        method: 'other', provider: COUPON_PROVIDER, note: 'כניסה עם קוד', couponId: coupon.id,
      })
      const confirmed = await confirmWithClient(client, {
        paymentId: pending.id, amountAgorot: 0, provider: COUPON_PROVIDER, transactionId: `coupon-${coupon.id}-${userId}`,
      })
      if (!confirmed.ok) return { status: 409, error: BAD_CODE, rollback: true }
      await client.query(
        'INSERT INTO audit_log (actor_id, action, entity, entity_id, after) VALUES ($1, \'coupon\', \'user\', $2, $3)',
        [userId, userId, { code, durationDays: coupon.duration_days }],
      )
      return { body: { kind: 'free', durationDays: coupon.duration_days } }
    })

    if (result.status === 404) app.couponLimiter.recordFailure(ip, userId)
    if (result.error) return reply.code(result.status).send({ error: result.error })
    return { success: true, ...result.body }
  })
}

export async function adminCouponRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)

  const audit = (actorId, action, entityId, after) => pool.query(
    'INSERT INTO audit_log (actor_id, action, entity, entity_id, after) VALUES ($1, $2, \'coupon\', $3, $4)',
    [actorId, action, entityId, after],
  )

  const publicCoupon = (row, redemptions = []) => ({
    id: row.id, code: row.code, kind: row.kind, durationDays: row.duration_days, planId: row.plan_id,
    planName: row.plan_name || '', priceAgorot: row.price_agorot, maxUses: row.max_uses,
    expiresOn: row.expires_on, active: row.active, uses: redemptions.length, redemptions,
  })

  app.get('/coupons', async () => {
    const coupons = await pool.query(
      `SELECT c.*, c.expires_on::text AS expires_on, p.name AS plan_name
       FROM coupons c LEFT JOIN plans p ON p.id = c.plan_id ORDER BY c.active DESC, c.created_at DESC`,
    )
    const redemptions = await pool.query(
      `SELECT r.coupon_id, r.created_at, u.email, trim(u.first_name || ' ' || u.last_name) AS name
       FROM coupon_redemptions r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC`,
    )
    const byCoupon = new Map()
    for (const row of redemptions.rows) {
      const list = byCoupon.get(row.coupon_id) || []
      list.push({ name: row.name || 'חשבון שנמחק', email: row.email || '', at: row.created_at })
      byCoupon.set(row.coupon_id, list)
    }
    return { coupons: coupons.rows.map(row => publicCoupon(row, byCoupon.get(row.id))) }
  })

  app.post('/coupons', async (request, reply) => {
    const body = request.body || {}
    const code = normalizeCode(body.code)
    const fail = message => reply.code(400).send({ error: message })
    if (!CODE_PATTERN.test(code)) return fail('הקוד צריך להיות 3 עד 30 אותיות וספרות')
    if (!['free', 'price'].includes(body.kind)) return fail('יש לבחור מה הקוד נותן')
    if (!intInRange(body.maxUses, 1, 10000)) return fail('מספר השימושים אינו תקין')
    const expiresOn = body.expiresOn || null
    if (expiresOn && !isRealDate(expiresOn)) return fail('תאריך התוקף אינו תקין')
    const free = body.kind === 'free'
    if (free && !intInRange(body.durationDays, 1, 3660)) return fail('מספר הימים אינו תקין')
    let plan = null
    if (!free) {
      if (!UUID_PATTERN.test(body.planId || '')) return fail('יש לבחור מסלול')
      if (!intInRange(body.priceAgorot, MIN_PRICE_AGOROT, MAX_PRICE_AGOROT)) return fail('המחיר אינו תקין (לפחות 5 ₪)')
      plan = (await pool.query('SELECT * FROM plans WHERE id = $1 AND active AND price_agorot > 0', [body.planId])).rows[0]
      if (!plan) return fail('המסלול לא נמצא או שאינו פעיל')
    }
    const { rows } = await pool.query(
      `INSERT INTO coupons (code, kind, duration_days, plan_id, price_agorot, max_uses, expires_on, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (code) DO NOTHING RETURNING *, expires_on::text AS expires_on`,
      [code, body.kind, free ? body.durationDays : null, plan?.id ?? null, free ? null : body.priceAgorot, body.maxUses, expiresOn, request.user.id],
    )
    if (rows.length === 0) return reply.code(409).send({ error: 'כבר קיים קוד כזה' })
    const coupon = publicCoupon({ ...rows[0], plan_name: plan?.name })
    await audit(request.user.id, 'create', coupon.id, { code, kind: coupon.kind, maxUses: coupon.maxUses })
    return { success: true, coupon }
  })

  // אפשר רק להשבית ולהפעיל. לשינוי תנאים יוצרים קוד חדש, כדי שהרשימה תשקף מה כל אחת קיבלה
  app.patch('/coupons/:id', async (request, reply) => {
    if (!UUID_PATTERN.test(request.params.id)) return reply.code(400).send({ error: 'מזהה לא תקין' })
    const { active } = request.body || {}
    if (typeof active !== 'boolean') return reply.code(400).send({ error: 'אין מה לעדכן' })
    const { rows } = await pool.query('UPDATE coupons SET active = $2 WHERE id = $1 RETURNING code', [request.params.id, active])
    if (rows.length === 0) return reply.code(404).send({ error: 'הקוד לא נמצא' })
    await audit(request.user.id, 'update', request.params.id, { code: rows[0].code, active })
    return { success: true }
  })
}
