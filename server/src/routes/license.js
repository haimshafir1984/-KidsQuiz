// קובץ ההתקנה של גרסת האופליין עם רישיון אישי בתוכו. רק למי שהמנוי שלו בתוקף, והרישיון תקף עד סוף המנוי.
// המבנה וסדר השדות חייבים להתאים ל-electron/license.cjs, כי החתימה מחושבת על הטקסט
import { createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import { requireUser } from '../guards.js'
import { getSubscription } from '../auth.js'

const SECRET = process.env.KQ_LICENSE_SECRET || 'kidsquiz-offline-license-secret'
const DAY = 86400000
// מנוי בלי תאריך סיום (מנהל, או גישה ללא הגבלה)
const OPEN_ENDED_DAYS = 365
// אורך הנספח בסוף ההתקנה. electron/installer.nsh קורא בדיוק את המספר הזה
export const TRAILER_BYTES = 1000
export const INSTALLER_URL = 'https://github.com/haimshafir1984/-KidsQuiz/releases/latest/download/KidsQuizOfflineSetup.exe'

export function buildOfflineLicense(user, now = Date.now()) {
  const { daysLeft } = getSubscription(user)
  const until = user.role !== 'admin' && user.subscription_until
    ? new Date(user.subscription_until).getTime()
    : now + Math.min(daysLeft, OPEN_ENDED_DAYS) * DAY
  const payload = {
    // קיצור, כדי שהנספח לא יחרוג מהאורך הקבוע
    customerName: (`${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username).slice(0, 60),
    customerId: user.id,
    // יום אחורה, כדי ששעון מחשב שמפגר מעט לא יחסום
    startDate: new Date(now - DAY).toISOString(),
    endDate: new Date(until).toISOString(),
    seats: 1,
    notes: '',
  }
  return { ...payload, signature: createHmac('sha256', SECRET).update(JSON.stringify(payload)).digest('hex') }
}

export function buildTrailer(license) {
  const text = `KQLIC:${Buffer.from(JSON.stringify(license), 'utf8').toString('base64')}`
  if (text.length > TRAILER_BYTES) throw new Error('הרישיון ארוך מדי לנספח')
  return Buffer.from(text.padEnd(TRAILER_BYTES, ' '), 'latin1')
}

export async function offlineLicenseRoutes(app) {
  const options = { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

  // מושכים את ההתקנה מ-GitHub, מעבירים אותה הלאה בזרם (בלי לשמור), ומוסיפים בסוף את הרישיון
  app.get('/offline-installer', options, async (request, reply) => {
    const trailer = buildTrailer(buildOfflineLicense(request.user))
    let upstream = null
    try {
      upstream = await app.installerFetch(process.env.OFFLINE_INSTALLER_URL || INSTALLER_URL)
    } catch (error) {
      request.log.error(error)
    }
    if (!upstream?.ok || !upstream.body) return reply.code(502).send({ error: 'הורדת ההתקנה לא זמינה כרגע. נסו שוב בעוד כמה דקות' })

    const length = Number(upstream.headers.get('content-length'))
    if (length > 0) reply.header('Content-Length', length + trailer.length)
    async function* file() {
      yield* upstream.body
      yield trailer
    }
    return reply
      .header('Content-Type', 'application/octet-stream')
      .header('Content-Disposition', 'attachment; filename="KidsQuizOfflineSetup.exe"')
      .send(Readable.from(file(), { objectMode: false }))
  })
}
