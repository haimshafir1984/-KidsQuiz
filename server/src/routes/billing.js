// נתיבי תשלומים: צפייה ותשלום מקוון של המשתמש, העדכון מנדרים, וניהול מסלולים ורישום ידני ע"י מנהל.
// כל תשלום מאושר רק דרך confirmPayment / confirmWithClient.
import { requireAccount, requireAdmin } from '../guards.js'
import { clientIp } from '../limiter.js'
import {
  CALLBACK_PATH, MIN_INSTALLMENT_AGOROT, NEDARIM_PROVIDER, callbackFieldNames, createCallbackToken, createNedarimTransaction,
  handleCallback, hashToken, nedarimEnabledFor, tokenMatches,
} from '../nedarim.js'
import {
  FREE_PROVIDER, MANUAL_METHODS, MANUAL_PROVIDER, confirmWithClient as confirmFree, confirmWithClient, createPendingPayment, lockUser, publicPayment, publicPlan, withTransaction,
} from '../billing.js'
import { UUID_PATTERN } from '../validators.js'
import { findUsableCoupon, hasRedeemed, normalizeCode } from '../coupons.js'
import { buildFinanceReport, loadFinanceExport, parseFinanceFilters } from '../finance.js'
import { buildPaymentsWorkbook } from '../exportXlsx.js'
import { SUBSCRIPTION_SETTINGS_KEY, isValidSubscriptionSettings, readSubscriptionSettings } from '../subscriptionSettings.js'

const MAX_AMOUNT_AGOROT = 10_000_000
const MAX_PENDING_ORDERS_PER_HOUR = 10
const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const intInRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max

