// חיבור לנדרים פלוס (אייפרם שיטה 3 עם עסקה שנוצרת בשרת).
// 1. השרת יוצר עסקה (CreateTransaction): הסכום ומספר התשלומים נקבעים כאן ולא ניתנים לשינוי בדפדפן.
// 2. התלמיד משלם בטופס של נדרים. פרטי הכרטיס לא עוברים דרך האתר.
// 3. נדרים שולחים עדכון לשרת (CallBack). רק לפיו נפתח המנוי, דרך confirmPayment.
// התיעוד של נדרים: העדכון נשלח פעם אחת בלבד. לכן כל עדכון שלא אושר אוטומטית נשמר לבדיקת מנהל.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { confirmPayment } from './billing.js'

export const NEDARIM_PROVIDER = 'nedarim'
export const CALLBACK_PATH = '/billing/nedarim/callback/:paymentId/:token'
export const CALLBACK_ROUTE = `/api${CALLBACK_PATH}`
const CREATE_URL = 'https://matara.pro/nedarimplus/V6/Files/WebServices/DebitIframe.aspx?Action=CreateTransaction'
// הכתובות שמהן נשלחים העדכונים. הרשימה העדכנית: https://www.matara.pro/nedarimplus/webhook-ips.txt
const DEFAULT_CALLBACK_IPS = ['18.196.146.117', '18.194.219.73']
const TEST_MOSAD = '0'
export const MIN_INSTALLMENT_AGOROT = 500

const list = value => String(value || '').split(',').map(item => item.trim()).filter(Boolean)

// הגדרות ממשתני הסביבה. בלי מספר מוסד וסיסמת אימות התשלום המקוון כבוי
export function readNedarimConfig(env, publicUrl) {
  const ips = list(env.NEDARIM_CALLBACK_IPS)
  return {
    mosad: String(env.NEDARIM_MOSAD || '').trim(),
    apiValid: String(env.NEDARIM_API_VALID || '').trim(),
    // כשהרשימה לא ריקה, רק החשבונות האלה רואים תשלום מקוון (לבדיקה באתר החי)
    testEmails: list(env.NEDARIM_TEST_EMAILS).map(email => email.toLowerCase()),
    errorEmail: String(env.NEDARIM_ERROR_EMAIL || '').trim(),
    callbackIps: ips.length > 0 ? ips : DEFAULT_CALLBACK_IPS,
    publicUrl: String(publicUrl || '').replace(/\/$/, ''),
  }
}

export function nedarimEnabledFor(nedarim, user) {
  if (!nedarim?.mosad || !nedarim.apiValid || !nedarim.publicUrl.startsWith('https://')) return false
  if (!user || user.role === 'admin') return false
  if (nedarim.testEmails.length > 0) return nedarim.testEmails.includes(String(user.email || '').toLowerCase())
  // מוסד הבדיקות מקבל כרטיסי טסט שפורסמו ולא מחייבים: בלי רשימת בודקים הוא היה פותח מנוי בחינם לכולם
  return nedarim.mosad !== TEST_MOSAD
}

export const hashToken = token => createHash('sha256').update(String(token)).digest('hex')
export const createCallbackToken = () => randomBytes(24).toString('base64url')

export function tokenMatches(token, storedHash) {
  if (!storedHash) return false
  const first = Buffer.from(hashToken(token))
  const second = Buffer.from(storedHash)
  return first.length === second.length && timingSafeEqual(first, second)
}

