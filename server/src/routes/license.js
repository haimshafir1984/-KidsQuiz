// קובץ רישיון לגרסת האופליין, שיורד יחד עם ההתקנה. רק למי שהמנוי שלו בתוקף, ותקף עד סוף המנוי.
// המבנה וסדר השדות חייבים להתאים ל-electron/license.cjs, כי החתימה מחושבת על הטקסט
import { createHmac } from 'node:crypto'
import { requireUser } from '../guards.js'
import { getSubscription } from '../auth.js'

const SECRET = process.env.KQ_LICENSE_SECRET || 'kidsquiz-offline-license-secret'
const DAY = 86400000
// מנוי בלי תאריך סיום (מנהל, או גישה ללא הגבלה)
const OPEN_ENDED_DAYS = 365

export function buildOfflineLicense(user, now = Date.now()) {
  const { daysLeft } = getSubscription(user)
  const until = user.role !== 'admin' && user.subscription_until
    ? new Date(user.subscription_until).getTime()
    : now + Math.min(daysLeft, OPEN_ENDED_DAYS) * DAY
  const payload = {
    customerName: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username,
    customerId: user.id,
    // יום אחורה, כדי ששעון מחשב שמפגר מעט לא יחסום
    startDate: new Date(now - DAY).toISOString(),
    endDate: new Date(until).toISOString(),
    seats: 1,
    notes: '',
  }
  return { ...payload, signature: createHmac('sha256', SECRET).update(JSON.stringify(payload)).digest('hex') }
}

export async function offlineLicenseRoutes(app) {
  app.get('/offline-license', { preHandler: requireUser }, async request => ({ license: buildOfflineLicense(request.user) }))
}