export async function userBillingRoutes(app) {
  const { pool } = app

  // פתוח גם לתלמיד שהמנוי שלו פג (כדי שיוכל לראות איך מחדשים)
  app.get('/billing', { preHandler: requireAccount }, async request => {
    const plans = await pool.query('SELECT * FROM plans WHERE active ORDER BY duration_days, price_agorot')
    const payments = await pool.query(
      `SELECT * FROM payments WHERE user_id = $1 AND status <> 'pending' ORDER BY created_at DESC LIMIT 100`,
      [request.user.id],
    )
    const onlineEnabled = plans.rows.length > 0 && nedarimEnabledFor(app.nedarim, request.user)
    return { onlineEnabled, plans: plans.rows.map(publicPlan), payments: payments.rows.map(publicPayment) }
  })

  // פתיחת תשלום מקוון: המסלול ומספר התשלומים מגיעים מהדפדפן; הסכום והתקופה נקבעים כאן בלבד
  app.post('/billing/orders', { preHandler: requireAccount }, async (request, reply) => {
    if (!nedarimEnabledFor(app.nedarim, request.user)) return reply.code(403).send({ error: 'תשלום מקוון אינו זמין כרגע' })
    const { planId, installments = 1, couponCode } = request.body || {}
    if (!UUID_PATTERN.test(planId || '')) return reply.code(400).send({ error: 'יש לבחור מסלול' })
    const plan = (await pool.query('SELECT * FROM plans WHERE id = $1 AND active', [planId])).rows[0]
    if (!plan) return reply.code(404).send({ error: 'המסלול לא נמצא' })
    // קוד מחיר: הסכום נלקח מהקוד שבשרת, לא מהדפדפן
    let coupon = null
    if (couponCode) {
      coupon = await findUsableCoupon(pool, normalizeCode(couponCode))
      if (!coupon || coupon.kind !== 'price' || coupon.plan_id !== plan.id || await hasRedeemed(pool, coupon.id, request.user.id)) {
        return reply.code(400).send({ error: 'הקוד לא תקין או שאינו בתוקף' })
      }
    }
    const amountAgorot = coupon ? coupon.price_agorot : plan.price_agorot
    if (!intInRange(installments, 1, plan.max_installments)
      || (installments > 1 && amountAgorot / installments < MIN_INSTALLMENT_AGOROT)) {
      return reply.code(400).send({ error: 'מספר התשלומים אינו תקין' })
    }
    const recent = await pool.query(
      `SELECT count(*)::int AS n FROM payments WHERE user_id = $1 AND provider = $2 AND created_at > now() - interval '1 hour'`,
      [request.user.id, NEDARIM_PROVIDER],
    )
    if (recent.rows[0].n >= MAX_PENDING_ORDERS_PER_HOUR) return reply.code(429).send({ error: 'יותר מדי ניסיונות תשלום. נסו שוב בעוד שעה' })

    const token = createCallbackToken()
    const payment = await createPendingPayment(pool, {
      userId: request.user.id, plan, amountAgorot, method: 'online', provider: NEDARIM_PROVIDER,
      installments, callbackTokenHash: hashToken(token), couponId: coupon?.id ?? null, note: coupon ? `קוד ${coupon.code}` : '',
    })
    const created = await createNedarimTransaction({
      nedarim: app.nedarim, payment, user: request.user, token, fetchImpl: app.nedarimFetch,
    })
    if (!created.ok) {
      request.log.error({ paymentId: payment.id, nedarim: created.message }, 'פתיחת עסקה בנדרים נכשלה')
      await pool.query(`UPDATE payments SET status = 'cancelled', cancelled_at = now() WHERE id = $1 AND status = 'pending'`, [payment.id])
      return reply.code(502).send({ error: 'לא ניתן לפתוח תשלום כרגע. נסו שוב מאוחר יותר' })
    }
    await pool.query('UPDATE payments SET provider_order_id = $2 WHERE id = $1', [payment.id, created.transactionId])
    return { success: true, paymentId: payment.id, transactionId: created.transactionId, key: created.key }
  })

  // מסלול ללא תשלום (מחיר 0): המשתמש פותח אותו בעצמו, פעם אחת לכל מסלול. הכול נקבע בשרת
  app.post('/billing/free-plan', {
    preHandler: requireAccount, config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
  }, async (request, reply) => {
    const { planId } = request.body || {}
    if (!UUID_PATTERN.test(planId || '')) return reply.code(400).send({ error: 'יש לבחור מסלול' })
    const plan = (await pool.query('SELECT * FROM plans WHERE id = $1 AND active AND price_agorot = 0', [planId])).rows[0]
    if (!plan) return reply.code(404).send({ error: 'המסלול לא נמצא' })
    if (request.user.role === 'admin') return reply.code(400).send({ error: 'חשבון מנהל לא צריך מנוי' })

    const transactionId = `free-${request.user.id}-${plan.id}`
    const result = await withTransaction(pool, async client => {
      await lockUser(client, request.user.id)
      const used = await client.query('SELECT 1 FROM payments WHERE provider = $1 AND provider_transaction_id = $2', [FREE_PROVIDER, transactionId])
      if (used.rowCount > 0) return { ok: false, reason: 'used', rollback: true }
      const pending = await createPendingPayment(client, {
        userId: request.user.id, plan, method: 'other', provider: FREE_PROVIDER, note: 'מסלול ללא תשלום',
      })
      const confirmed = await confirmFree(client, { paymentId: pending.id, amountAgorot: 0, provider: FREE_PROVIDER, transactionId })
      if (!confirmed.ok) return { ...confirmed, rollback: true }
      await client.query(
        'INSERT INTO audit_log (actor_id, action, entity, entity_id, after) VALUES ($1, \'free_plan\', \'user\', $2, $3)',
        [request.user.id, request.user.id, { paymentId: pending.id, planId: plan.id, durationDays: plan.duration_days }],
      )
      return confirmed
    })
    if (!result.ok) {
      return reply.code(409).send({ error: result.reason === 'used' ? 'כבר השתמשתם במסלול הזה' : 'לא ניתן לפתוח את המסלול' })
    }
    return { success: true }
  })

  // מצב תשלום של המשתמש עצמו: הדף שואל אחרי התשלום אם העדכון מנדרים כבר הגיע
  app.get('/billing/orders/:id', { preHandler: requireAccount }, async (request, reply) => {
    if (!UUID_PATTERN.test(request.params.id)) return reply.code(400).send({ error: 'מזהה לא תקין' })
    const { rows } = await pool.query(
      `SELECT status, EXISTS (SELECT 1 FROM payment_events e WHERE e.payment_id = p.id AND e.kind = 'review' AND e.resolved_at IS NULL) AS review
       FROM payments p WHERE id = $1 AND user_id = $2`,
      [request.params.id, request.user.id],
    )
    if (rows.length === 0) return reply.code(404).send({ error: 'התשלום לא נמצא' })
    return { status: rows[0].status, review: rows[0].review }
  })

  // העדכון מנדרים (שרת אל שרת, בלי התחברות). הזיהוי: מפתח אקראי בכתובת, שנשלח לנדרים בלבד, וכתובת המקור
  app.post(CALLBACK_PATH, async (request, reply) => {
    const { paymentId, token } = request.params
    const payment = UUID_PATTERN.test(paymentId)
      ? (await pool.query('SELECT * FROM payments WHERE id = $1 AND provider = $2', [paymentId, NEDARIM_PROVIDER])).rows[0]
      : null
    if (!payment || !tokenMatches(token, payment.callback_token_hash)) return reply.code(404).send({ error: 'לא נמצא' })
    const ip = clientIp(request)
    const result = await handleCallback({ pool, nedarim: app.nedarim, payment, body: request.body || {}, ip })
    request.log.info({ paymentId, ...result, fields: callbackFieldNames(request.body) }, 'עדכון מנדרים')
    if (result.outcome === 'confirmed') {
      await pool.query(
        'INSERT INTO audit_log (actor_id, action, entity, entity_id, after) VALUES (NULL, \'online_payment\', \'user\', $1, $2)',
        [payment.user_id, { paymentId, amountAgorot: payment.amount_agorot, installments: payment.installments }],
      )
    }
    return { received: true }
  })
}