// נדרים דוחים ערכים שנראים כמו HTML
const clean = (value, max) => String(value || '').replace(/&#|[<>]/g, ' ').trim().slice(0, max)

// יצירת העסקה אצל נדרים. מחזיר { ok, transactionId, key } או { ok: false, message }
export async function createNedarimTransaction({ nedarim, payment, user, token, fetchImpl = fetch }) {
  const body = new URLSearchParams({
    Mosad: nedarim.mosad,
    ApiValid: nedarim.apiValid,
    PaymentType: 'Ragil',
    Currency: '1',
    Amount: String(payment.amount_agorot / 100),
    Tashlumim: String(payment.installments),
    FirstName: clean(user.first_name, 50),
    LastName: clean(user.last_name, 50),
    Phone: String(user.phone || '').replace(/\D/g, '').slice(0, 20),
    Mail: clean(user.email, 50),
    Groupe: 'מנוי לאתר התרגול',
    Param2: payment.id,
    CallBack: `${nedarim.publicUrl}/api/billing/nedarim/callback/${payment.id}/${token}`,
    AjaxId: payment.id,
    ...(nedarim.errorEmail ? { CallBackMailError: nedarim.errorEmail } : {}),
  })
  try {
    const response = await fetchImpl(CREATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
      signal: AbortSignal.timeout(15000),
    })
    const text = await response.text()
    let data = null
    try { data = JSON.parse(text) } catch { /* שגיאה שחוזרת כטקסט */ }
    if (response.ok && data?.Status === 'OK' && data.ID && data.Key) {
      return { ok: true, transactionId: String(data.ID), key: String(data.Key) }
    }
    return { ok: false, message: String(data?.Message || text || response.status).slice(0, 300) }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

const SAVED_FIELDS = ['Status', 'Message', 'ErrorCode', 'ID', 'TransactionId', 'Amount', 'Currency', 'Confirmation', 'PaymentMethod', 'Param2']
// שמות בלבד (בלי ערכים), כדי לדעת מה נדרים שולחים בפועל
export const callbackFieldNames = body => Object.keys(body || {}).slice(0, 60).map(name => name.slice(0, 40)).sort().join(', ')

// שומרים רק את מה שנדרש לבדיקה: בלי ת"ז, CVV או פרטי כרטיס
export function pickCallbackData(body) {
  const values = Object.fromEntries(SAVED_FIELDS
    .filter(field => body?.[field] !== undefined && body[field] !== '')
    .map(field => [field, String(body[field]).replace(/<[^>]*>/g, ' ').slice(0, 300)]))
  return { ...values, Fields: callbackFieldNames(body) }
}

export async function saveEvent(pool, paymentId, kind, reason, data) {
  // אותו עדכון שנשלח שוב לא יוצר שורה נוספת
  await pool.query(
    `INSERT INTO payment_events (payment_id, kind, reason, data)
     SELECT $1, $2, $3, $4::jsonb WHERE NOT EXISTS (
       SELECT 1 FROM payment_events WHERE payment_id = $1 AND reason = $3 AND data = $4::jsonb AND resolved_at IS NULL)`,
    [paymentId, kind, reason, JSON.stringify(data)],
  )
}

// טיפול בעדכון שכבר אומת לפי המפתח שבכתובת. אישור אוטומטי רק כשכל הפרטים מגיעים ותואמים
export async function handleCallback({ pool, nedarim, payment, body, ip }) {
  const data = pickCallbackData(body)
  const review = async reason => {
    await saveEvent(pool, payment.id, 'review', reason, data)
    return { outcome: 'review', reason }
  }

  if (!nedarim.callbackIps.includes(String(ip || '').replace(/^::ffff:/i, ''))) return review('unknown_ip')
  if (body?.Status !== 'OK') {
    // עדכון עם BackMessage הוא שלב בדרך (למשל בקשת קאפצ'ה) ולא תשלום שנכשל
    if (body?.BackMessage) return { outcome: 'ignored' }
    await saveEvent(pool, payment.id, 'declined', 'declined', data)
    return { outcome: 'declined' }
  }
  // העדכון שייך לתשלום לפי המפתח הסודי שבכתובת, שנשלח לנדרים בלבד. לא משווים את TransactionId למזהה
  // שהוחזר בפתיחת העסקה: בפועל (מוסד הבדיקות, 1.12.2026) הוא זהה ל-ID, מזהה העסקה בהיסטוריה.
  // Param2 הוא מזהה התשלום ששלחנו: אם נדרים מחזירים אותו, הוא חייב להתאים
  if (data.Param2 && data.Param2 !== payment.id) return review('order_mismatch')
  if (!data.ID) return review('missing_id')
  // בלי מספר אישור העסקה זמנית ועדיין לא חויבה
  if (!data.Confirmation) return review('temporary')
  if (data.Currency && data.Currency !== '1') return review('currency')
  if (!data.Amount) return review('missing_amount')

  const result = await confirmPayment(pool, {
    paymentId: payment.id,
    amountAgorot: Math.round(Number(data.Amount.replace(/,/g, '')) * 100),
    provider: NEDARIM_PROVIDER,
    transactionId: data.ID,
  })
  if (!result.ok) return review(result.reason)
  return { outcome: result.duplicate ? 'duplicate' : 'confirmed' }
}
