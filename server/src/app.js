import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { config } from './config.js'
import { findSessionUser } from './auth.js'
import { clientIp, createAttemptLimiter } from './limiter.js'
import { verifyTurnstileToken } from './turnstile.js'
import authRoutes from './routes/auth.js'
import questionRoutes from './routes/questions.js'
import resultRoutes from './routes/results.js'
import adminRoutes from './routes/admin.js'
import { adminBillingRoutes, userBillingRoutes } from './routes/billing.js'
import { adminCouponRoutes, userCouponRoutes } from './routes/coupons.js'
import { adminTrackRoutes, userTrackRoutes } from './routes/tracks.js'
import { adminSiteRoutes, publicSiteRoutes } from './routes/site.js'
import { adminTextRoutes, publicTextRoutes } from './routes/texts.js'
import { adminInterviewRoutes, userInterviewRoutes } from './routes/interview.js'
import { adminAccountRoutes } from './routes/admins.js'
import { offlineLicenseRoutes } from './routes/license.js'
import { adminLegalRoutes, publicLegalRoutes } from './routes/legal.js'
import { CALLBACK_ROUTE, readNedarimConfig } from './nedarim.js'
import { createMailer } from './mailer.js'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

// המפתח שבכתובת העדכון מנדרים לא נרשם בלוגים
export const redactUrl = url => String(url || '').replace(/(\/billing\/nedarim\/callback\/[^/?]+\/)[^/?]+/, '$1[מוסתר]')
const logRequest = request => ({ method: request.method, url: redactUrl(request.url), host: request.hostname, remoteAddress: request.ip })

export async function buildApp({
  pool, logger = false,
  // מגבלות לכתובת אחת (כיתה שלמה יכולה לשבת מאחורי כתובת אחת, לכן הערכים נדיבים)
  rateLimitMax = 1200, authRateLimitMax = 60,
  // ניסיונות כניסה כושלים: לכל זוג כתובת+חשבון, ולכל חשבון מכל הכתובות
  loginMaxPerIpAccount = 8, loginMaxPerAccount = 50,
  verifyTurnstile = verifyTurnstileToken,
  cloudflareOnly = config.cloudflareOnly,
  // תשלום מקוון: כבוי כל עוד NEDARIM_MOSAD ו-NEDARIM_API_VALID לא מוגדרים
  nedarim = readNedarimConfig(process.env, config.publicUrl),
  nedarimFetch = fetch,
  // הורדת קובץ ההתקנה של גרסת האופליין
  installerFetch = fetch,
  // שליחת מיילים (שחזור סיסמה): כבויה כל עוד SMTP_HOST ו-MAIL_FROM לא מוגדרים
  mailer = createMailer(process.env),
}) {
  const app = Fastify({ logger: logger === true ? { serializers: { req: logRequest } } : logger, trustProxy: true, bodyLimit: 1024 * 1024 })

  await app.register(helmet, { contentSecurityPolicy: false })
  await app.register(cookie)
  await app.register(rateLimit, { max: rateLimitMax, timeWindow: '1 minute', keyGenerator: clientIp })

  app.decorate('pool', pool)
  app.decorate('authRateLimitMax', authRateLimitMax)
  app.decorate('loginLimiter', createAttemptLimiter({ maxPerIpAccount: loginMaxPerIpAccount, maxPerAccount: loginMaxPerAccount }))
  app.decorate('verifyTurnstile', verifyTurnstile)
  app.decorate('cloudflareOnly', cloudflareOnly)
  app.decorate('nedarim', nedarim)
  app.decorate('nedarimFetch', nedarimFetch)
  app.decorate('installerFetch', installerFetch)
  app.decorate('mailer', mailer)
  // שחזור סיסמה: מעט בקשות לכל מייל, כדי שלא ישמש להצפת תיבה של מישהו
  app.decorate('resetLimiter', createAttemptLimiter({ maxPerIpAccount: 3, maxPerAccount: 5 }))
  // ניחוש קודי קופון: כמה ניסיונות שגויים לחשבון, ואז המתנה
  app.decorate('couponLimiter', createAttemptLimiter({ maxPerIpAccount: 5, maxPerAccount: 5 }))
  app.decorateRequest('user', null)

  // זיהוי המשתמש מהעוגייה בכל בקשה
  app.addHook('onRequest', async request => {
    request.user = await findSessionUser(pool, request.cookies?.[config.cookieName])
  })

  // הגנת CSRF: בקשות שמשנות נתונים חייבות להגיע מהאתר עצמו (בדיקת Origin/Referer מול המארח)
  app.addHook('preHandler', async (request, reply) => {
    if (SAFE_METHODS.has(request.method)) return
    // העדכון מנדרים מגיע מהשרת שלהם, בלי Origin ובלי עוגייה. הוא מאומת לפי מפתח בכתובת וכתובת מקור
    if (request.routeOptions.url === CALLBACK_ROUTE) return
    const source = request.headers.origin || request.headers.referer
    if (!source) return reply.code(403).send({ error: 'בקשה לא תקינה' })
    let sourceHost = ''
    try { sourceHost = new URL(source).host } catch { /* מקור לא תקין */ }
    const allowed = new Set([request.headers.host, new URL(config.publicUrl).host])
    if (!allowed.has(sourceHost)) return reply.code(403).send({ error: 'בקשה לא תקינה' })
  })

  // תשובות ה-API מכילות מידע אישי ולכן אסור לשמור אותן במטמון (גם לא ב-CDN)
  app.addHook('onSend', async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
  })

  app.get('/api/health', async () => {
    await pool.query('SELECT 1')
    return { ok: true }
  })

  await app.register(authRoutes, { prefix: '/api/auth' })
  await app.register(questionRoutes, { prefix: '/api' })
  await app.register(resultRoutes, { prefix: '/api' })
  await app.register(adminRoutes, { prefix: '/api/admin' })
  await app.register(userBillingRoutes, { prefix: '/api' })
  await app.register(adminBillingRoutes, { prefix: '/api/admin' })
  await app.register(userTrackRoutes, { prefix: '/api' })
  await app.register(adminTrackRoutes, { prefix: '/api/admin' })
  await app.register(publicSiteRoutes, { prefix: '/api' })
  await app.register(adminSiteRoutes, { prefix: '/api/admin' })
  await app.register(publicTextRoutes, { prefix: '/api' })
  await app.register(adminTextRoutes, { prefix: '/api/admin' })
  await app.register(userInterviewRoutes, { prefix: '/api' })
  await app.register(adminInterviewRoutes, { prefix: '/api/admin' })
  await app.register(adminAccountRoutes, { prefix: '/api/admin' })
  await app.register(offlineLicenseRoutes, { prefix: '/api' })
  await app.register(publicLegalRoutes, { prefix: '/api' })
  await app.register(adminLegalRoutes, { prefix: '/api/admin' })
  await app.register(userCouponRoutes, { prefix: '/api' })
  await app.register(adminCouponRoutes, { prefix: '/api/admin' })

  app.setErrorHandler((error, request, reply) => {
    if (error.statusCode && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: error.statusCode === 429 ? 'יותר מדי ניסיונות, נסו שוב בעוד דקה' : 'בקשה לא תקינה' })
    }
    request.log.error(error)
    return reply.code(500).send({ error: 'שגיאה בשרת, נסו שוב' })
  })

  return app
}