export async function adminBillingRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)
  app.addHook('preHandler', async (request, reply) => {
    if (request.params?.id !== undefined && !UUID_PATTERN.test(request.params.id)) {
      return reply.code(400).send({ error: 'מזהה לא תקין' })
    }
  })

  const audit = (db, actorId, action, entity, entityId, after) => db.query(
    'INSERT INTO audit_log (actor_id, action, entity, entity_id, after) VALUES ($1, $2, $3, $4, $5)',
    [actorId, action, entity, entityId, after],
  )

  // ברירות מחדל: ימי ניסיון בהרשמה ואורך מנוי רגיל. ערך לתלמידה מסוימת נקבע בעדכון המשתמש או ברישום תשלום
  app.get('/subscription-settings', async () => ({ settings: await readSubscriptionSettings(pool) }))

  app.put('/subscription-settings', async (request, reply) => {
    if (!isValidSubscriptionSettings(request.body)) return reply.code(400).send({ error: 'יש להזין מספר ימים תקין' })
    const { trialDays, subscriptionDays } = request.body
    const settings = { trialDays, subscriptionDays }
    await withTransaction(pool, async client => {
      await client.query(
        `INSERT INTO site_settings (key, data, updated_by) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now(), updated_by = EXCLUDED.updated_by`,
        [SUBSCRIPTION_SETTINGS_KEY, settings, request.user.id],
      )
      await audit(client, request.user.id, 'update', 'settings', SUBSCRIPTION_SETTINGS_KEY, settings)
    })
    return { success: true, settings }
  })

  app.get('/plans', async () => {
    const { rows } = await pool.query('SELECT * FROM plans ORDER BY active DESC, duration_days, price_agorot')
    return { plans: rows.map(publicPlan) }
  })

  app.post('/plans', async (request, reply) => {
    const body = request.body || {}
    const name = clean(body.name, 100)
    if (!name) return reply.code(400).send({ error: 'חסר שם למסלול' })
    if (!intInRange(body.priceAgorot, 0, MAX_AMOUNT_AGOROT)) return reply.code(400).send({ error: 'המחיר אינו תקין' })
    if (!intInRange(body.durationDays, 1, 3660)) return reply.code(400).send({ error: 'מספר הימים אינו תקין' })
    const maxInstallments = body.maxInstallments ?? 1
    if (!intInRange(maxInstallments, 1, 36)) return reply.code(400).send({ error: 'מספר התשלומים אינו תקין' })
    const { rows } = await pool.query(
      'INSERT INTO plans (name, price_agorot, duration_days, max_installments) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, body.priceAgorot, body.durationDays, maxInstallments],
    )
    await audit(pool, request.user.id, 'create', 'plan', rows[0].id, publicPlan(rows[0]))
    return { success: true, plan: publicPlan(rows[0]) }
  })

  // עריכה ומחיקה בטוחות: כל תשלום שומר לעצמו את שם המסלול, הסכום והימים, ולכן ההיסטוריה לא משתנה
  app.patch('/plans/:id', async (request, reply) => {
    const { active, maxInstallments, name, priceAgorot, durationDays } = request.body || {}
    const fail = message => reply.code(400).send({ error: message })
    if (typeof active !== 'boolean' && [maxInstallments, name, priceAgorot, durationDays].every(value => value === undefined)) return fail('אין מה לעדכן')
    if (maxInstallments !== undefined && !intInRange(maxInstallments, 1, 36)) return fail('מספר התשלומים אינו תקין')
    if (name !== undefined && !clean(name, 100)) return fail('חסר שם למסלול')
    if (priceAgorot !== undefined && !intInRange(priceAgorot, 0, MAX_AMOUNT_AGOROT)) return fail('המחיר אינו תקין')
    if (durationDays !== undefined && !intInRange(durationDays, 1, 3660)) return fail('מספר הימים אינו תקין')
    const { rows } = await pool.query(
      `UPDATE plans SET active = COALESCE($2, active), max_installments = COALESCE($3, max_installments),
         name = COALESCE($4, name), price_agorot = COALESCE($5, price_agorot), duration_days = COALESCE($6, duration_days)
       WHERE id = $1 RETURNING *`,
      [request.params.id, typeof active === 'boolean' ? active : null, maxInstallments ?? null,
        name === undefined ? null : clean(name, 100), priceAgorot ?? null, durationDays ?? null],
    )
    if (rows.length === 0) return reply.code(404).send({ error: 'המסלול לא נמצא' })
    await audit(pool, request.user.id, 'update', 'plan', rows[0].id, publicPlan(rows[0]))
    return { success: true, plan: publicPlan(rows[0]) }
  })

  // קוד הנחה שכבר נוצל חוסם מחיקה, כי היא הייתה מוחקת גם את הרשימה של מי שהשתמשה בו
  app.delete('/plans/:id', async (request, reply) => {
    const result = await withTransaction(pool, async client => {
      const used = await client.query(
        'SELECT 1 FROM coupons c JOIN coupon_redemptions r ON r.coupon_id = c.id WHERE c.plan_id = $1 LIMIT 1',
        [request.params.id],
      )
      if (used.rowCount > 0) return { status: 409, error: 'יש למסלול הזה קוד הנחה שכבר נוצל. אפשר להשבית את המסלול במקום למחוק' }
      const { rows } = await client.query('DELETE FROM plans WHERE id = $1 RETURNING *', [request.params.id])
      if (rows.length === 0) return { status: 404, error: 'המסלול לא נמצא' }
      await audit(client, request.user.id, 'delete', 'plan', rows[0].id, publicPlan(rows[0]))
      return {}
    })
    if (result.error) return reply.code(result.status).send({ error: result.error })
    return { success: true }
  })

  // עדכוני תשלום שממתינים לבדיקת מנהל (למשל כשחסר פרט, או שהכתובת של השולח לא מוכרת)
  app.get('/payment-events', async () => {
    const { rows } = await pool.query(
      `SELECT e.id, e.reason, e.data, e.created_at, p.id AS payment_id, p.status, p.user_id, p.payer_name, p.plan_name, p.amount_agorot, p.installments
       FROM payment_events e JOIN payments p ON p.id = e.payment_id
       WHERE e.kind = 'review' AND e.resolved_at IS NULL ORDER BY e.created_at DESC LIMIT 100`,
    )
    return {
      events: rows.map(row => ({
        id: row.id, reason: row.reason, data: row.data, createdAt: row.created_at, paymentId: row.payment_id, paymentStatus: row.status,
        userId: row.user_id, payerName: row.payer_name, planName: row.plan_name, amountAgorot: row.amount_agorot, installments: row.installments,
      })),
    }
  })

  // אישור ידני אחרי שהמנהל בדק בממשק נדרים שהכסף התקבל, או סגירה בלי אישור
  app.post('/payment-events/:id/:decision', async (request, reply) => {
    const { id, decision } = request.params
    if (decision !== 'approve' && decision !== 'dismiss') return reply.code(404).send({ error: 'לא נמצא' })
    const result = await withTransaction(pool, async client => {
      const event = (await client.query(
        `SELECT * FROM payment_events WHERE id = $1 AND kind = 'review' AND resolved_at IS NULL FOR UPDATE`, [id],
      )).rows[0]
      if (!event) return { ok: false, reason: 'not_found', rollback: true }
      const payment = (await client.query('SELECT * FROM payments WHERE id = $1', [event.payment_id])).rows[0]
      if (decision === 'approve') {
        const confirmed = await confirmWithClient(client, {
          paymentId: payment.id, amountAgorot: payment.amount_agorot, provider: payment.provider,
          transactionId: event.data.ID || `manual-review-${event.id}`,
        })
        if (!confirmed.ok) return { ...confirmed, rollback: true }
        await client.query('UPDATE payment_events SET resolved_at = now(), resolved_by = $2 WHERE payment_id = $1 AND resolved_at IS NULL', [payment.id, request.user.id])
      } else {
        await client.query('UPDATE payment_events SET resolved_at = now(), resolved_by = $2 WHERE id = $1', [id, request.user.id])
      }
      await audit(client, request.user.id, decision === 'approve' ? 'approve_payment' : 'dismiss_payment_event', 'user', payment.user_id, { paymentId: payment.id, reason: event.reason })
      return { ok: true }
    })
    if (!result.ok) {
      return reply.code(result.reason === 'not_found' ? 404 : 409).send({ error: result.reason === 'not_found' ? 'הרשומה לא נמצאה' : 'לא ניתן לאשר את התשלום הזה' })
    }
    return { success: true }
  })

  // דוח כספים: סיכומים, טבלה מסוננת ומנויים שעומדים לפוג. לקריאה בלבד
  app.get('/finance', async (request, reply) => {
    const parsed = parseFinanceFilters(request.query)
    if (parsed.error) return reply.code(400).send({ error: parsed.error })
    return buildFinanceReport(pool, parsed.filters)
  })

  // אותו דוח כקובץ Excel (גיליון תשלומים וגיליון סיכום). הייצוא נרשם ביומן
  app.get('/finance/export', async (request, reply) => {
    const parsed = parseFinanceFilters(request.query)
    if (parsed.error) return reply.code(400).send({ error: parsed.error })
    const data = await loadFinanceExport(pool, parsed.filters)
    await audit(pool, request.user.id, 'export', 'payments', null, { ...parsed.filters, rows: data.payments.length })
    const buffer = await (await buildPaymentsWorkbook(data, parsed.filters)).xlsx.writeBuffer()
    const fileName = `תשלומים_${new Date().toISOString().slice(0, 10)}.xlsx`
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="payments.xlsx"; filename*=UTF-8''${encodeURIComponent(fileName)}`)
      .send(Buffer.from(buffer))
  })

  app.get('/users/:id/payments', async request => {
    const { rows } = await pool.query('SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200', [request.params.id])
    return { payments: rows.map(row => ({ ...publicPayment(row), note: row.note })) }
  })

  // רישום תשלום שהתקבל מחוץ למערכת (העברה, מזומן). requestId מונע רישום כפול בלחיצה חוזרת
  app.post('/users/:id/payments', async (request, reply) => {
    const body = request.body || {}
    const userId = request.params.id
    if (!UUID_PATTERN.test(body.requestId || '')) return reply.code(400).send({ error: 'בקשה לא תקינה' })
    if (!MANUAL_METHODS.has(body.method)) return reply.code(400).send({ error: 'יש לבחור אמצעי תשלום' })
    const target = await pool.query('SELECT role FROM users WHERE id = $1', [userId])
    if (target.rowCount === 0) return reply.code(404).send({ error: 'המשתמש לא נמצא' })
    if (target.rows[0].role === 'admin') return reply.code(400).send({ error: 'אין רישום תשלום לחשבון מנהל' })

    let plan = null
    if (body.planId) {
      if (!UUID_PATTERN.test(body.planId)) return reply.code(400).send({ error: 'המסלול אינו תקין' })
      plan = (await pool.query('SELECT * FROM plans WHERE id = $1', [body.planId])).rows[0]
      if (!plan) return reply.code(404).send({ error: 'המסלול לא נמצא' })
    }
    // סכום שונה ממחיר המסלול מותר למנהל (למשל הנחה)
    const amountAgorot = body.amountAgorot ?? plan?.price_agorot
    const durationDays = plan ? plan.duration_days : body.durationDays
    if (!intInRange(amountAgorot, 1, MAX_AMOUNT_AGOROT)) return reply.code(400).send({ error: 'הסכום אינו תקין' })
    if (!intInRange(durationDays, 1, 3660)) return reply.code(400).send({ error: 'מספר הימים אינו תקין' })

    const findExisting = (db = pool) => db.query(
      'SELECT * FROM payments WHERE provider = $1 AND provider_transaction_id = $2', [MANUAL_PROVIDER, body.requestId],
    )
    const duplicateReply = row => (row.user_id === userId
      ? { success: true, duplicate: true, payment: publicPayment(row) }
      : reply.code(409).send({ error: 'מזהה הבקשה כבר בשימוש' }))

    const existing = await findExisting()
    if (existing.rowCount > 0) return duplicateReply(existing.rows[0])

    try {
      const result = await withTransaction(pool, async client => {
        // הנעילה לפני כל פעולה: רישומים של אותו תלמיד רצים אחד אחרי השני, ובקשה כפולה מזוהה כאן
        await lockUser(client, userId)
        const already = await findExisting(client)
        if (already.rowCount > 0) return { ok: true, raced: already.rows[0], rollback: true }
        const pending = await createPendingPayment(client, {
          userId, plan, amountAgorot, durationDays,
          method: body.method, provider: MANUAL_PROVIDER, note: clean(body.note, 500), createdBy: request.user.id,
        })
        const confirmed = await confirmWithClient(client, {
          paymentId: pending.id, amountAgorot, provider: MANUAL_PROVIDER, transactionId: body.requestId,
        })
        if (!confirmed.ok) return { ...confirmed, rollback: true }
        await audit(client, request.user.id, 'record_payment', 'user', userId, { paymentId: pending.id, amountAgorot, durationDays, method: body.method })
        return confirmed
      })
      if (result.raced) return duplicateReply(result.raced)
      if (!result.ok) return reply.code(409).send({ error: 'לא ניתן היה לרשום את התשלום' })
      return { success: true, duplicate: false, payment: publicPayment(result.payment) }
    } catch (error) {
      // שתי בקשות זהות במקביל: הראשונה נקלטה
      if (error.code !== '23505') throw error
      const winner = await findExisting()
      return duplicateReply(winner.rows[0])
    }
  })

  // ביטול רישום שגוי. המנוי לא משתנה אוטומטית: מתקנים אותו בכפתורי המנוי
  app.post('/payments/:id/cancel', async (request, reply) => {
    const { rows } = await pool.query(
      `UPDATE payments SET status = 'cancelled', cancelled_at = now() WHERE id = $1 AND status = 'paid' AND provider = $2 RETURNING *`,
      [request.params.id, MANUAL_PROVIDER],
    )
    if (rows.length === 0) return reply.code(404).send({ error: 'לא נמצא רישום ידני שאפשר לבטל' })
    await audit(pool, request.user.id, 'cancel_payment', 'user', rows[0].user_id, { paymentId: rows[0].id })
    return { success: true, payment: publicPayment(rows[0]) }
  })
}
