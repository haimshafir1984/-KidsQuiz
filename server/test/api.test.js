// בדיקות API מול PostgreSQL אמיתי. מריצים: npm test (נדרש בסיס נתונים kidsquiz_test מקומי).
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPool } from '../src/db.js'
import { migrate } from '../src/migrate.js'
import { applyAllContentPatches, applyContentPatch } from '../src/contentPatch.js'
import { buildApp, redactUrl } from '../src/app.js'
import { nedarimEnabledFor, readNedarimConfig } from '../src/nedarim.js'
import { hashPassword, verifyPassword } from '../src/password.js'
import { clientIp, isCloudflareAddress } from '../src/limiter.js'
import { config } from '../src/config.js'
import { verifyTurnstileToken } from '../src/turnstile.js'
import ExcelJS from 'exceljs'
import { confirmPayment, createPendingPayment, nextSubscription } from '../src/billing.js'
import { resetTestDatabase, resolveTestDatabase } from './testDatabase.js'
import { purgeOldLearningData } from '../src/retention.js'

// נבדק לפני כל חיבור: רק kidsquiz_test במחשב המקומי
const TEST_DB = resolveTestDatabase(process.env)
const ORIGIN = { origin: 'http://localhost:5180', host: 'localhost:5180' }

let pool
let app
// מייל מדומה: שומר את מה ש"נשלח" במקום לפנות לשרת מייל
const mail = { enabled: true, sent: [], failNext: false, async send(message) { if (this.failNext) { this.failNext = false; throw new Error('smtp down') } this.sent.push(message) } }

// עוזר: שולח בקשה עם עוגיית התחברות (אם יש)
function client() {
  let cookie = ''
  return {
    async call(method, url, payload, headers = {}) {
      const response = await app.inject({
        method, url, payload,
        headers: { ...ORIGIN, ...(cookie ? { cookie } : {}), ...headers },
      })
      const set = response.headers['set-cookie']
      if (set) {
        const first = String(Array.isArray(set) ? set[0] : set).split(';')[0]
        cookie = first.endsWith('=') ? '' : first
      }
      let body = null
      try { body = response.json() } catch { /* ללא גוף */ }
      return { status: response.statusCode, body, headers: response.headers }
    },
  }
}

const student = overrides => ({
  firstName: 'דנה', lastName: 'כהן', city: 'ירושלים', email: 'dana@example.com', password: 'secret123', acceptTerms: true, ...overrides,
})

before(async () => {
  pool = createPool(TEST_DB)
  await resetTestDatabase(pool)
  await migrate(pool)
  // מנהל לבדיקות (נוצר ישירות, כמו בסקריפט seed-admins)
  await pool.query(
    `INSERT INTO users (username, email, password_hash, role, first_name, subscription_status)
     VALUES ('מנהל', 'admin@example.com', $1, 'admin', 'מנהל', 'active')`,
    [await hashPassword('admin-pass-123')],
  )
  app = await buildApp({ pool, rateLimitMax: 1000, authRateLimitMax: 1000, mailer: mail })
})

after(async () => {
  await app.close()
  await pool.end()
})

describe('סיסמאות', () => {
  test('hash נכון ושגוי', async () => {
    const hash = await hashPassword('abc12345')
    assert.equal(await verifyPassword('abc12345', hash), true)
    assert.equal(await verifyPassword('abc12346', hash), false)
    assert.equal(await verifyPassword('abc12345', 'garbage'), false)
  })
})

describe('הרשמה והתחברות', () => {
  test('הרשמה, me ויציאה', async () => {
    const c = client()
    const register = await c.call('POST', '/api/auth/register', student())
    assert.equal(register.status, 200)
    assert.equal(register.body.user.role, 'student')
    assert.equal(register.body.user.username, 'דנה כהן')
    assert.equal(register.body.user.password, undefined)
    assert.match(register.headers['set-cookie'], /HttpOnly/i)

    const me = await c.call('GET', '/api/auth/me')
    assert.equal(me.body.user.email, 'dana@example.com')

    await c.call('POST', '/api/auth/logout', {})
    const after = await c.call('GET', '/api/auth/me')
    assert.equal(after.body.user, null)
  })

  test('הסיסמה לא נשמרת כטקסט', async () => {
    const { rows } = await pool.query(`SELECT password_hash FROM users WHERE email = 'dana@example.com'`)
    assert.ok(rows[0].password_hash.startsWith('scrypt$'))
    assert.ok(!rows[0].password_hash.includes('secret123'))
  })

  test('מייל קיים דורש אישור מפורש, ושם זהה מקבל מספר סידורי', async () => {
    const c = client()
    const dup = await c.call('POST', '/api/auth/register', student({ firstName: 'אחרת' }))
    assert.equal(dup.status, 409)
    assert.equal(dup.body.emailExists, true)
    const sameName = await c.call('POST', '/api/auth/register', student({ email: 'dana2@example.com' }))
    assert.equal(sameName.status, 200)
    assert.equal(sameName.body.user.username, 'דנה כהן 2')
  })

  test('תאומות עם אותו מייל: כל אחת נכנסת לחשבון שלה לפי הסיסמה', async () => {
    const first = student({ email: 'twins@example.com', firstName: 'רחל', password: 'rachel123' })
    const second = student({ email: 'twins@example.com', firstName: 'לאה', password: 'leah1234' })
    assert.equal((await client().call('POST', '/api/auth/register', first)).status, 200)
    assert.equal((await client().call('POST', '/api/auth/register', { ...second, anotherAccount: true })).status, 200)
    const login = password => client().call('POST', '/api/auth/login', { identifier: 'Twins@example.com', password })
    assert.equal((await login('rachel123')).body.user.firstName, 'רחל')
    assert.equal((await login('leah1234')).body.user.firstName, 'לאה')
    assert.equal((await login('wrong-pass')).status, 401)
  })

  test('אותו מייל ואותה סיסמה: מתבקשים להיכנס בשם המשתמש', async () => {
    const make = firstName => client().call('POST', '/api/auth/register',
      student({ email: 'same-pass@example.com', firstName, anotherAccount: true }))
    await make('נועה')
    await make('תמר')
    const byEmail = await client().call('POST', '/api/auth/login', { identifier: 'same-pass@example.com', password: 'secret123' })
    assert.equal(byEmail.status, 409)
    assert.match(byEmail.body.error, /נועה כהן/)
    assert.match(byEmail.body.error, /תמר כהן/)
    const byName = await client().call('POST', '/api/auth/login', { identifier: 'תמר כהן', password: 'secret123' })
    assert.equal(byName.body.user.firstName, 'תמר')
  })

  test('שחזור סיסמה למייל משותף: מייל נפרד לכל חשבון, עם שם המשתמש', async () => {
    mail.sent.length = 0
    await client().call('POST', '/api/auth/forgot-password', { email: 'twins@example.com' })
    await new Promise(resolve => setTimeout(resolve, 50))
    assert.equal(mail.sent.length, 2)
    const all = mail.sent.map(message => message.text).join('\n')
    assert.match(all, /רחל כהן/)
    assert.match(all, /לאה כהן/)
    mail.sent.length = 0
  })

  test('הוספת מנהל לפי מייל שמשותף לכמה חשבונות נדחית, כדי לא להעלות את החשבון הלא נכון', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    const res = await admin.call('POST', '/api/admin/admins', { email: 'twins@example.com', currentPassword: 'admin-pass-123', promote: true })
    assert.equal(res.status, 409)
    const { rows } = await pool.query(`SELECT count(*)::int AS n FROM users WHERE email = 'twins@example.com' AND role = 'admin'`)
    assert.equal(rows[0].n, 0)
  })

  test('ולידציה: סיסמה קצרה, מייל לא תקין, שדות חסרים', async () => {
    const c = client()
    assert.equal((await c.call('POST', '/api/auth/register', student({ email: 'x1@example.com', password: '123' }))).status, 400)
    assert.equal((await c.call('POST', '/api/auth/register', student({ email: 'not-an-email' }))).status, 400)
    assert.equal((await c.call('POST', '/api/auth/register', student({ email: 'x2@example.com', lastName: '' }))).status, 400)
    // עיר אינה חובה
    assert.equal((await client().call('POST', '/api/auth/register', student({ email: 'nocity@example.com', firstName: 'בלי', city: '' }))).status, 200)
  })

  test('התחברות בשם משתמש או במייל, וסיסמה שגויה', async () => {
    const byName = await client().call('POST', '/api/auth/login', { identifier: 'דנה כהן', password: 'secret123' })
    assert.equal(byName.status, 200)
    const byEmail = await client().call('POST', '/api/auth/login', { identifier: 'DANA@example.com', password: 'secret123' })
    assert.equal(byEmail.status, 200)
    const bad = await client().call('POST', '/api/auth/login', { identifier: 'dana@example.com', password: 'wrong' })
    assert.equal(bad.status, 401)
    const missing = await client().call('POST', '/api/auth/login', { identifier: 'nobody@example.com', password: 'wrong' })
    assert.equal(missing.status, 401)
    assert.deepEqual(bad.body, missing.body)
  })

  test('משתמש חסום ומנוי שפג לא מתחברים', async () => {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email: 'blocked@example.com', firstName: 'חסום' }))
    await pool.query(`UPDATE users SET disabled = true WHERE email = 'blocked@example.com'`)
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'blocked@example.com', password: 'secret123' })).status, 403)

    await c.call('POST', '/api/auth/register', student({ email: 'old@example.com', firstName: 'ישן' }))
    await pool.query(`UPDATE users SET subscription_date = now() - interval '400 days', subscription_until = NULL WHERE email = 'old@example.com'`)
    const expired = await client().call('POST', '/api/auth/login', { identifier: 'old@example.com', password: 'secret123' })
    assert.equal(expired.status, 200)
    assert.equal(expired.body.user.subscription.valid, false)
  })

  test('עדכון פרופיל', async () => {
    const c = client()
    await c.call('POST', '/api/auth/login', { identifier: 'dana@example.com', password: 'secret123' })
    const update = await c.call('PATCH', '/api/auth/me', { firstName: 'דנה', lastName: 'לוי', city: 'חיפה', phone: '050' })
    assert.equal(update.body.user.lastName, 'לוי')
    const invalid = await c.call('PATCH', '/api/auth/me', { firstName: '', lastName: 'x', city: 'y' })
    assert.equal(invalid.status, 400)
  })
})

describe('הגנות', () => {
  test('בקשה שמשנה נתונים בלי Origin, או ממקור זר, נחסמת', async () => {
    const noOrigin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: 'a', password: 'b' } })
    assert.equal(noOrigin.statusCode, 403)
    const foreign = await app.inject({
      method: 'POST', url: '/api/auth/login', payload: { identifier: 'a', password: 'b' },
      headers: { origin: 'https://evil.example', host: 'localhost:5180' },
    })
    assert.equal(foreign.statusCode, 403)
  })

  test('נתיבים מוגנים דורשים התחברות', async () => {
    const c = client()
    assert.equal((await c.call('GET', '/api/questions')).status, 401)
    assert.equal((await c.call('POST', '/api/results', {})).status, 401)
    assert.equal((await c.call('GET', '/api/admin/users')).status, 401)
  })

  test('תלמיד לא ניגש לניהול', async () => {
    const c = client()
    await c.call('POST', '/api/auth/login', { identifier: 'dana@example.com', password: 'secret123' })
    assert.equal((await c.call('GET', '/api/admin/users')).status, 403)
    assert.equal((await c.call('POST', '/api/admin/questions', {})).status, 403)
    assert.equal((await c.call('PATCH', '/api/admin/users/00000000-0000-0000-0000-000000000000', { disabled: true })).status, 403)
  })

  test('אי אפשר להפוך למנהל דרך ההרשמה', async () => {
    const c = client()
    const res = await c.call('POST', '/api/auth/register', { ...student({ email: 'sneaky@example.com', firstName: 'ערמומי' }), role: 'admin' })
    assert.equal(res.body.user.role, 'student')
    assert.equal((await c.call('GET', '/api/admin/users')).status, 403)
  })
})

describe('שאלות וניהול', () => {
  const sample = {
    grade: 'grade-8', subject: 'בדיקה', level: 'תת-נושא א', activityType: 'practice', type: 'multiple',
    text: 'כמה זה 1+1?', options: ['1', '2', '3'], correct_answer: ['2'],
  }
  let admin
  let studentClient
  let questionId

  before(async () => {
    admin = client()
    assert.equal((await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })).status, 200)
    studentClient = client()
    await studentClient.call('POST', '/api/auth/login', { identifier: 'dana@example.com', password: 'secret123' })
  })

  test('מנהל יוצר שאלה, ותלמיד רואה אותה', async () => {
    const created = await admin.call('POST', '/api/admin/questions', sample)
    assert.equal(created.status, 200)
    questionId = created.body.question.id
    const list = await studentClient.call('GET', '/api/questions')
    const found = list.body.questions.find(q => q.id === questionId)
    assert.equal(found.text, 'כמה זה 1+1?')
  })

  test('ולידציה של שאלה', async () => {
    assert.equal((await admin.call('POST', '/api/admin/questions', { ...sample, text: ' ' })).status, 400)
    assert.equal((await admin.call('POST', '/api/admin/questions', { ...sample, type: 'weird' })).status, 400)
    assert.equal((await admin.call('POST', '/api/admin/questions', { ...sample, correct_answer: [] })).status, 400)
  })

  test('עדכון שאלה נשמר ונרשם ביומן', async () => {
    const updated = await admin.call('PUT', `/api/admin/questions/${questionId}`, { ...sample, text: 'כמה זה 2+2?', correct_answer: ['4'], options: ['3', '4'] })
    assert.equal(updated.status, 200)
    const list = await studentClient.call('GET', '/api/questions')
    assert.equal(list.body.questions.find(q => q.id === questionId).text, 'כמה זה 2+2?')
    const log = await admin.call('GET', `/api/admin/audit?entity=question&id=${questionId}`)
    assert.deepEqual(log.body.entries.map(e => e.action).sort(), ['create', 'update'])
    assert.equal(log.body.entries.find(e => e.action === 'update').before.text, 'כמה זה 1+1?')
  })

  test('מחיקה רכה, והחזרה', async () => {
    const del = await admin.call('POST', '/api/admin/questions/delete', { ids: [questionId] })
    assert.equal(del.body.deleted, 1)
    assert.equal((await studentClient.call('GET', '/api/questions')).body.questions.some(q => q.id === questionId), false)
    assert.equal((await admin.call('PUT', `/api/admin/questions/${questionId}`, sample)).status, 404)
    assert.equal((await admin.call('POST', `/api/admin/questions/${questionId}/restore`, {})).status, 200)
    assert.equal((await studentClient.call('GET', '/api/questions')).body.questions.some(q => q.id === questionId), true)
  })

  test('תוצאות והתקדמות נשמרות למשתמש המחובר בלבד', async () => {
    const saved = await studentClient.call('POST', '/api/results', { subject: 'בדיקה', age: 'grade-8', score: 3, total: 5, percent: 60, userId: 'someone-else' })
    assert.equal(saved.status, 200)
    const mine = await studentClient.call('GET', '/api/results/me')
    assert.equal(mine.body.results.length, 1)
    const other = client()
    await other.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    assert.equal((await other.call('GET', '/api/results/me')).body.results.length, 0)
    const all = await other.call('GET', '/api/admin/results')
    assert.equal(all.body.results.length, 1)
    assert.notEqual(all.body.results[0].userId, 'someone-else')

    await studentClient.call('PUT', '/api/progress/key-1', { currentIdx: 2 })
    assert.deepEqual((await studentClient.call('GET', '/api/progress')).body.progress['key-1'], { currentIdx: 2 })
    await studentClient.call('DELETE', '/api/progress/key-1')
    assert.deepEqual((await studentClient.call('GET', '/api/progress')).body.progress, {})
  })

  test('מנהל חוסם משתמש ומעדכן מנוי, ולא חוסם את עצמו', async () => {
    const users = (await admin.call('GET', '/api/admin/users')).body.users
    const dana = users.find(u => u.email === 'dana@example.com')
    const adminUser = users.find(u => u.role === 'admin')
    assert.ok(dana.results_count >= 1)
    assert.equal((await admin.call('PATCH', `/api/admin/users/${adminUser.id}`, { disabled: true })).status, 400)
    const sub = await admin.call('PATCH', `/api/admin/users/${dana.id}`, { subscriptionStatus: 'active', subscriptionUntil: '2030-01-01' })
    assert.equal(sub.body.user.subscription_status, 'active')
    const block = await admin.call('PATCH', `/api/admin/users/${dana.id}`, { disabled: true })
    assert.equal(block.body.user.disabled, true)
    // אחרי החסימה ההתחברות הפעילה של התלמיד כבר לא תקפה
    assert.equal((await studentClient.call('GET', '/api/auth/me')).body.user, null)
  })

  test('מנהל מאפס סיסמה: הישנה לא עובדת, ההתחברות הפעילה מתבטלת, והסיסמה לא ביומן', async () => {
    const forgetful = client()
    await forgetful.call('POST', '/api/auth/register', student({ email: 'forgetful@example.com', firstName: 'שכחן' }))
    const users = (await admin.call('GET', '/api/admin/users')).body.users
    const target = users.find(u => u.email === 'forgetful@example.com')
    assert.ok(target.subscription.valid)

    assert.equal((await admin.call('PATCH', `/api/admin/users/${target.id}`, { newPassword: '123' })).status, 400)
    assert.equal((await studentClient.call('PATCH', `/api/admin/users/${target.id}`, { newPassword: 'whatever123' })).status, 401)
    assert.equal((await admin.call('PATCH', `/api/admin/users/${target.id}`, { newPassword: 'fresh-pass-1' })).status, 200)

    assert.equal((await forgetful.call('GET', '/api/auth/me')).body.user, null)
    const retry = client()
    assert.equal((await retry.call('POST', '/api/auth/login', { identifier: 'forgetful@example.com', password: 'secret123' })).status, 401)
    assert.equal((await retry.call('POST', '/api/auth/login', { identifier: 'forgetful@example.com', password: 'fresh-pass-1' })).status, 200)

    const log = await admin.call('GET', `/api/admin/audit?entity=user&id=${target.id}`)
    assert.ok(log.body.entries.some(entry => entry.action === 'reset_password'))
    assert.ok(!JSON.stringify(log.body.entries).includes('fresh-pass-1'))
  })
})


describe('אבטחה והגנות נוספות', () => {
  test('הרשמה דורשת אישור תנאים', async () => {
    const c = client()
    const res = await c.call('POST', '/api/auth/register', student({ email: 'noterms@example.com', acceptTerms: false }))
    assert.equal(res.status, 400)
    const row = await pool.query("SELECT terms_accepted_at, terms_version FROM users WHERE email = 'dana@example.com'")
    assert.ok(row.rows[0].terms_accepted_at)
    assert.ok(row.rows[0].terms_version)
  })

  test('שם משתמש שנשלח מהלקוח מתעלמים ממנו (אי אפשר לתפוס מייל של אחר)', async () => {
    const c = client()
    const res = await c.call('POST', '/api/auth/register', student({ email: 'squatter@example.com', firstName: 'תוקף', lastName: 'בדיקה', username: 'victim@example.com' }))
    assert.equal(res.status, 200)
    assert.equal(res.body.user.username, 'תוקף בדיקה')
    // מי שנרשם אחר כך עם המייל שניסו לתפוס, עדיין נכנס רגיל עם המייל
    const victim = client()
    await victim.call('POST', '/api/auth/register', student({ email: 'victim@example.com', firstName: 'קורבן', lastName: 'בדיקה' }))
    const login = await client().call('POST', '/api/auth/login', { identifier: 'victim@example.com', password: 'secret123' })
    assert.equal(login.status, 200)
    assert.equal(login.body.user.firstName, 'קורבן')
  })

  test('אימות Turnstile: הרשמה נדחית כשהאימות נכשל', async () => {
    const strictApp = await buildApp({ pool, rateLimitMax: 1000, authRateLimitMax: 1000, verifyTurnstile: async token => token === 'good' })
    const call = payload => strictApp.inject({ method: 'POST', url: '/api/auth/register', payload, headers: ORIGIN })
    assert.equal((await call(student({ email: 'bot@example.com' }))).statusCode, 400)
    assert.equal((await call(student({ email: 'bot@example.com', turnstileToken: 'bad' }))).statusCode, 400)
    assert.equal((await call(student({ email: 'human@example.com', firstName: 'אנושי', turnstileToken: 'good' }))).statusCode, 200)
    await strictApp.close()
  })

  test('נעילה אחרי ניסיונות כושלים: לכל כתובת+חשבון, בלי לחסום חשבון אחר מאותה כתובת', async () => {
    const limited = await buildApp({ pool, rateLimitMax: 1000, authRateLimitMax: 1000, loginMaxPerIpAccount: 3, loginMaxPerAccount: 50 })
    const attempt = (identifier, password, ip = '1.2.3.4') => limited.inject({
      method: 'POST', url: '/api/auth/login', payload: { identifier, password }, headers: { ...ORIGIN, 'cf-connecting-ip': ip },
    })
    for (let i = 0; i < 3; i += 1) assert.equal((await attempt('squatter@example.com', 'wrong')).statusCode, 401)
    // גם הסיסמה הנכונה נחסמת בזמן הנעילה
    assert.equal((await attempt('squatter@example.com', 'secret123')).statusCode, 429)
    // חשבון אחר מאותה כתובת (כיתה משותפת) לא נפגע
    assert.equal((await attempt('victim@example.com', 'secret123')).statusCode, 200)
    // אותו חשבון מכתובת אחרת לא ננעל (מניעת נעילה זדונית של תלמיד)
    assert.equal((await attempt('squatter@example.com', 'secret123', '9.9.9.9')).statusCode, 200)
    await limited.close()
  })

  test('נעילה לפי חשבון מכל הכתובות יחד', async () => {
    const limited = await buildApp({ pool, rateLimitMax: 1000, authRateLimitMax: 1000, loginMaxPerIpAccount: 100, loginMaxPerAccount: 4 })
    const attempt = (ip, password) => limited.inject({
      method: 'POST', url: '/api/auth/login', payload: { identifier: 'human@example.com', password }, headers: { ...ORIGIN, 'cf-connecting-ip': ip },
    })
    for (let i = 0; i < 4; i += 1) assert.equal((await attempt(`10.0.0.${i}`, 'wrong')).statusCode, 401)
    assert.equal((await attempt('10.0.0.99', 'secret123')).statusCode, 429)
    await limited.close()
  })

  test('כותרת X-Forwarded-For מזויפת לא עוקפת הגבלה (מפתח לפי CF-Connecting-IP)', async () => {
    const limited = await buildApp({ pool, authRateLimitMax: 3 })
    const codes = []
    for (let i = 0; i < 5; i += 1) {
      const res = await limited.inject({
        method: 'POST', url: '/api/auth/login', payload: { identifier: 'x@example.com', password: 'bad' },
        headers: { ...ORIGIN, 'cf-connecting-ip': '7.7.7.7', 'x-forwarded-for': `1.1.1.${i}` },
      })
      codes.push(res.statusCode)
    }
    await limited.close()
    assert.deepEqual(codes, [401, 401, 401, 429, 429])
  })

  test('תשובות ה-API לא נשמרות במטמון', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' })
    assert.equal(res.headers['cache-control'], 'no-store')
  })

  test('מנוי שפג תוקפו חוסם את התוכן גם בהתחברות קיימת', async () => {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email: 'expiring@example.com', firstName: 'פוקע' }))
    assert.equal((await c.call('GET', '/api/questions')).status, 200)
    await pool.query("UPDATE users SET subscription_status = 'expired' WHERE email = 'expiring@example.com'")
    assert.equal((await c.call('GET', '/api/auth/me')).body.user.subscription.valid, false)
    const blocked = await c.call('GET', '/api/questions')
    assert.equal(blocked.status, 403)
    assert.equal(blocked.body.expired, true)
    await pool.query("UPDATE users SET subscription_status = 'active', subscription_until = NULL WHERE email = 'expiring@example.com'")
    assert.equal((await c.call('GET', '/api/questions')).status, 200)
  })

  test('סיסמה ארוכה מדי נדחית', async () => {
    const res = await client().call('POST', '/api/auth/register', student({ email: 'long@example.com', password: 'x'.repeat(201) }))
    assert.equal(res.status, 400)
  })

  test('תוצאה לא תקינה או גדולה נדחית', async () => {
    const c = client()
    await c.call('POST', '/api/auth/login', { identifier: 'human@example.com', password: 'secret123' })
    assert.equal((await c.call('POST', '/api/results', { subject: 'x', score: 5, total: 10, percent: 500 })).status, 400)
    assert.equal((await c.call('POST', '/api/results', { subject: 'x', score: -1, total: 10, percent: 10 })).status, 400)
    assert.equal((await c.call('POST', '/api/results', { subject: 'x', score: 5, total: 10, percent: 50, junk: 'a'.repeat(30000) })).status, 413)
    assert.equal((await c.call('POST', '/api/results', { subject: 'x', score: 5, total: 10, percent: 50 })).status, 200)
    assert.equal((await c.call('PUT', '/api/progress/big', { blob: 'a'.repeat(210000) })).status, 413)
  })

  test('מנהל מייצא ומוחק תלמיד, ולא מוחק מנהל או את עצמו', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    const users = (await admin.call('GET', '/api/admin/users')).body.users
    const target = users.find(u => u.email === 'human@example.com')
    const adminUser = users.find(u => u.role === 'admin')

    const exported = await admin.call('GET', `/api/admin/users/${target.id}/export`)
    assert.equal(exported.status, 200)
    assert.equal(exported.body.profile.email, 'human@example.com')
    assert.ok(exported.body.results.length >= 1)
    assert.equal(exported.body.profile.password_hash, undefined)

    assert.equal((await admin.call('DELETE', `/api/admin/users/${adminUser.id}`)).status, 400)
    assert.equal((await admin.call('DELETE', `/api/admin/users/${target.id}`)).status, 200)
    assert.equal((await pool.query('SELECT 1 FROM users WHERE id = $1', [target.id])).rowCount, 0)
    assert.equal((await pool.query('SELECT 1 FROM results WHERE user_id = $1', [target.id])).rowCount, 0)
    const log = await admin.call('GET', `/api/admin/audit?entity=user&id=${target.id}`)
    assert.ok(log.body.entries.some(e => e.action === 'delete'))
    assert.ok(!JSON.stringify(log.body.entries).includes('human@example.com'))
    assert.equal((await client().call('GET', `/api/admin/users/${target.id}/export`)).status, 401)
  })

  test('תלמיד מייצא ומוחק את החשבון של עצמו, באישור סיסמה', async () => {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email: 'leaver@example.com', firstName: 'עוזב' }))
    const mine = await c.call('GET', '/api/auth/me/export')
    assert.equal(mine.body.profile.email, 'leaver@example.com')
    assert.equal((await c.call('DELETE', '/api/auth/me', { password: 'wrong-pass' })).status, 403)
    assert.equal((await c.call('DELETE', '/api/auth/me', { password: 'secret123' })).status, 200)
    assert.equal((await pool.query("SELECT 1 FROM users WHERE email = 'leaver@example.com'")).rowCount, 0)
    assert.equal((await c.call('GET', '/api/auth/me')).body.user, null)
  })

  test('מנהל לא נמחק דרך מחיקה עצמית', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    assert.equal((await admin.call('DELETE', '/api/auth/me', { password: 'admin-pass-123' })).status, 403)
  })

  test('רשימת שאלות שנמחקו למסך השחזור', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    const q = await admin.call('POST', '/api/admin/questions', { grade: 'grade-8', subject: 'שחזור', activityType: 'practice', type: 'open', text: 'שאלה למחיקה', correct_answer: ['כן'] })
    await admin.call('POST', '/api/admin/questions/delete', { ids: [q.body.question.id] })
    const deleted = await admin.call('GET', '/api/admin/questions/deleted')
    assert.ok(deleted.body.questions.some(item => item.id === q.body.question.id))
    assert.equal((await client().call('GET', '/api/admin/questions/deleted')).status, 401)
  })

  test('התחברות מנהל קצרה יותר מתלמיד', async () => {
    const admin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: 'admin@example.com', password: 'admin-pass-123' }, headers: ORIGIN })
    const stu = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier: 'victim@example.com', password: 'secret123' }, headers: ORIGIN })
    const expiry = response => new Date(String(response.headers['set-cookie']).match(/Expires=([^;]+)/i)[1]).getTime()
    assert.ok(expiry(admin) < expiry(stu))
  })
})

describe('כתובת לקוח, שינוי סיסמה ואימות קלט', () => {
  const fakeRequest = (headers, cloudflareOnly, remoteAddress = '10.0.0.5') => ({
    headers, ip: remoteAddress, socket: { remoteAddress }, server: { cloudflareOnly },
  })

  test('זיהוי כתובות של Cloudflare', () => {
    assert.equal(isCloudflareAddress('172.67.10.1'), true)
    assert.equal(isCloudflareAddress('2606:4700::1'), true)
    assert.equal(isCloudflareAddress('::ffff:104.16.0.1'), true)
    assert.equal(isCloudflareAddress('8.8.8.8'), false)
    assert.equal(isCloudflareAddress('לא כתובת'), false)
  })

  test('מצב קפדני: הכותרת מתקבלת רק מחיבור של Cloudflare', () => {
    const fromCloudflare = fakeRequest({ 'cf-connecting-ip': '5.5.5.5', 'x-forwarded-for': '172.67.10.1' }, true)
    assert.equal(clientIp(fromCloudflare), '5.5.5.5')
    // גישה ישירה עם כותרת מזויפת: משתמשים בכתובת החיבור האמיתית
    const direct = fakeRequest({ 'cf-connecting-ip': '5.5.5.5', 'x-forwarded-for': '9.9.9.9' }, true)
    assert.equal(clientIp(direct), '9.9.9.9')
    // כותרת X-Forwarded-For מזויפת בתחילת הרשימה לא משפיעה (הכתובת האחרונה היא שהוסיף הפרוקסי)
    const spoofedChain = fakeRequest({ 'cf-connecting-ip': '5.5.5.5', 'x-forwarded-for': '172.67.10.1, 9.9.9.9' }, true)
    assert.equal(clientIp(spoofedChain), '9.9.9.9')
  })

  test('בלי מצב קפדני ההתנהגות כמו קודם', () => {
    assert.equal(clientIp(fakeRequest({ 'cf-connecting-ip': '5.5.5.5' }, false)), '5.5.5.5')
    assert.equal(clientIp(fakeRequest({}, false)), '10.0.0.5')
  })

  test('שינוי סיסמה: דורש סיסמה נוכחית, מנתק מכשירים אחרים ומשאיר את הנוכחי', async () => {
    const first = client()
    const second = client()
    await first.call('POST', '/api/auth/register', student({ email: 'changer@example.com', firstName: 'מחליף' }))
    await second.call('POST', '/api/auth/login', { identifier: 'changer@example.com', password: 'secret123' })

    assert.equal((await client().call('POST', '/api/auth/change-password', { currentPassword: 'a', newPassword: 'b123456' })).status, 401)
    assert.equal((await first.call('POST', '/api/auth/change-password', { currentPassword: 'wrong-pass', newPassword: 'newpass123' })).status, 403)
    assert.equal((await first.call('POST', '/api/auth/change-password', { currentPassword: 'secret123', newPassword: '123' })).status, 400)
    assert.equal((await first.call('POST', '/api/auth/change-password', { currentPassword: 'secret123', newPassword: 'newpass123' })).status, 200)

    assert.ok((await first.call('GET', '/api/auth/me')).body.user)
    assert.equal((await second.call('GET', '/api/auth/me')).body.user, null)
    const retry = client()
    assert.equal((await retry.call('POST', '/api/auth/login', { identifier: 'changer@example.com', password: 'secret123' })).status, 401)
    assert.equal((await retry.call('POST', '/api/auth/login', { identifier: 'changer@example.com', password: 'newpass123' })).status, 200)
  })

  test('מזהה משתמש לא תקין בניהול נדחה ב-400, ותאריך תוצאה לא תקין לא קורס', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    assert.equal((await admin.call('DELETE', '/api/admin/users/not-a-uuid')).status, 400)
    assert.equal((await admin.call('GET', '/api/admin/users/xyz/export')).status, 400)
    assert.equal((await admin.call('PATCH', '/api/admin/users/xyz', { disabled: true })).status, 400)

    const diag = await admin.call('GET', '/api/admin/diagnostics/client-ip')
    assert.equal(diag.status, 200)
    assert.equal((await client().call('GET', '/api/admin/diagnostics/client-ip')).status, 401)

    const stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'dater@example.com', firstName: 'תאריך' }))
    const saved = await stu.call('POST', '/api/results', { subject: 'x', score: 1, total: 2, percent: 50, date: 'לא תאריך' })
    assert.equal(saved.status, 200)
  })
})

// מחזיר אסימון התחברות של המנהל (לבדיקות שצריכות כותרות גולמיות)
async function adminToken() {
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', headers: ORIGIN, payload: { identifier: 'admin@example.com', password: 'admin-pass-123' } })
  return String(res.headers['set-cookie']).split('=')[1].split(';')[0]
}

describe('שחזור סיסמה במייל', () => {
  const tokenFrom = message => message.text.match(/#token=([\w-]+)/)[1]
  async function register(email, firstName = 'שחזור') {
    const c = client()
    const res = await c.call('POST', '/api/auth/register', student({ email, firstName, password: 'old-pass-1' }))
    assert.equal(res.status, 200)
    return { c, id: res.body.user.id }
  }

  test('בקשה למייל קיים שולחת קישור עם אסימון בסולמית, ובמייל שלא קיים התשובה זהה ולא נשלח דבר', async () => {
    await register('reset-a@example.com')
    mail.sent.length = 0
    const known = await client().call('POST', '/api/auth/forgot-password', { email: 'Reset-A@Example.com ' })
    const unknown = await client().call('POST', '/api/auth/forgot-password', { email: 'nobody-here@example.com' })
    assert.deepEqual([known.status, known.body], [unknown.status, unknown.body])
    assert.equal(mail.sent.length, 1)
    const [message] = mail.sent
    assert.equal(message.to, 'reset-a@example.com')
    assert.match(message.text, /\/reset-password#token=[\w-]{40,}/, 'האסימון אחרי # ולא בשאילתה')
    assert.ok(message.html.includes('reset-password#token='))
    const stored = (await pool.query('SELECT token_hash FROM password_resets')).rows.map(row => row.token_hash).join()
    assert.ok(!stored.includes(tokenFrom(message)), 'נשמר רק hash')
  })

  test('קלט לא תקין נדחה, חשבון חסום לא מקבל מייל, והגבלת קצב לכל מייל', async () => {
    mail.sent.length = 0
    for (const email of ['', 'abc', 'a@b', 'x'.repeat(250) + '@example.com']) {
      assert.equal((await client().call('POST', '/api/auth/forgot-password', { email })).status, 400, email)
    }
    const { id } = await register('reset-blocked@example.com')
    await pool.query('UPDATE users SET disabled = true WHERE id = $1', [id])
    assert.equal((await client().call('POST', '/api/auth/forgot-password', { email: 'reset-blocked@example.com' })).status, 200)
    assert.equal(mail.sent.length, 0)

    const statuses = []
    for (let index = 0; index < 4; index += 1) statuses.push((await client().call('POST', '/api/auth/forgot-password', { email: 'reset-limit@example.com' })).status)
    assert.deepEqual(statuses, [200, 200, 200, 429])
  })

  test('איפוס מצליח: סיסמה חדשה נכנסת, הישנה לא, מתנתקים כל המכשירים, והקישור חד-פעמי', async () => {
    const { c } = await register('reset-b@example.com')
    assert.equal((await c.call('GET', '/api/auth/me')).body.user.email, 'reset-b@example.com')
    mail.sent.length = 0
    await client().call('POST', '/api/auth/forgot-password', { email: 'reset-b@example.com' })
    const token = tokenFrom(mail.sent[0])
    assert.equal((await client().call('POST', '/api/auth/reset-password/check', { token })).status, 200)

    assert.equal((await client().call('POST', '/api/auth/reset-password', { token, password: 'short' })).status, 400)
    assert.equal((await client().call('POST', '/api/auth/reset-password', { token, password: 'new-pass-22' })).status, 200)
    assert.equal(mail.sent.at(-1).subject.includes('הסיסמה שונתה'), true, 'נשלחת הודעה על השינוי')

    assert.equal((await c.call('GET', '/api/auth/me')).body.user, null, 'המכשיר הישן נותק')
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'reset-b@example.com', password: 'old-pass-1' })).status, 401)
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'reset-b@example.com', password: 'new-pass-22' })).status, 200)
    assert.equal((await client().call('POST', '/api/auth/reset-password', { token, password: 'third-pass-3' })).status, 400, 'אסימון לא משמש פעמיים')
    assert.equal((await client().call('POST', '/api/auth/reset-password/check', { token })).status, 400)
  })

  test('אסימון שגוי, פג תוקף, נדחה בבקשה חדשה, או של חשבון שנחסם - לא מתקבל', async () => {
    const { id } = await register('reset-c@example.com')
    mail.sent.length = 0
    const ask = async () => { await client().call('POST', '/api/auth/forgot-password', { email: 'reset-c@example.com' }); return tokenFrom(mail.sent.at(-1)) }
    for (const token of [undefined, '', 'abc', 'x'.repeat(43), 'y'.repeat(500)]) {
      assert.equal((await client().call('POST', '/api/auth/reset-password', { token, password: 'new-pass-22' })).status, 400, String(token))
    }
    const first = await ask()
    const second = await ask()
    assert.equal((await client().call('POST', '/api/auth/reset-password', { token: first, password: 'new-pass-22' })).status, 400, 'בקשה חדשה מבטלת את הקודמת')
    await pool.query(`UPDATE password_resets SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, [id])
    assert.equal((await client().call('POST', '/api/auth/reset-password', { token: second, password: 'new-pass-22' })).status, 400, 'פג תוקף')
    await pool.query('DELETE FROM password_resets WHERE user_id = $1', [id])
    const third = await ask()
    await pool.query('UPDATE users SET disabled = true WHERE id = $1', [id])
    assert.equal((await client().call('POST', '/api/auth/reset-password', { token: third, password: 'new-pass-22' })).status, 400, 'חשבון חסום')
  })

  test('כשל בשליחת המייל לא מפיל את הבקשה, ובלי הגדרת מייל השחזור כבוי', async () => {
    await register('reset-d@example.com')
    mail.failNext = true
    assert.equal((await client().call('POST', '/api/auth/forgot-password', { email: 'reset-d@example.com' })).status, 200)
    const off = await buildApp({ pool, rateLimitMax: 1000, authRateLimitMax: 1000, mailer: { enabled: false } })
    const res = await off.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'reset-d@example.com' }, headers: ORIGIN })
    assert.equal(res.statusCode, 503)
    await off.close()
  })

  test('מחיקת חשבון מוחקת גם את בקשות השחזור שלו', async () => {
    const { c, id } = await register('reset-e@example.com')
    await client().call('POST', '/api/auth/forgot-password', { email: 'reset-e@example.com' })
    assert.equal((await pool.query('SELECT 1 FROM password_resets WHERE user_id = $1', [id])).rowCount, 1)
    assert.equal((await c.call('DELETE', '/api/auth/me', { password: 'old-pass-1' })).status, 200)
    assert.equal((await pool.query('SELECT 1 FROM password_resets WHERE user_id = $1', [id])).rowCount, 0)
  })
})

describe('בדיקות קבלה: חשבון חסום, ייצוא Excel והרשאות', () => {
  async function adminClient() {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    return admin
  }

  test('חשבון חסום: הודעה ייעודית רק אחרי סיסמה נכונה, ובסיסמה שגויה ההודעה הרגילה', async () => {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email: 'blocked2@example.com', firstName: 'חסומה' }))
    await pool.query(`UPDATE users SET disabled = true WHERE email = 'blocked2@example.com'`)
    const wrong = await client().call('POST', '/api/auth/login', { identifier: 'blocked2@example.com', password: 'wrong-pass' })
    assert.equal(wrong.status, 401)
    assert.equal(wrong.body.error, 'שם משתמש או סיסמה שגויים')
    const right = await client().call('POST', '/api/auth/login', { identifier: 'blocked2@example.com', password: 'secret123' })
    assert.equal(right.status, 403)
    assert.equal(right.body.error, 'חשבונך חסום. יש לפנות למנהל המערכת')
    assert.equal(right.body.blocked, true)
    assert.equal(right.headers['set-cookie'], undefined)
  })

  test('ייצוא Excel: קובץ אמיתי, גיליונות בעברית, מימין לשמאל, בלי מידע רגיש', async () => {
    const stu = client()
    const reg = await stu.call('POST', '/api/auth/register', student({ email: 'xl@example.com', firstName: 'אקסל', lastName: 'לוי' }))
    assert.equal(reg.status, 200)
    await stu.call('POST', '/api/results', { subject: 'תנך', age: 'grade-8', level: 'ספר בראשית', activityType: 'practice', score: 7, total: 10, percent: 70, date: '2026-11-20T10:00:00.000Z' })
    await stu.call('PUT', `/api/progress/${encodeURIComponent('k1')}`, { grade: 'grade-8', subject: 'תנך', level: 'שמות', activityType: 'practice', questionCount: 12, results: [{ correct: true }, { correct: false }], updatedAt: '2026-11-21T09:00:00.000Z' })
    const id = (await (await adminClient()).call('GET', '/api/admin/users')).body.users.find(u => u.email === 'xl@example.com').id

    const response = await app.inject({
      method: 'GET', url: `/api/admin/users/${id}/export?format=xlsx`,
      headers: { ...ORIGIN, cookie: `${config.cookieName}=${await adminToken()}` },
    })
    assert.equal(response.statusCode, 200)
    assert.match(response.headers['content-type'], /spreadsheetml\.sheet/)
    const disposition = decodeURIComponent(response.headers['content-disposition'])
    assert.match(disposition, /אקסל_לוי_\d{4}-\d{2}-\d{2}\.xlsx/)

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(response.rawPayload)
    assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), ['פרטים אישיים', 'מנוי וחשבון', 'התקדמות בלמידה', 'תוצאות חידונים', 'תשלומים'])
    for (const sheet of workbook.worksheets) assert.equal(sheet.views[0].rightToLeft, true)
    assert.equal(workbook.getWorksheet('פרטים אישיים').getRow(1).getCell(1).value, 'שם פרטי')
    assert.equal(workbook.getWorksheet('פרטים אישיים').getRow(2).getCell(1).value, 'אקסל')
    const results = workbook.getWorksheet('תוצאות חידונים').getRow(2)
    assert.equal(results.getCell(3).value, 'תנך')
    assert.equal(results.getCell(8).value, 70)
    const progress = workbook.getWorksheet('התקדמות בלמידה').getRow(2)
    assert.equal(progress.getCell(5).value, 2)
    assert.equal(progress.getCell(6).value, 1)

    const text = workbook.worksheets.map(sheet => JSON.stringify(sheet.getSheetValues())).join('')
    assert.ok(!/scrypt\$|password|token|session/i.test(text))
  })

  test('ייצוא Excel: תלמיד ואורח נדחים, ומזהה לא קיים הוא 404', async () => {
    const stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'xl2@example.com', firstName: 'אחר' }))
    const other = (await (await adminClient()).call('GET', '/api/admin/users')).body.users.find(u => u.email === 'xl@example.com')
    assert.equal((await stu.call('GET', `/api/admin/users/${other.id}/export?format=xlsx`)).status, 403)
    assert.equal((await client().call('GET', `/api/admin/users/${other.id}/export?format=xlsx`)).status, 401)
    assert.equal((await (await adminClient()).call('GET', '/api/admin/users/00000000-0000-0000-0000-000000000000/export?format=xlsx')).status, 404)
  })

  test('תלמיד לא רואה נתונים של תלמיד אחר (תוצאות, התקדמות, ייצוא עצמי)', async () => {
    const a = client()
    const b = client()
    await a.call('POST', '/api/auth/register', student({ email: 'iso-a@example.com', firstName: 'אלף' }))
    await b.call('POST', '/api/auth/register', student({ email: 'iso-b@example.com', firstName: 'בית' }))
    await a.call('POST', '/api/results', { subject: 'סודי-א', score: 1, total: 1, percent: 100 })
    await a.call('PUT', '/api/progress/secret-a', { subject: 'סודי-א' })
    assert.ok(!JSON.stringify((await b.call('GET', '/api/results/me')).body).includes('סודי-א'))
    assert.ok(!JSON.stringify((await b.call('GET', '/api/progress')).body).includes('סודי-א'))
    assert.ok(!JSON.stringify((await b.call('GET', '/api/auth/me/export')).body).includes('סודי-א'))
    // userId שנשלח בגוף הבקשה מתעלמים ממנו
    const aId = (await a.call('GET', '/api/auth/me')).body.user.id
    await b.call('POST', '/api/results', { subject: 'מתחזה', userId: aId, score: 1, total: 1, percent: 100 })
    assert.ok(!JSON.stringify((await a.call('GET', '/api/results/me')).body).includes('מתחזה'))
    // תלמיד לא יכול לגשת לנתיבי הניהול
    for (const url of ['/api/admin/users', '/api/admin/results', '/api/admin/audit', '/api/admin/questions/deleted', '/api/admin/diagnostics/client-ip']) {
      assert.equal((await b.call('GET', url)).status, 403, url)
    }
  })

  test('Turnstile מול Cloudflare: אסימון חסר, נדחה, שירות לא זמין וקבלה תקינה', async () => {
    const originalFetch = globalThis.fetch
    const originalSecret = config.turnstileSecret
    const calls = []
    try {
      config.turnstileSecret = 'test-secret'
      globalThis.fetch = async (url, options) => {
        calls.push({ url, body: String(options.body) })
        return { json: async () => ({ success: String(options.body).includes('response=good') }) }
      }
      assert.equal(await verifyTurnstileToken('', '1.1.1.1'), false)
      assert.equal(await verifyTurnstileToken(undefined, '1.1.1.1'), false)
      assert.equal(await verifyTurnstileToken('x'.repeat(3000), '1.1.1.1'), false)
      assert.equal(calls.length, 0)
      assert.equal(await verifyTurnstileToken('bad', '1.1.1.1'), false)
      assert.equal(await verifyTurnstileToken('good', '1.1.1.1'), true)
      assert.match(calls.at(-1).body, /secret=test-secret/)
      assert.match(calls.at(-1).body, /remoteip=1\.1\.1\.1/)
      globalThis.fetch = async () => { throw new Error('network') }
      assert.equal(await verifyTurnstileToken('good', '1.1.1.1'), false)
      config.turnstileSecret = ''
      assert.equal(await verifyTurnstileToken('', '1.1.1.1'), true)
    } finally {
      globalThis.fetch = originalFetch
      config.turnstileSecret = originalSecret
    }
  })

  test('Turnstile: אסימון חד-פעמי (שימוש חוזר נדחה), ובלי אסימון אין חשבון', async () => {
    const used = new Set()
    const strictApp = await buildApp({
      pool,
      verifyTurnstile: async token => {
        if (token !== 'one-time' || used.has(token)) return false
        used.add(token)
        return true
      },
    })
    const register = (email, token) => strictApp.inject({
      method: 'POST', url: '/api/auth/register', headers: ORIGIN,
      payload: student({ email, firstName: 'טורנסטייל', turnstileToken: token }),
    })
    assert.equal((await register('ts1@example.com', undefined)).statusCode, 400)
    assert.equal((await register('ts1@example.com', 'one-time')).statusCode, 200)
    assert.equal((await register('ts2@example.com', 'one-time')).statusCode, 400)
    const created = await pool.query(`SELECT email FROM users WHERE email IN ('ts1@example.com', 'ts2@example.com')`)
    assert.deepEqual(created.rows.map(row => row.email), ['ts1@example.com'])
    await strictApp.close()
  })

  test('עוגיית ההתחברות: HttpOnly, SameSite, Path, Secure בפרודקשן, ובבסיס נשמר רק hash', async () => {
    const original = config.isProd
    config.isProd = true
    try {
      const res = await app.inject({
        method: 'POST', url: '/api/auth/register', headers: ORIGIN,
        payload: student({ email: 'cookie@example.com', firstName: 'עוגייה' }),
      })
      assert.equal(res.statusCode, 200)
      const cookie = String(res.headers['set-cookie'])
      assert.match(cookie, /HttpOnly/i)
      assert.match(cookie, /SameSite=Lax/i)
      assert.match(cookie, /Path=\//i)
      assert.match(cookie, /Secure/i)
      const token = cookie.split('=')[1].split(';')[0]
      assert.ok(!JSON.stringify(res.json()).includes(token))
      const stored = await pool.query('SELECT token_hash FROM sessions')
      assert.ok(stored.rows.every(row => row.token_hash !== token))
    } finally {
      config.isProd = original
    }
  })

  test('יציאה מוחקת את ההתחברות בשרת, ואסימון שנגנב כבר לא עובד', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', headers: ORIGIN, payload: student({ email: 'logout@example.com', firstName: 'יציאה' }) })
    const token = String(res.headers['set-cookie']).split('=')[1].split(';')[0]
    const cookieHeader = { ...ORIGIN, cookie: `${config.cookieName}=${token}` }
    assert.ok((await app.inject({ method: 'GET', url: '/api/auth/me', headers: cookieHeader })).json().user)
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: cookieHeader })
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: cookieHeader })).json().user, null)
  })

  test('איפוס סיסמה ע"י מנהל מקצה לקצה: ישנה לא תקפה, חדשה עובדת, סשנים בוטלו, ביומן בלי הסיסמה', async () => {
    const stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'reset2@example.com', firstName: 'איפוס' }))
    const second = client()
    await second.call('POST', '/api/auth/login', { identifier: 'reset2@example.com', password: 'secret123' })
    const admin = await adminClient()
    const id = (await admin.call('GET', '/api/admin/users')).body.users.find(u => u.email === 'reset2@example.com').id
    assert.equal((await admin.call('PATCH', `/api/admin/users/${id}`, { newPassword: 'Brand-New-77' })).status, 200)
    assert.equal((await stu.call('GET', '/api/auth/me')).body.user, null)
    assert.equal((await second.call('GET', '/api/auth/me')).body.user, null)
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'reset2@example.com', password: 'secret123' })).status, 401)
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'reset2@example.com', password: 'Brand-New-77' })).status, 200)
    const log = JSON.stringify((await admin.call('GET', `/api/admin/audit?entity=user&id=${id}`)).body)
    assert.ok(log.includes('reset_password'))
    assert.ok(!log.includes('Brand-New-77'))
  })

  test('מנוי שהסתיים מנתק סשן קיים, וחסימה מחזירה הודעה ייעודית בכניסה', async () => {
    const stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'revoke@example.com', firstName: 'ביטול' }))
    const admin = await adminClient()
    const id = (await admin.call('GET', '/api/admin/users')).body.users.find(u => u.email === 'revoke@example.com').id
    assert.ok((await stu.call('GET', '/api/auth/me')).body.user)
    await admin.call('PATCH', `/api/admin/users/${id}`, { subscriptionStatus: 'expired' })
    assert.equal((await stu.call('GET', '/api/questions')).status, 403)
    await admin.call('PATCH', `/api/admin/users/${id}`, { subscriptionStatus: 'active', subscriptionUntil: '2031-01-01', disabled: true })
    assert.equal((await client().call('POST', '/api/auth/login', { identifier: 'revoke@example.com', password: 'secret123' })).status, 403)
  })
})

describe('תשלומים: גישה מוגבלת, אישור תשלום ורישום ידני', () => {
  const DAY = 86400000
  let admin
  before(async () => {
    admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
  })

  async function newStudent(email, firstName) {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email, firstName }))
    const id = (await c.call('GET', '/api/auth/me')).body.user.id
    return { c, id }
  }
  const expire = id => pool.query("UPDATE users SET subscription_status = 'expired' WHERE id = $1", [id])
  const userRow = async id => (await pool.query('SELECT * FROM users WHERE id = $1', [id])).rows[0]

  test('מנוי שפג: רק פעולות חשבון ותשלום פתוחות, כל התוכן חסום', async () => {
    const { c, id } = await newStudent('pay-limited@example.com', 'מוגבל')
    await expire(id)
    for (const [method, url, payload] of [
      ['GET', '/api/questions'], ['GET', '/api/progress'], ['PUT', '/api/progress/k', { a: 1 }], ['DELETE', '/api/progress/k'],
      ['GET', '/api/results/me'], ['POST', '/api/results', { subject: 'x', score: 1, total: 1, percent: 100 }],
    ]) {
      const res = await c.call(method, url, payload)
      assert.equal(res.status, 403, `${method} ${url}`)
      assert.equal(res.body.expired, true, `${method} ${url}`)
    }
    for (const url of ['/api/billing', '/api/auth/me', '/api/auth/me/export']) {
      assert.equal((await c.call('GET', url)).status, 200, url)
    }
    for (const url of ['/api/admin/users', '/api/admin/plans', `/api/admin/users/${id}/payments`]) {
      assert.equal((await c.call('GET', url)).status, 403, url)
    }
    // לא יכול להאריך לעצמו
    assert.equal((await c.call('POST', `/api/admin/users/${id}/payments`, { requestId: crypto.randomUUID(), method: 'cash', amountAgorot: 1, durationDays: 365 })).status, 403)
    assert.equal((await c.call('PATCH', `/api/admin/users/${id}`, { subscriptionStatus: 'active' })).status, 403)
    assert.equal((await client().call('GET', '/api/billing')).status, 401)
  })

  test('חישוב תקופה: מהיום אם פג, בהמשך לתקופה קיימת, ובלי לקצר מנוי ללא הגבלה', () => {
    const now = Date.parse('2026-12-01T00:00:00Z')
    const expired = nextSubscription({ subscription_status: 'expired', subscription_until: '2027-01-01', subscription_date: '2026-01-01' }, 30, now)
    assert.equal(expired.until.getTime(), now + 30 * DAY)
    const running = nextSubscription({ subscription_status: 'active', subscription_until: new Date(now + 10 * DAY) }, 30, now)
    assert.equal(running.until.getTime(), now + 40 * DAY)
    const trial = nextSubscription({ subscription_status: 'trial', subscription_until: null, subscription_date: new Date(now - DAY) }, 30, now)
    assert.ok(trial.until.getTime() > now + 30 * DAY, 'ימי הניסיון שנותרו לא אובדים')
    assert.deepEqual(nextSubscription({ subscription_status: 'active', subscription_until: null }, 30, now), { status: 'active', until: null })
  })

  test('אישור תשלום: סכום שגוי, ספק שגוי ועסקה חוזרת לא מאריכים מנוי', async () => {
    const { c, id } = await newStudent('pay-confirm@example.com', 'משלם')
    await expire(id)
    const pending = await createPendingPayment(pool, { userId: id, amountAgorot: 9900, durationDays: 30, method: 'online', provider: 'test-provider' })
    assert.equal(pending.status, 'pending')
    const base = { paymentId: pending.id, amountAgorot: 9900, provider: 'test-provider', transactionId: 'T-1' }

    assert.equal((await confirmPayment(pool, { ...base, amountAgorot: 100 })).reason, 'amount_mismatch')
    assert.equal((await confirmPayment(pool, { ...base, amountAgorot: '9900' })).reason, 'amount_mismatch')
    assert.equal((await confirmPayment(pool, { ...base, provider: 'manual' })).reason, 'provider_mismatch')
    assert.equal((await confirmPayment(pool, { ...base, transactionId: '' })).reason, 'invalid')
    assert.equal((await confirmPayment(pool, { ...base, paymentId: '00000000-0000-0000-0000-000000000000' })).reason, 'not_found')
    assert.equal((await c.call('GET', '/api/questions')).status, 403)

    // אותה הודעה מגיעה פעמיים במקביל: הארכה אחת בלבד
    const [first, second] = await Promise.all([confirmPayment(pool, base), confirmPayment(pool, base)])
    assert.deepEqual([first.ok, second.ok], [true, true])
    assert.equal([first, second].filter(item => item.duplicate).length, 1)
    const until = new Date((await userRow(id)).subscription_until).getTime()
    assert.ok(Math.abs(until - (Date.now() + 30 * DAY)) < 60000)
    assert.equal((await c.call('GET', '/api/questions')).status, 200)

    assert.equal((await confirmPayment(pool, { ...base, transactionId: 'T-2' })).reason, 'not_pending')
    // אותו מזהה עסקה לא יכול לשלם רשומה אחרת
    const other = await createPendingPayment(pool, { userId: id, amountAgorot: 9900, durationDays: 30, method: 'online', provider: 'test-provider' })
    assert.equal((await confirmPayment(pool, { ...base, paymentId: other.id })).reason, 'transaction_used')
    assert.equal(new Date((await userRow(id)).subscription_until).getTime(), until)
  })

  test('תשלום לא משחרר חשבון חסום', async () => {
    const { id } = await newStudent('pay-blocked@example.com', 'חסוםתשלום')
    await pool.query('UPDATE users SET disabled = true WHERE id = $1', [id])
    const pending = await createPendingPayment(pool, { userId: id, amountAgorot: 500, durationDays: 10, method: 'online', provider: 'test-provider' })
    assert.equal((await confirmPayment(pool, { paymentId: pending.id, amountAgorot: 500, provider: 'test-provider', transactionId: 'B-1' })).ok, true)
    assert.equal((await userRow(id)).disabled, true)
  })

  test('מסלולים: ולידציה, השבתה, ומחיר שהמשתמש רואה', async () => {
    for (const bad of [{ name: '', priceAgorot: 100, durationDays: 30 }, { name: 'א', priceAgorot: -1, durationDays: 30 }, { name: 'א', priceAgorot: 10.5, durationDays: 30 }, { name: 'א', priceAgorot: 100, durationDays: 0 }]) {
      assert.equal((await admin.call('POST', '/api/admin/plans', bad)).status, 400, JSON.stringify(bad))
    }
    const plan = (await admin.call('POST', '/api/admin/plans', { name: 'שנתי', priceAgorot: 24000, durationDays: 365 })).body.plan
    const { c } = await newStudent('pay-plans@example.com', 'מסלולים')
    const seen = (await c.call('GET', '/api/billing')).body
    assert.equal(seen.onlineEnabled, false)
    assert.ok(seen.plans.some(item => item.id === plan.id && item.priceAgorot === 24000))
    await admin.call('PATCH', `/api/admin/plans/${plan.id}`, { active: false })
    assert.ok(!(await c.call('GET', '/api/billing')).body.plans.some(item => item.id === plan.id))
    assert.equal((await admin.call('PATCH', '/api/admin/plans/xyz', { active: true })).status, 400)
  })

  test('מסלול ללא תשלום: המשתמש פותח בעצמו, פעם אחת, והמנוי מתארך', async () => {
    const plan = (await admin.call('POST', '/api/admin/plans', { name: 'בדיקות', priceAgorot: 0, durationDays: 14 })).body.plan
    assert.equal(plan.priceAgorot, 0)
    const { c, id } = await newStudent('pay-free@example.com', 'חינם')
    await expire(id)
    assert.equal((await c.call('GET', '/api/questions')).status, 403)

    const paid = (await admin.call('POST', '/api/admin/plans', { name: 'בתשלום', priceAgorot: 5000, durationDays: 30 })).body.plan
    assert.equal((await c.call('POST', '/api/billing/free-plan', { planId: paid.id })).status, 404)
    assert.equal((await c.call('POST', '/api/billing/free-plan', { planId: 'x' })).status, 400)
    assert.equal((await client().call('POST', '/api/billing/free-plan', { planId: plan.id })).status, 401)

    assert.equal((await c.call('POST', '/api/billing/free-plan', { planId: plan.id })).status, 200)
    const until = new Date((await userRow(id)).subscription_until).getTime()
    assert.ok(Math.abs(until - (Date.now() + 14 * DAY)) < 60000)
    assert.equal((await c.call('GET', '/api/questions')).status, 200)
    // פעם אחת לכל מסלול
    assert.equal((await c.call('POST', '/api/billing/free-plan', { planId: plan.id })).status, 409)
    // מסלול שהושבת לא נפתח
    await admin.call('PATCH', `/api/admin/plans/${plan.id}`, { active: false })
    const { c: other } = await newStudent('pay-free2@example.com', 'חינם2')
    assert.equal((await other.call('POST', '/api/billing/free-plan', { planId: plan.id })).status, 404)
  })

  test('רישום ידני: מאריך פעם אחת, מופיע לתלמיד, ניתן לביטול ונרשם ביומן', async () => {
    const { c, id } = await newStudent('pay-manual@example.com', 'ידני')
    await expire(id)
    const plan = (await admin.call('POST', '/api/admin/plans', { name: 'חודשי', priceAgorot: 3000, durationDays: 30 })).body.plan
    const body = { requestId: crypto.randomUUID(), planId: plan.id, method: 'bank_transfer', note: 'אסמכתא 123', durationDays: 3000 }

    for (const bad of [{ ...body, requestId: 'x' }, { ...body, method: 'online' }, { ...body, planId: 'x' }, { ...body, amountAgorot: -5 }]) {
      assert.equal((await admin.call('POST', `/api/admin/users/${id}/payments`, bad)).status, 400, JSON.stringify(bad))
    }
    const [one, two] = await Promise.all([
      admin.call('POST', `/api/admin/users/${id}/payments`, body),
      admin.call('POST', `/api/admin/users/${id}/payments`, body),
    ])
    assert.deepEqual([one.status, two.status], [200, 200])
    assert.equal([one, two].filter(res => res.body.duplicate).length, 1)
    const until = new Date((await userRow(id)).subscription_until).getTime()
    // התקופה נלקחת מהמסלול ולא מגוף הבקשה
    assert.ok(Math.abs(until - (Date.now() + 30 * DAY)) < 60000)

    const mine = (await c.call('GET', '/api/billing')).body.payments
    assert.equal(mine.length, 1)
    assert.equal(mine[0].amountAgorot, 3000)
    assert.ok(!JSON.stringify(mine).includes('אסמכתא'), 'הערת מנהל לא מוצגת לתלמיד')
    const { c: stranger } = await newStudent('pay-stranger@example.com', 'זר')
    assert.equal((await stranger.call('GET', '/api/billing')).body.payments.length, 0)

    const other = await newStudent('pay-other@example.com', 'אחרת')
    assert.equal((await admin.call('POST', `/api/admin/users/${other.id}/payments`, body)).status, 409)

    const paymentId = mine[0].id
    assert.equal((await admin.call('POST', `/api/admin/payments/${paymentId}/cancel`)).status, 200)
    assert.equal((await admin.call('POST', `/api/admin/payments/${paymentId}/cancel`)).status, 404)
    assert.equal(new Date((await userRow(id)).subscription_until).getTime(), until, 'ביטול רישום לא משנה מנוי אוטומטית')
    const log = JSON.stringify((await admin.call('GET', `/api/admin/audit?entity=user&id=${id}`)).body)
    assert.ok(log.includes('record_payment') && log.includes('cancel_payment'))
  })

  test('דוח כספים: מנהל בלבד, סינון וחיפוש, בלי מזהה פנימי לרישום ידני, וייצוא ל-Excel ביומן', async () => {
    const { c, id } = await newStudent('fin-report@example.com', 'דוח')
    await admin.call('POST', `/api/admin/users/${id}/payments`, { requestId: crypto.randomUUID(), method: 'cash', amountAgorot: 4500, durationDays: 30 })
    await pool.query(
      `INSERT INTO payments (user_id, payer_name, plan_name, amount_agorot, duration_days, status, method, provider, provider_transaction_id, installments, paid_at)
       VALUES ($1, 'דוח כהן', 'שנתי', 24000, 365, 'paid', 'online', 'nedarim', 'N-FIN-1', 3, now())`, [id],
    )
    await pool.query(
      `INSERT INTO payments (user_id, payer_name, plan_name, amount_agorot, duration_days, status, method, provider)
       VALUES ($1, 'דוח כהן', 'נטוש', 9900, 30, 'pending', 'online', 'nedarim')`, [id],
    )

    // תלמיד ואורח לא רואים את הדוח
    assert.equal((await c.call('GET', '/api/admin/finance')).status, 403)
    assert.equal((await c.call('GET', '/api/admin/finance/export')).status, 403)
    assert.equal((await client().call('GET', '/api/admin/finance')).status, 401)

    const mine = (await admin.call('GET', '/api/admin/finance?q=fin-report@example.com')).body
    assert.equal(mine.filtered.count, 2, 'ברירת המחדל: רק ששולמו, בלי הזמנה שלא הושלמה')
    assert.equal(mine.filtered.totalAgorot, 28500)
    assert.equal(mine.filtered.onlineAgorot, 24000)
    assert.equal(mine.filtered.manualAgorot, 4500)
    assert.equal(mine.filtered.averageAgorot, 14250)
    const online = mine.payments.find(item => item.method === 'online')
    assert.equal(online.transactionId, 'N-FIN-1')
    assert.equal(online.installments, 3)
    assert.equal(online.name, 'דוח כהן')
    assert.equal(mine.payments.find(item => item.method === 'cash').transactionId, '', 'רישום ידני לא מציג מזהה פנימי')
    assert.ok(mine.totals.allCount >= 2 && mine.totals.monthAgorot >= 28500 && mine.totals.yearAgorot >= mine.totals.monthAgorot)

    const body = async query => (await admin.call('GET', `/api/admin/finance?q=fin-report@example.com&${query}`)).body
    assert.deepEqual((await body('method=online')).payments.map(item => item.method), ['online'])
    assert.deepEqual((await body('method=manual')).payments.map(item => item.method), ['cash'])
    assert.equal((await body('status=pending')).filtered.count, 1)
    assert.equal((await body('status=cancelled')).filtered.count, 0)
    assert.equal((await body('from=2999-01-01')).filtered.count, 0)
    assert.equal((await body('from=2000-01-01&to=2999-12-31')).filtered.count, 2)
    assert.equal((await body('status=nonsense&method=nonsense')).filtered.count, 2, 'ערך לא מוכר חוזר לברירת המחדל')
    assert.equal((await admin.call('GET', '/api/admin/finance?q=%25')).body.filtered.count, 0, 'תווי חיפוש מיוחדים נחשבים טקסט רגיל')
    for (const bad of ['from=2026-13-40', 'to=abc', 'from=2026-12-31&to=2026-01-01']) {
      assert.equal((await admin.call('GET', `/api/admin/finance?${bad}`)).status, 400, bad)
    }

    const response = await app.inject({
      method: 'GET', url: '/api/admin/finance/export?q=fin-report@example.com',
      headers: { ...ORIGIN, cookie: `${config.cookieName}=${await adminToken()}` },
    })
    assert.equal(response.statusCode, 200)
    assert.match(response.headers['content-type'], /spreadsheetml\.sheet/)
    assert.match(decodeURIComponent(response.headers['content-disposition']), /תשלומים_\d{4}-\d{2}-\d{2}\.xlsx/)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(response.rawPayload)
    assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), ['תשלומים', 'סיכום'])
    assert.equal(workbook.getWorksheet('תשלומים').rowCount, 3)
    assert.equal(workbook.getWorksheet('סיכום').getRow(2).getCell(3).value, 285)
    const log = (await pool.query(`SELECT after FROM audit_log WHERE action = 'export' AND entity = 'payments'`)).rows
    assert.ok(log.length >= 1 && log[0].after.rows === 2, 'הייצוא נרשם ביומן')
  })

  test('מחיקת חשבון שומרת את רשומת התשלום בלי קישור לחשבון', async () => {
    const { c, id } = await newStudent('pay-delete@example.com', 'נמחק')
    const requestId = crypto.randomUUID()
    await admin.call('POST', `/api/admin/users/${id}/payments`, { requestId, method: 'cash', amountAgorot: 1200, durationDays: 30 })
    assert.equal((await c.call('GET', '/api/auth/me/export')).body.payments.length, 1)
    assert.equal((await c.call('DELETE', '/api/auth/me', { password: 'secret123' })).status, 200)
    const { rows } = await pool.query('SELECT user_id, payer_name, amount_agorot FROM payments WHERE provider_transaction_id = $1', [requestId])
    assert.equal(rows[0].user_id, null)
    assert.equal(rows[0].payer_name, 'נמחק כהן')
    assert.equal(rows[0].amount_agorot, 1200)
  })
})

describe('נושאים שנוצרו בניהול', () => {
  let admin
  let stu
  before(async () => {
    admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'tracks@example.com', firstName: 'נושאים' }))
  })
  const topic = { grade: 'grade-8', subject: 'נושא בדיקה', levels: ['ב', 'א', 'א', '  '], activities: ['practice', 'exam', 'x'], questionTypes: '' }
  const find = body => (body.tracks['grade-8'] || []).find(item => item.subject === topic.subject)

  test('נושא נשמר בשרת, בסדר תתי-הנושאים שנקבע, ומנהל אחר רואה אותו', async () => {
    assert.equal((await admin.call('PUT', '/api/admin/tracks', topic)).status, 200)
    const saved = find((await admin.call('GET', '/api/tracks')).body)
    assert.deepEqual(saved.levels, ['ב', 'א'])
    assert.deepEqual(saved.activities, ['practice', 'exam'])
    assert.equal(saved.questionTypes, 'מותאם אישית')
  })

  test('תלמיד לא רואה נושא ריק, ורואה אותו אחרי שיש בו שאלה', async () => {
    assert.equal(find((await stu.call('GET', '/api/tracks')).body), undefined)
    await admin.call('POST', '/api/admin/questions', { id: 'track-q-1', text: 'ש', type: 'open', grade: 'grade-8', subject: topic.subject, level: 'ב', correct_answer: ['ת'] })
    assert.ok(find((await stu.call('GET', '/api/tracks')).body))
  })

  test('createOnly לא דורס, עדכון רגיל כן, ומחיקה מסירה', async () => {
    const skipped = await admin.call('PUT', '/api/admin/tracks', { ...topic, levels: ['ישן'], createOnly: true })
    assert.equal(skipped.body.skipped, true)
    assert.deepEqual(find((await admin.call('GET', '/api/tracks')).body).levels, ['ב', 'א'])
    await admin.call('PUT', '/api/admin/tracks', { ...topic, levels: ['ג'] })
    assert.deepEqual(find((await admin.call('GET', '/api/tracks')).body).levels, ['ג'])
    assert.equal((await admin.call('POST', '/api/admin/tracks/delete', { grade: topic.grade, subject: topic.subject })).body.deleted, 1)
    assert.equal(find((await admin.call('GET', '/api/tracks')).body), undefined)
  })

  test('תלמיד ואורח לא משנים נושאים, וקלט חסר נדחה', async () => {
    assert.equal((await stu.call('PUT', '/api/admin/tracks', topic)).status, 403)
    assert.equal((await stu.call('POST', '/api/admin/tracks/delete', { grade: 'grade-8', subject: 'שבת' })).status, 403)
    assert.equal((await client().call('GET', '/api/tracks')).status, 401)
    assert.equal((await admin.call('PUT', '/api/admin/tracks', { grade: 'grade-8', subject: '  ' })).status, 400)
    assert.equal((await admin.call('PUT', '/api/admin/tracks', { ...topic, levels: Array.from({ length: 201 }, (_, i) => String(i)) })).status, 400)
  })
})

describe('שאלה בכמה מקומות', () => {
  let admin
  let stu
  before(async () => {
    admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    stu = client()
    await stu.call('POST', '/api/auth/register', student({ email: 'places@example.com', firstName: 'מקומות' }))
  })
  const places = [
    { grade: 'grade-8', subject: 'מקום ראשון', level: 'א', activityType: 'practice', position: 3 },
    { grade: 'grade-12', subject: 'מקום שני', level: null, activityType: 'exam', position: 1 },
  ]
  const base = { id: 'multi-1', text: 'משותפת', type: 'open', correct_answer: ['ת'], grade: 'שגוי', subject: 'שגוי', placements: places }
  const read = async who => (await who.call('GET', '/api/questions')).body.questions.find(q => q.id === 'multi-1')

  test('המקומות נשמרים, והמקום הראשון משוכפל לשדות הרגילים ולעמודות', async () => {
    assert.equal((await admin.call('POST', '/api/admin/questions', base)).status, 200)
    const saved = await read(stu)
    assert.deepEqual(saved.placements, places)
    assert.deepEqual([saved.grade, saved.subject, saved.level, saved.position], ['grade-8', 'מקום ראשון', 'א', 3])
    const { rows } = await pool.query("SELECT grade, subject, level, activity_type, position FROM questions WHERE id = 'multi-1'")
    assert.deepEqual(Object.values(rows[0]), ['grade-8', 'מקום ראשון', 'א', 'practice', 3])
  })

  test('תלמיד רואה נושא שהשאלה משויכת אליו כמקום נוסף; נושא מוסתר נשלח לכולם', async () => {
    await admin.call('PUT', '/api/admin/tracks', { grade: 'grade-12', subject: 'מקום שני', levels: [], activities: ['exam'] })
    await admin.call('PUT', '/api/admin/tracks', { grade: 'grade-8', subject: 'תנ"ך', levels: [], hidden: true, levelsKind: 'subtopic' })
    const { tracks } = (await stu.call('GET', '/api/tracks')).body
    assert.ok(tracks['grade-12'].find(item => item.subject === 'מקום שני'))
    const hidden = tracks['grade-8'].find(item => item.subject === 'תנ"ך')
    assert.equal(hidden.hidden, true)
    assert.equal(hidden.levelsKind, 'subtopic')
  })

  test('מקום יחיד נשמר בלי placements, ורשימה לא תקינה נדחית', async () => {
    await admin.call('PUT', '/api/admin/questions/multi-1', { ...base, placements: [places[1]] })
    const saved = await read(admin)
    assert.equal(saved.placements, undefined)
    assert.equal(saved.subject, 'מקום שני')
    for (const bad of [[], 'x', [{ grade: 'grade-8' }], [{ ...places[0], activityType: 'other' }], Array.from({ length: 101 }, (_, i) => ({ ...places[0], level: String(i) }))]) {
      assert.equal((await admin.call('PUT', '/api/admin/questions/multi-1', { ...base, placements: bad })).status, 400)
    }
  })

  test('מקום כפול מאוחד, ושחזור אחרי מחיקה מחזיר את כל המקומות', async () => {
    await admin.call('PUT', '/api/admin/questions/multi-1', { ...base, placements: [...places, { ...places[0], activityType: 'exam' }] })
    assert.equal((await read(admin)).placements.length, 2)
    await admin.call('POST', '/api/admin/questions/delete', { ids: ['multi-1'] })
    await admin.call('POST', '/api/admin/questions/multi-1/restore')
    assert.deepEqual((await read(admin)).placements, places)
  })
})

describe('הגדרות האתר ותיקוני תוכן', () => {
  const adminClient = async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    return admin
  }

  test('קריאה ציבורית: ברירת מחדל, ושינוי רק על ידי מנהל', async () => {
    const guest = client()
    const initial = await guest.call('GET', '/api/site')
    assert.equal(initial.status, 200)
    assert.deepEqual(initial.body.settings.hiddenGrades, ['grade-12', 'thinking-challenge'])
    const body = { hiddenGrades: [], demoQuestionIds: [] }
    assert.equal((await guest.call('PUT', '/api/admin/site', body)).status, 401)

    const admin = await adminClient()
    for (const id of ['demo-b', 'demo-a', 'demo-private']) {
      const created = await admin.call('POST', '/api/admin/questions', {
        id, grade: 'grade-8', subject: 'הדגמה', type: 'open', text: `שאלה ${id}`, correct_answer: ['כן'],
      })
      assert.equal(created.status, 200)
    }
    const saved = await admin.call('PUT', '/api/admin/site', { hiddenGrades: ['grade-12', 'לא-קיים'], demoQuestionIds: ['demo-a', 'demo-b', 'missing'] })
    assert.equal(saved.status, 200)

    const after = await guest.call('GET', '/api/site')
    assert.deepEqual(after.body.settings.hiddenGrades, ['grade-12'])
    // רק מה שנבחר, לפי הסדר שנקבע
    assert.deepEqual(after.body.demoQuestions.map(question => question.id), ['demo-a', 'demo-b'])
    // לעמוד הפתיחה נשלחים רק שני מספרים על התוכן המוצג
    assert.deepEqual(Object.keys(after.body.stats).sort(), ['questions', 'topics'])
    assert.ok(after.body.stats.questions >= 3 && after.body.stats.topics >= 1)

    await admin.call('POST', '/api/admin/questions/delete', { ids: ['demo-a'] })
    assert.deepEqual((await guest.call('GET', '/api/site')).body.demoQuestions.map(question => question.id), ['demo-b'])
    assert.equal((await admin.call('PUT', '/api/admin/site', { hiddenGrades: 'x' })).status, 400)
  })

  test('תיקוני תוכן: מתקנים ומסירים רק שאלות מקוריות, פעם אחת, עם רישום ביומן', async () => {
    const admin = await adminClient()
    const make = (id, text) => admin.call('POST', '/api/admin/questions', {
      id, grade: 'grade-8', subject: 'תיקונים', type: 'open', text, options: [], correct_answer: ['ישן'],
    })
    await make('fix-original', 'נוסח מקורי')
    await make('fix-edited', 'נוסח שנערך בניהול')
    await make('fix-remove', 'להסרה')
    const from = text => ({ text, type: 'open', options: [], correct_answer: ['ישן'] })
    const fixes = {
      updates: ['fix-original', 'fix-edited'].map(id => ({ id, from: from('נוסח מקורי'), to: { correct_answer: ['ישן', 'חדש'] } })),
      removals: [{ id: 'fix-remove', from: from('להסרה') }],
    }

    const summary = await applyContentPatch(pool, () => {}, fixes, 'test-1')
    assert.deepEqual({ updated: summary.updated, removed: summary.removed }, { updated: 1, removed: 1 })
    const { rows } = await pool.query('SELECT id, data, deleted FROM questions WHERE id LIKE \'fix-%\' ORDER BY id')
    const row = Object.fromEntries(rows.map(item => [item.id, item]))
    assert.deepEqual(row['fix-original'].data.correct_answer, ['ישן', 'חדש'])
    assert.equal(row['fix-original'].data.id, undefined)
    assert.deepEqual(row['fix-edited'].data.correct_answer, ['ישן'])
    assert.equal(row['fix-remove'].deleted, true)
    const log = await pool.query('SELECT count(*)::int AS n FROM audit_log WHERE actor_id IS NULL AND entity_id LIKE \'fix-%\'')
    assert.equal(log.rows[0].n, 2)

    // שאלה ששוחזרה לא נמחקת שוב בעלייה הבאה
    await admin.call('POST', '/api/admin/questions/fix-remove/restore', {})
    assert.equal(await applyContentPatch(pool, () => {}, fixes, 'test-1'), null)
    assert.equal((await pool.query('SELECT deleted FROM questions WHERE id = \'fix-remove\'')).rows[0].deleted, false)
  })

  test('כל סבבי התיקונים האמיתיים רצים לפי הסדר, פעם אחת', async () => {
    const [first, second, third, fourth, fifth] = await applyAllContentPatches(pool)
    assert.ok(first.expected > 300)
    assert.equal(second.expected, 13)
    assert.equal(third.expected, 18)
    assert.equal(fourth.expected, 4)
    assert.equal(fifth.expected, 102)
    assert.deepEqual(await applyAllContentPatches(pool), [null, null, null, null, null])
  })
})

describe('הגדרות מנוי: ימי ניסיון ואורך מנוי', () => {
  const URL_PATH = '/api/admin/subscription-settings'
  const adminClient = async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    return admin
  }
  const register = async email => {
    const user = client()
    const response = await user.call('POST', '/api/auth/register', student({ email, firstName: 'ניסיון', lastName: email.split('@')[0] }))
    assert.equal(response.status, 200)
    return { user, body: response.body.user }
  }
  after(() => pool.query("DELETE FROM site_settings WHERE key = 'subscription'"))

  test('ברירת מחדל לפי השרת, ורק מנהל קורא ומשנה', async () => {
    const guest = client()
    assert.equal((await guest.call('GET', URL_PATH)).status, 401)
    const { user } = await register('sub-guard@example.com')
    assert.equal((await user.call('PUT', URL_PATH, { trialDays: 999, subscriptionDays: 30 })).status, 403)

    const admin = await adminClient()
    const initial = await admin.call('GET', URL_PATH)
    assert.deepEqual(initial.body.settings, { trialDays: config.trialDays, subscriptionDays: 30 })
    for (const body of [{ trialDays: -1, subscriptionDays: 30 }, { trialDays: 1.5, subscriptionDays: 30 }, { trialDays: 7, subscriptionDays: 0 }, { trialDays: '7', subscriptionDays: 30 }, { trialDays: 7 }]) {
      assert.equal((await admin.call('PUT', URL_PATH, body)).status, 400, JSON.stringify(body))
    }
    // ההגדרה לא נחשפת בקריאה הציבורית
    assert.equal(JSON.stringify((await guest.call('GET', '/api/site')).body).includes('trialDays'), false)
  })

  test('שינוי ברירת המחדל חל על נרשמים חדשים בלבד', async () => {
    const admin = await adminClient()
    await admin.call('PUT', URL_PATH, { trialDays: 14, subscriptionDays: 90 })
    const first = await register('sub-14@example.com')
    assert.equal(first.body.subscription.daysLeft, 14)

    // נרשם ישן, שנשמר בלי תאריך סיום
    const legacy = await register('sub-legacy@example.com')
    await pool.query('UPDATE users SET subscription_until = NULL WHERE id = $1', [legacy.body.id])

    const saved = await admin.call('PUT', URL_PATH, { trialDays: 3, subscriptionDays: 90 })
    assert.deepEqual(saved.body.settings, { trialDays: 3, subscriptionDays: 90 })
    assert.equal((await first.user.call('GET', '/api/auth/me')).body.user.subscription.daysLeft, 14)
    assert.equal((await legacy.user.call('GET', '/api/auth/me')).body.user.subscription.daysLeft, config.trialDays)
    assert.equal((await register('sub-3@example.com')).body.subscription.daysLeft, 3)
  })

  test('בלי ימי ניסיון: אין גישה עד שהמנהל פותח, ורישום תשלום פותח', async () => {
    const admin = await adminClient()
    await admin.call('PUT', URL_PATH, { trialDays: 0, subscriptionDays: 30 })
    const { user, body } = await register('sub-zero@example.com')
    assert.equal(body.subscription.valid, false)
    assert.equal(body.subscription.awaitingAccess, true)
    assert.equal((await user.call('GET', '/api/questions')).status, 403)

    await admin.call('POST', `/api/admin/users/${body.id}/payments`, {
      requestId: '7b0c9c0e-5a3b-4d0e-9a44-2f7a3c1d9e10', method: 'cash', amountAgorot: 5000, durationDays: 45,
    })
    const after = (await user.call('GET', '/api/auth/me')).body.user.subscription
    assert.deepEqual([after.valid, after.daysLeft, after.awaitingAccess], [true, 45, undefined])
    assert.equal((await user.call('GET', '/api/questions')).status, 200)

    // מנוי שהסתיים אינו "ממתין לפתיחה"
    await admin.call('PATCH', `/api/admin/users/${body.id}`, { subscriptionStatus: 'expired' })
    assert.equal((await user.call('GET', '/api/auth/me')).body.user.subscription.awaitingAccess, undefined)
  })
})

describe('תשלום מקוון דרך נדרים פלוס', () => {
  const NEDARIM_IP = '18.196.146.117'
  const NEDARIM = {
    mosad: '7000000', apiValid: 'test-valid', testEmails: [], errorEmail: '', callbackIps: [NEDARIM_IP], publicUrl: 'https://site.example',
  }
  let payApp
  const sent = []
  let nextOrder = 900
  let nedarimDown = false
  let planId

  const fakeFetch = async (url, options) => {
    sent.push({ url, body: new URLSearchParams(options.body) })
    const data = nedarimDown ? { Status: 'Error', Message: 'תקלה' } : { Status: 'OK', ID: String(++nextOrder), Key: 'abcd1234' }
    return { ok: true, status: 200, text: async () => JSON.stringify(data) }
  }

  // לקוח מול השרת שבו התשלום המקוון דולק
  const payClient = () => {
    let cookie = ''
    return {
      async call(method, url, payload) {
        const response = await payApp.inject({ method, url, payload, headers: { ...ORIGIN, ...(cookie ? { cookie } : {}) } })
        const set = response.headers['set-cookie']
        if (set) cookie = String(Array.isArray(set) ? set[0] : set).split(';')[0]
        return { status: response.statusCode, body: response.json() }
      },
    }
  }

  const buyer = async email => {
    const user = payClient()
    const response = await user.call('POST', '/api/auth/register', student({ email, firstName: 'קונה', lastName: email.split('@')[0], phone: '050-1234567' }))
    assert.equal(response.status, 200)
    return user
  }

  const subscriptionOf = async email => (await pool.query('SELECT subscription_status, subscription_until FROM users WHERE email = $1', [email])).rows[0]

  const order = async (user, installments = 1) => {
    const response = await user.call('POST', '/api/billing/orders', { planId, installments, amountAgorot: 1 })
    assert.equal(response.status, 200, JSON.stringify(response.body))
    const request = sent.at(-1).body
    return { ...response.body, request, path: new URL(request.get('CallBack')).pathname }
  }

  // העדכון מגיע מהשרת של נדרים: בלי Origin ובלי עוגייה
  const callback = async (path, body, ip = NEDARIM_IP) => {
    const response = await payApp.inject({ method: 'POST', url: path, payload: body, headers: { 'cf-connecting-ip': ip, host: 'site.example' } })
    return response.statusCode
  }

  const success = (created, extra = {}) => ({
    Status: 'OK', ID: `h-${created.transactionId}`, TransactionId: created.transactionId, Confirmation: '0012345',
    Amount: '120', Currency: '1', Zeout: '123456789', LastNum: '4321', ...extra,
  })

  const paymentRow = async id => (await pool.query('SELECT * FROM payments WHERE id = $1', [id])).rows[0]
  const reasons = async id => (await pool.query('SELECT reason FROM payment_events WHERE payment_id = $1 ORDER BY created_at, reason', [id])).rows.map(row => row.reason)

  before(async () => {
    payApp = await buildApp({ pool, rateLimitMax: 5000, authRateLimitMax: 5000, nedarim: NEDARIM, nedarimFetch: fakeFetch })
    planId = (await pool.query(
      "INSERT INTO plans (name, price_agorot, duration_days, max_installments) VALUES ('חודשיים', 12000, 60, 3) RETURNING id",
    )).rows[0].id
  })
  after(async () => {
    await payApp.close()
    await pool.query('UPDATE plans SET active = false WHERE id = $1', [planId])
  })

  test('כבוי כשאין הגדרות: אין תשלום מקוון ואי אפשר לפתוח הזמנה', async () => {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email: 'off@example.com', firstName: 'כבוי' }))
    assert.equal((await c.call('GET', '/api/billing')).body.onlineEnabled, false)
    assert.equal((await c.call('POST', '/api/billing/orders', { planId })).status, 403)
  })

  test('קוד מחיר: ההזמנה והחיוב בסכום המוזל, והקוד נספר רק אחרי אישור', async () => {
    const code = 'PAY90'
    const coupon = (await pool.query("INSERT INTO coupons (code, kind, plan_id, price_agorot, max_uses) VALUES ($1, 'price', $2, 9000, 1) RETURNING id", [code, planId])).rows[0]
    const used = async () => (await pool.query('SELECT count(*)::int AS n FROM coupon_redemptions WHERE coupon_id = $1', [coupon.id])).rows[0].n
    const user = await buyer('coupon-pay@example.com')
    assert.equal((await user.call('POST', '/api/billing/orders', { planId, couponCode: 'NOPE' })).status, 400)

    const response = await user.call('POST', '/api/billing/orders', { planId, couponCode: 'pay90', amountAgorot: 1 })
    assert.equal(response.status, 200)
    assert.equal(sent.at(-1).body.get('Amount'), '90')
    assert.equal(await used(), 0)
    const path = new URL(sent.at(-1).body.get('CallBack')).pathname
    await callback(path, success(response.body, { Amount: '90' }))
    assert.equal((await paymentRow(response.body.paymentId)).status, 'paid')
    assert.equal(await used(), 1)
    // המכסה נוצלה: מי שבאה אחריה לא מקבלת את ההנחה
    const next = await buyer('coupon-pay2@example.com')
    assert.equal((await next.call('POST', '/api/billing/orders', { planId, couponCode: code })).status, 400)
  })

  test('מתי התשלום דולק', () => {
    const user = { role: 'student', email: 'Tester@Example.com' }
    assert.equal(nedarimEnabledFor(NEDARIM, user), true)
    assert.equal(nedarimEnabledFor({ ...NEDARIM, apiValid: '' }, user), false)
    assert.equal(nedarimEnabledFor({ ...NEDARIM, publicUrl: 'http://localhost:5180' }, user), false)
    assert.equal(nedarimEnabledFor(NEDARIM, { role: 'admin', email: 'a@example.com' }), false)
    // רשימת בודקים: רק הם
    assert.equal(nedarimEnabledFor({ ...NEDARIM, testEmails: ['tester@example.com'] }, user), true)
    assert.equal(nedarimEnabledFor({ ...NEDARIM, testEmails: ['other@example.com'] }, user), false)
    // מוסד הבדיקות (כרטיסי טסט) לעולם לא פתוח לכולם
    assert.equal(nedarimEnabledFor({ ...NEDARIM, mosad: '0' }, user), false)
    assert.equal(nedarimEnabledFor({ ...NEDARIM, mosad: '0', testEmails: ['tester@example.com'] }, user), true)
    assert.deepEqual(readNedarimConfig({}, 'https://x.example').callbackIps, ['18.196.146.117', '18.194.219.73'])
  })

  test('פתיחת תשלום: הסכום והתקופה מהמסלול, ולא מהדפדפן', async () => {
    const user = await buyer('buy1@example.com')
    const billing = await user.call('GET', '/api/billing')
    assert.equal(billing.body.onlineEnabled, true)
    assert.equal(billing.body.plans.find(plan => plan.id === planId).maxInstallments, 3)

    const created = await order(user, 3)
    assert.equal(created.request.get('Amount'), '120')
    assert.equal(created.request.get('Tashlumim'), '3')
    assert.equal(created.request.get('PaymentType'), 'Ragil')
    assert.equal(created.request.get('Phone'), '0501234567')
    assert.equal(created.request.get('Param2'), created.paymentId)
    assert.equal(created.key, 'abcd1234')
    const row = await paymentRow(created.paymentId)
    assert.equal(row.amount_agorot, 12000)
    assert.equal(row.duration_days, 60)
    assert.equal(row.installments, 3)
    assert.equal(row.status, 'pending')
    assert.equal(row.provider_order_id, created.transactionId)
    // המפתח שבכתובת לא נשמר כמו שהוא
    assert.ok(!JSON.stringify(row).includes(created.path.split('/').at(-1)))

    assert.equal((await user.call('POST', '/api/billing/orders', { planId, installments: 4 })).status, 400)
    assert.equal((await user.call('POST', '/api/billing/orders', { planId, installments: 0 })).status, 400)
    assert.equal((await user.call('POST', '/api/billing/orders', { planId: 'x' })).status, 400)
  })

  test('עדכון תקין פותח מנוי פעם אחת בלבד', async () => {
    const user = await buyer('buy2@example.com')
    const created = await order(user)

    // בלי המפתח הנכון אין כלום
    assert.equal(await callback(created.path.replace(/[^/]+$/, 'wrong-token'), success(created)), 404)
    assert.equal((await paymentRow(created.paymentId)).status, 'pending')

    assert.equal(await callback(created.path, success(created)), 200)
    const paid = await paymentRow(created.paymentId)
    assert.equal(paid.status, 'paid')
    assert.equal(paid.provider_transaction_id, `h-${created.transactionId}`)
    const first = await subscriptionOf('buy2@example.com')
    assert.equal(first.subscription_status, 'active')
    assert.ok(new Date(first.subscription_until).getTime() >= Date.now() + 59 * 86400000)

    assert.equal(await callback(created.path, success(created)), 200)
    assert.equal(new Date((await subscriptionOf('buy2@example.com')).subscription_until).getTime(), new Date(first.subscription_until).getTime())
    assert.equal((await user.call('GET', `/api/billing/orders/${created.paymentId}`)).body.status, 'paid')

    // תלמיד אחר לא רואה את התשלום
    const other = await buyer('buy3@example.com')
    assert.equal((await other.call('GET', `/api/billing/orders/${created.paymentId}`)).status, 404)
  })

  // כך נראה העדכון שהתקבל בפועל ממוסד הבדיקות: TransactionId זהה ל-ID, ושונה מהמזהה שהוחזר בפתיחת העסקה
  test('עדכון שבו TransactionId הוא מזהה העסקה בהיסטוריה מאושר, ומזהה כזה לא משמש פעמיים', async () => {
    const user = await buyer('buy8@example.com')
    const created = await order(user)
    const real = { Status: 'OK', ID: '83698493', TransactionId: '83698493', Amount: '120.00', Currency: '1', Confirmation: '0352031' }
    assert.notEqual(created.transactionId, real.TransactionId)
    assert.equal(await callback(created.path, real), 200)
    assert.equal((await paymentRow(created.paymentId)).status, 'paid')
    assert.equal((await subscriptionOf('buy8@example.com')).subscription_status, 'active')

    // אותה עסקה לא פותחת הזמנה נוספת
    const second = await order(user)
    await callback(second.path, real)
    assert.equal((await paymentRow(second.paymentId)).status, 'pending')
    assert.deepEqual(await reasons(second.paymentId), ['transaction_used'])
  })

  test('Param2 תואם מתקבל, ושמות השדות נשמרים לאבחון בלי ערכים רגישים', async () => {
    const user = await buyer('buy9@example.com')
    const ok = await order(user)
    await callback(ok.path, success(ok, { Param2: ok.paymentId }))
    assert.equal((await paymentRow(ok.paymentId)).status, 'paid')

    const held = await order(user)
    await callback(held.path, success(held, { Amount: undefined, Param2: held.paymentId }))
    const { data } = (await pool.query('SELECT data FROM payment_events WHERE payment_id = $1', [held.paymentId])).rows[0]
    assert.equal(data.Param2, held.paymentId)
    assert.ok(data.Fields.includes('Zeout') && data.Fields.includes('Confirmation'))
    assert.ok(!JSON.stringify(data).includes('123456789'))
  })

  test('עדכון שחסר בו משהו או שלא תואם לא פותח מנוי, ונשמר לבדיקה בלי ת"ז', async () => {
    const user = await buyer('buy4@example.com')
    const cases = [
      ['unknown_ip', {}, '203.0.113.9'],
      ['missing_amount', { Amount: undefined }],
      ['amount_mismatch', { Amount: '1' }],
      ['temporary', { Confirmation: '' }],
      ['order_mismatch', { Param2: '00000000-0000-0000-0000-000000000000' }],
      ['missing_id', { ID: undefined }],
      ['currency', { Currency: '2' }],
    ]
    for (const [reason, extra, ip] of cases) {
      const created = await order(user)
      assert.equal(await callback(created.path, success(created, extra), ip), 200, reason)
      assert.equal(await callback(created.path, success(created, extra), ip), 200, reason)
      assert.equal((await paymentRow(created.paymentId)).status, 'pending', reason)
      assert.deepEqual(await reasons(created.paymentId), [reason])
      assert.equal((await user.call('GET', `/api/billing/orders/${created.paymentId}`)).body.review, true)
    }
    const saved = (await pool.query('SELECT data FROM payment_events')).rows.map(row => row.data)
    assert.ok(saved.every(data => !('Zeout' in data) && !('LastNum' in data)))
  })

  test('סירוב נרשם, ושלב ביניים של קאפצ\'ה לא', async () => {
    const user = await buyer('buy5@example.com')
    const created = await order(user)
    await callback(created.path, { Status: 'Error', Message: 'נא לאמת', BackMessage: 'NEED CAPTCHA' })
    assert.deepEqual(await reasons(created.paymentId), [])
    await callback(created.path, { Status: 'Error', Message: 'סירוב<br/>כרטיס', ErrorCode: '005' })
    assert.deepEqual(await reasons(created.paymentId), ['declined'])
    assert.equal((await paymentRow(created.paymentId)).status, 'pending')
  })

  test('מנהל מאשר או סוגר עדכון שממתין, ותלמיד לא יכול', async () => {
    const user = await buyer('buy6@example.com')
    const created = await order(user)
    await callback(created.path, success(created, { Amount: undefined }))
    assert.equal((await user.call('GET', '/api/admin/payment-events')).status, 403)

    const admin = payClient()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    const open = await admin.call('GET', '/api/admin/payment-events')
    const event = open.body.events.find(item => item.paymentId === created.paymentId)
    assert.equal(event.reason, 'missing_amount')
    assert.equal(event.amountAgorot, 12000)
    assert.equal((await admin.call('POST', `/api/admin/payment-events/${event.id}/approve`, {})).status, 200)
    assert.equal((await paymentRow(created.paymentId)).status, 'paid')
    assert.equal((await subscriptionOf('buy6@example.com')).subscription_status, 'active')
    assert.equal((await admin.call('POST', `/api/admin/payment-events/${event.id}/approve`, {})).status, 404)

    const second = await order(user)
    await callback(second.path, success(second, { Confirmation: '' }))
    const next = (await admin.call('GET', '/api/admin/payment-events')).body.events.find(item => item.paymentId === second.paymentId)
    assert.equal((await admin.call('POST', `/api/admin/payment-events/${next.id}/dismiss`, {})).status, 200)
    assert.equal((await paymentRow(second.paymentId)).status, 'pending')

    // שינוי מספר התשלומים במסלול קיים
    const patched = await admin.call('PATCH', `/api/admin/plans/${planId}`, { maxInstallments: 4 })
    assert.equal(patched.body.plan.maxInstallments, 4)
    assert.equal(patched.body.plan.active, true)
    assert.equal((await admin.call('PATCH', `/api/admin/plans/${planId}`, { maxInstallments: 99 })).status, 400)
  })

  test('כשנדרים לא זמינים ההזמנה מבוטלת', async () => {
    const user = await buyer('buy7@example.com')
    nedarimDown = true
    const response = await user.call('POST', '/api/billing/orders', { planId })
    nedarimDown = false
    assert.equal(response.status, 502)
    const { rows } = await pool.query("SELECT p.status FROM payments p JOIN users u ON u.id = p.user_id WHERE u.email = 'buy7@example.com'")
    assert.deepEqual(rows.map(row => row.status), ['cancelled'])
  })

  test('המפתח שבכתובת העדכון לא נרשם בלוגים', () => {
    assert.equal(redactUrl('/api/billing/nedarim/callback/abc/SECRET-token_1'), '/api/billing/nedarim/callback/abc/[מוסתר]')
    assert.equal(redactUrl('/api/billing'), '/api/billing')
  })
})

describe('טקסטים באתר', () => {
  const adminClient = async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    return admin
  }
  const defaultTitle = 'מה נרצה לתרגל היום?'
  const auditRows = id => pool.query(
    "SELECT before, after FROM audit_log WHERE entity = 'texts' AND entity_id = $1 ORDER BY id", [id],
  ).then(result => result.rows)

  test('קריאה ציבורית ריקה, ושינוי רק על ידי מנהל', async () => {
    const guest = client()
    const initial = await guest.call('GET', '/api/texts')
    assert.equal(initial.status, 200)
    assert.deepEqual(initial.body.texts, {})

    assert.equal((await guest.call('PUT', '/api/admin/texts/age.title', { text: 'חדש' })).status, 401)
    assert.equal((await guest.call('DELETE', '/api/admin/texts/age.title')).status, 401)

    const pupil = client()
    assert.equal((await pupil.call('POST', '/api/auth/register', student({ email: 'texts-pupil@example.com' }))).status, 200)
    assert.equal((await pupil.call('PUT', '/api/admin/texts/age.title', { text: 'חדש' })).status, 403)
    assert.equal((await pupil.call('DELETE', '/api/admin/texts/age.title')).status, 403)
    assert.deepEqual((await guest.call('GET', '/api/texts')).body.texts, {})
  })

  test('שמירה נראית לכולם, החזרה לנוסח המקורי מוחקת, וכל שינוי נרשם ביומן', async () => {
    const admin = await adminClient()
    const guest = client()

    const saved = await admin.call('PUT', '/api/admin/texts/age.title', { text: '  מה נתרגל   היום?\n' })
    assert.equal(saved.status, 200)
    assert.deepEqual(saved.body, { success: true, text: 'מה נתרגל היום?', changed: true })
    assert.deepEqual((await guest.call('GET', '/api/texts')).body.texts, { 'age.title': 'מה נתרגל היום?' })

    // טקסט זהה לנוסח המקורי הוא החזרה למקור, לא שינוי
    const same = await admin.call('PUT', '/api/admin/texts/age.title', { text: defaultTitle })
    assert.deepEqual(same.body, { success: true, text: defaultTitle, changed: false })
    assert.deepEqual((await guest.call('GET', '/api/texts')).body.texts, {})

    await admin.call('PUT', '/api/admin/texts/age.title', { text: 'נוסח אחר' })
    const reset = await admin.call('DELETE', '/api/admin/texts/age.title')
    assert.equal(reset.status, 200)
    assert.deepEqual((await guest.call('GET', '/api/texts')).body.texts, {})
    // מחיקה חוזרת של טקסט שלא שונה אינה שגיאה ואינה נרשמת
    assert.equal((await admin.call('DELETE', '/api/admin/texts/age.title')).status, 200)

    const log = await auditRows('age.title')
    assert.deepEqual(log.map(row => [row.before?.text ?? null, row.after?.text ?? null]), [
      [null, 'מה נתרגל היום?'],
      ['מה נתרגל היום?', null],
      [null, 'נוסח אחר'],
      ['נוסח אחר', null],
    ])
  })

  test('קלט לא תקין נדחה, והשמטת משתנה מותרת', async () => {
    const admin = await adminClient()
    const put = (id, body) => admin.call('PUT', `/api/admin/texts/${id}`, body)
    assert.equal((await put('לא.קיים', { text: 'x' })).status, 400)
    assert.equal((await put('age.title', {})).status, 400)
    assert.equal((await put('age.title', { text: '' })).status, 400)
    assert.equal((await put('age.title', { text: '   ' })).status, 400)
    assert.equal((await put('age.title', { text: 5 })).status, 400)
    assert.equal((await put('age.title', { text: 'א'.repeat(301) })).status, 400)
    assert.equal((await put('age.resume.progress', { text: 'נענו {done} מתוך {other}' })).status, 400)
    assert.equal((await admin.call('DELETE', '/api/admin/texts/לא.קיים')).status, 400)

    assert.equal((await put('age.resume.progress', { text: 'נענו {done} שאלות' })).status, 200)
    await admin.call('DELETE', '/api/admin/texts/age.resume.progress')
  })

  test('שני שינויים באותו רגע נשמרים שניהם', async () => {
    const admin = await adminClient()
    const results = await Promise.all([
      admin.call('PUT', '/api/admin/texts/welcome.badge', { text: 'ראשון' }),
      admin.call('PUT', '/api/admin/texts/auth.badge', { text: 'שני' }),
      admin.call('PUT', '/api/admin/texts/header.menu', { text: 'שלישי' }),
    ])
    assert.deepEqual(results.map(result => result.status), [200, 200, 200])
    assert.deepEqual((await client().call('GET', '/api/texts')).body.texts, {
      'welcome.badge': 'ראשון', 'auth.badge': 'שני', 'header.menu': 'שלישי',
    })
    for (const id of ['welcome.badge', 'auth.badge', 'header.menu']) await admin.call('DELETE', `/api/admin/texts/${id}`)
  })

  test('מזהה שנשמר ואינו קיים עוד במאגר לא נשלח ללקוח', async () => {
    const admin = await adminClient()
    await admin.call('PUT', '/api/admin/texts/age.badge', { text: 'חדש' })
    await pool.query("UPDATE site_settings SET data = data || '{\"zzz.removed\":\"ישן\"}'::jsonb WHERE key = 'texts'")
    assert.deepEqual((await client().call('GET', '/api/texts')).body.texts, { 'age.badge': 'חדש' })
    await admin.call('DELETE', '/api/admin/texts/age.badge')
    await pool.query("DELETE FROM site_settings WHERE key = 'texts'")
  })
})

describe('שאלון הריאיון', () => {
  const edited = { visible: true, title: 'לפני הריאיון', note: 'בהצלחה', sections: [{ title: 'חלק', questions: ['שאלה?', '  '] }] }

  test('רק מנהל עורך, תלמידה קוראת, ואפשר להחזיר למקור', async () => {
    const guest = client()
    assert.equal((await guest.call('GET', '/api/interview')).status, 401)
    assert.equal((await guest.call('PUT', '/api/admin/interview', edited)).status, 401)

    const pupil = client()
    assert.equal((await pupil.call('POST', '/api/auth/register', student({ email: 'interview@example.com' }))).status, 200)
    assert.equal((await pupil.call('PUT', '/api/admin/interview', edited)).status, 403)
    const original = (await pupil.call('GET', '/api/interview')).body.content
    assert.ok(original.sections.length > 1)

    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    assert.equal((await admin.call('PUT', '/api/admin/interview', { ...edited, sections: [] })).status, 400)
    assert.equal((await admin.call('PUT', '/api/admin/interview', edited)).status, 200)
    assert.deepEqual((await pupil.call('GET', '/api/interview')).body.content.sections, [{ title: 'חלק', questions: ['שאלה?'] }])

    assert.equal((await admin.call('DELETE', '/api/admin/interview')).status, 200)
    assert.deepEqual((await pupil.call('GET', '/api/interview')).body.content, original)
  })
})

describe('הגבלת ניסיונות', () => {
  test('אחרי כמה ניסיונות כניסה שגויים מתקבלת חסימה זמנית', async () => {
    const limited = await buildApp({ pool, authRateLimitMax: 3 })
    const codes = []
    for (let i = 0; i < 5; i += 1) {
      const res = await limited.inject({
        method: 'POST', url: '/api/auth/login', payload: { identifier: 'x@example.com', password: 'bad' }, headers: ORIGIN,
      })
      codes.push(res.statusCode)
    }
    await limited.close()
    assert.deepEqual(codes, [401, 401, 401, 429, 429])
  })
})

describe('הגנה על חשבונות מנהל', () => {
  test('אי אפשר לאפס סיסמה או לחסום מנהל ממסך המשתמשים, וסיסמת מנהל ארוכה יותר', async () => {
    const admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
    const { id } = (await admin.call('GET', '/api/auth/me')).body.user
    assert.equal((await admin.call('PATCH', `/api/admin/users/${id}`, { newPassword: 'another-pass-123' })).status, 403)
    const second = (await admin.call('POST', '/api/admin/admins', { currentPassword: 'admin-pass-123', email: 'second-admin@example.com', firstName: 'שני', password: 'second-pass-123' }))
    assert.equal(second.status, 200)
    const other = (await admin.call('GET', '/api/admin/users')).body.users.find(user => user.email === 'second-admin@example.com')
    for (const change of [{ newPassword: 'another-pass-123' }, { disabled: true }]) {
      assert.equal((await admin.call('PATCH', `/api/admin/users/${other.id}`, change)).status, 403, JSON.stringify(change))
    }
    const short = await admin.call('POST', '/api/auth/change-password', { currentPassword: 'admin-pass-123', newPassword: 'short-12' })
    assert.equal(short.status, 400)
  })
})

describe('מחיקת נתוני למידה אחרי תום המנוי', () => {
  const DAY = 86400000
  const ago = days => new Date(Date.now() - days * DAY)

  // תלמידה עם תוצאה והתקדמות. dataAge = לפני כמה ימים נשמרו
  async function seed(name, { status = 'active', until = null, since = ago(1000), role = 'student', dataAge = 200 }) {
    const { rows } = await pool.query(
      `INSERT INTO users (username, password_hash, role, subscription_status, subscription_until, subscription_date)
       VALUES ($1, 'x', $2, $3, $4, $5) RETURNING id`,
      [`retention-${name}`, role, status, until, since],
    )
    const { id } = rows[0]
    await pool.query("INSERT INTO results (user_id, data, created_at) VALUES ($1, '{}', $2)", [id, ago(dataAge)])
    await pool.query("INSERT INTO progress (user_id, key, data, updated_at) VALUES ($1, 'k', '{}', $2)", [id, ago(dataAge)])
    return id
  }

  const count = async id => (await pool.query(
    'SELECT (SELECT count(*) FROM results WHERE user_id = $1) + (SELECT count(*) FROM progress WHERE user_id = $1) AS n', [id],
  )).rows[0].n

  test('נמחק רק אחרי 90 יום מתום המנוי, והחשבון נשאר', async () => {
    const removed = {
      ended: await seed('ended', { until: ago(91) }),
      oldTrial: await seed('old-trial', { status: 'trial' }),
    }
    const kept = {
      recentlyEnded: await seed('recent', { until: ago(89) }),
      active: await seed('active', { until: new Date(Date.now() + 30 * DAY) }),
      unlimited: await seed('unlimited', {}),
      expiredUnknownDate: await seed('unknown', { status: 'expired' }),
      admin: await seed('admin', { role: 'admin', until: ago(500) }),
      // תאריך סיום שהוזן בטעות בעבר: תרגול מהזמן האחרון לא נמחק
      recentData: await seed('recent-data', { until: ago(500), dataAge: 5 }),
    }

    assert.equal(await purgeOldLearningData(pool), 2)

    for (const [name, id] of Object.entries(removed)) assert.equal(Number(await count(id)), 0, name)
    for (const [name, id] of Object.entries(kept)) assert.equal(Number(await count(id)), 2, name)
    const user = await pool.query('SELECT 1 FROM users WHERE id = $1', [removed.ended])
    assert.equal(user.rowCount, 1)
    const log = await pool.query("SELECT after FROM audit_log WHERE action = 'retention' AND entity_id = $1", [removed.ended])
    assert.deepEqual(log.rows[0].after, { results: 1, progress: 1 })
    // הרצה חוזרת לא עושה כלום
    assert.equal(await purgeOldLearningData(pool), 0)

    await pool.query("DELETE FROM users WHERE username LIKE 'retention-%'")
  })
})

describe('קודי קופון', () => {
  const DAY = 86400000
  let admin
  before(async () => {
    admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
  })

  async function newStudent(email) {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email, firstName: 'קופון' }))
    const id = (await c.call('GET', '/api/auth/me')).body.user.id
    await pool.query("UPDATE users SET subscription_status = 'expired' WHERE id = $1", [id])
    return { c, id }
  }
  const create = body => admin.call('POST', '/api/admin/coupons', body)
  const redeem = (c, code) => c.call('POST', '/api/billing/coupon', { code })
  const userRow = async id => (await pool.query('SELECT * FROM users WHERE id = $1', [id])).rows[0]

  test('רק מנהל יוצר ורואה קודים, וקלט שגוי או קוד כפול נדחים', async () => {
    const { c } = await newStudent('coupon-perm@example.com')
    assert.equal((await c.call('GET', '/api/admin/coupons')).status, 403)
    assert.equal((await c.call('POST', '/api/admin/coupons', { code: 'HACK1', kind: 'free', durationDays: 30, maxUses: 1 })).status, 403)
    for (const body of [
      { code: 'ab', kind: 'free', durationDays: 30, maxUses: 1 },
      { code: 'GOOD', kind: 'other', durationDays: 30, maxUses: 1 },
      { code: 'GOOD', kind: 'free', maxUses: 1 },
      { code: 'GOOD', kind: 'free', durationDays: 30, maxUses: 0 },
      { code: 'GOOD', kind: 'free', durationDays: 30, maxUses: 1, expiresOn: '2026-13-40' },
      { code: 'GOOD', kind: 'price', priceAgorot: 5000, maxUses: 1 },
    ]) assert.equal((await create(body)).status, 400, JSON.stringify(body))

    const made = await create({ code: ' tov2000 ', kind: 'free', durationDays: 60, maxUses: 2 })
    assert.equal(made.status, 200)
    assert.equal(made.body.coupon.code, 'TOV2000')
    assert.equal((await create({ code: 'Tov2000', kind: 'free', durationDays: 30, maxUses: 1 })).status, 409)
  })

  test('קוד חינם: פותח גישה לפי הימים, פעם אחת לתלמידה, ועד מכסת השימושים', async () => {
    const first = await newStudent('coupon-a@example.com')
    assert.equal((await redeem(client(), 'TOV2000')).status, 401)
    assert.equal((await redeem(first.c, 'nope99')).status, 404)
    const res = await redeem(first.c, 'tov2000')
    assert.equal(res.status, 200)
    assert.deepEqual([res.body.kind, res.body.durationDays], ['free', 60])
    const until = new Date((await userRow(first.id)).subscription_until).getTime()
    assert.ok(Math.abs(until - (Date.now() + 60 * DAY)) < 60000)
    assert.equal((await first.c.call('GET', '/api/questions')).status, 200)
    assert.equal((await redeem(first.c, 'TOV2000')).status, 409)

    const second = await newStudent('coupon-b@example.com')
    assert.equal((await redeem(second.c, 'TOV2000')).status, 200)
    // מכסה של שתיים נוצלה: לשלישית אותה תשובה כמו לקוד שלא קיים
    const third = await newStudent('coupon-c@example.com')
    assert.equal((await redeem(third.c, 'TOV2000')).status, 404)
    assert.equal((await third.c.call('GET', '/api/questions')).status, 403)

    const list = (await admin.call('GET', '/api/admin/coupons')).body.coupons
    const coupon = list.find(item => item.code === 'TOV2000')
    assert.equal(coupon.uses, 2)
    assert.deepEqual(coupon.redemptions.map(item => item.email).sort(), ['coupon-a@example.com', 'coupon-b@example.com'])
  })

  test('קוד שהושבת או שפג תוקפו לא עובד', async () => {
    const off = (await create({ code: 'OFF-1', kind: 'free', durationDays: 5, maxUses: 5 })).body.coupon
    await admin.call('PATCH', `/api/admin/coupons/${off.id}`, { active: false })
    await create({ code: 'OLD-1', kind: 'free', durationDays: 5, maxUses: 5, expiresOn: '2020-01-01' })
    const { c } = await newStudent('coupon-off@example.com')
    assert.equal((await redeem(c, 'OFF-1')).status, 404)
    assert.equal((await redeem(c, 'OLD-1')).status, 404)
    assert.equal((await admin.call('PATCH', '/api/admin/coupons/xyz', { active: true })).status, 400)
  })

  test('קוד הנחה: מחזיר את המחיר המוזל בלי לפתוח גישה, ונספר רק אחרי תשלום שאושר', async () => {
    const plan = (await admin.call('POST', '/api/admin/plans', { name: 'חודשיים', priceAgorot: 10000, durationDays: 60 })).body.plan
    assert.equal((await create({ code: 'SALE50', kind: 'price', planId: plan.id, priceAgorot: 5000, maxUses: 3 })).status, 200)
    const { c, id } = await newStudent('coupon-sale@example.com')
    const res = await redeem(c, 'sale50')
    assert.equal(res.status, 200)
    assert.deepEqual([res.body.kind, res.body.plan.priceAgorot, res.body.plan.originalPriceAgorot], ['price', 5000, 10000])
    assert.equal((await c.call('GET', '/api/questions')).status, 403)
    const uses = async () => (await admin.call('GET', '/api/admin/coupons')).body.coupons.find(item => item.code === 'SALE50').uses
    assert.equal(await uses(), 0)

    const couponId = (await pool.query("SELECT id FROM coupons WHERE code = 'SALE50'")).rows[0].id
    const pending = await createPendingPayment(pool, {
      userId: id, plan: { id: plan.id, name: plan.name }, amountAgorot: 5000, durationDays: 60, method: 'online', provider: 'test', couponId,
    })
    assert.equal((await confirmPayment(pool, { paymentId: pending.id, amountAgorot: 5000, provider: 'test', transactionId: 'sale-1' })).ok, true)
    assert.equal(await uses(), 1)
    assert.equal((await redeem(c, 'SALE50')).status, 409)
  })

  test('אחרי כמה קודים שגויים יש חסימה זמנית', async () => {
    const { c } = await newStudent('coupon-guess@example.com')
    for (let i = 0; i < 5; i += 1) assert.equal((await redeem(c, `WRONG${i}`)).status, 404)
    assert.equal((await redeem(c, 'WRONG9')).status, 429)
  })
})

describe('עריכה ומחיקה של מסלולי מנוי', () => {
  let admin
  before(async () => {
    admin = client()
    await admin.call('POST', '/api/auth/login', { identifier: 'admin@example.com', password: 'admin-pass-123' })
  })
  const create = async name => (await admin.call('POST', '/api/admin/plans', { name, priceAgorot: 10000, durationDays: 365 })).body.plan
  const exists = async id => (await pool.query('SELECT 1 FROM plans WHERE id = $1', [id])).rowCount === 1
  async function newStudent(email) {
    const c = client()
    await c.call('POST', '/api/auth/register', student({ email, firstName: 'מסלול' }))
    const id = (await c.call('GET', '/api/auth/me')).body.user.id
    return { c, id }
  }

  test('עריכת שם, מחיר וימים; תשלום שכבר נרשם לא משתנה', async () => {
    const plan = await create('שנה בטעות')
    const { c, id } = await newStudent('plan-edit@example.com')
    await admin.call('POST', `/api/admin/users/${id}/payments`, { requestId: crypto.randomUUID(), method: 'cash', planId: plan.id })

    const res = await admin.call('PATCH', `/api/admin/plans/${plan.id}`, { name: ' חודשיים ', priceAgorot: 8000, durationDays: 60 })
    assert.equal(res.status, 200)
    assert.deepEqual([res.body.plan.name, res.body.plan.priceAgorot, res.body.plan.durationDays], ['חודשיים', 8000, 60])
    const payment = (await c.call('GET', '/api/billing')).body.payments[0]
    assert.deepEqual([payment.planName, payment.amountAgorot, payment.durationDays], ['שנה בטעות', 10000, 365])

    for (const body of [{ name: '  ' }, { priceAgorot: -1 }, { priceAgorot: 1.5 }, { durationDays: 0 }, {}]) {
      assert.equal((await admin.call('PATCH', `/api/admin/plans/${plan.id}`, body)).status, 400, JSON.stringify(body))
    }
    assert.equal((await c.call('PATCH', `/api/admin/plans/${plan.id}`, { priceAgorot: 0 })).status, 403)
  })

  test('מחיקה: המסלול נעלם, והתשלום שנרשם עליו נשמר', async () => {
    const plan = await create('למחיקה')
    const { c, id } = await newStudent('plan-delete@example.com')
    await admin.call('POST', `/api/admin/users/${id}/payments`, { requestId: crypto.randomUUID(), method: 'cash', planId: plan.id })
    assert.equal((await c.call('DELETE', `/api/admin/plans/${plan.id}`)).status, 403)
    assert.equal((await admin.call('DELETE', `/api/admin/plans/${plan.id}`)).status, 200)
    assert.equal(await exists(plan.id), false)
    assert.equal((await c.call('GET', '/api/billing')).body.payments[0].planName, 'למחיקה')
    assert.equal((await admin.call('DELETE', `/api/admin/plans/${plan.id}`)).status, 404)
    assert.equal((await admin.call('DELETE', '/api/admin/plans/xyz')).status, 400)
  })

  test('מסלול עם קוד הנחה: קוד שלא נוצל נמחק איתו, קוד שנוצל חוסם מחיקה', async () => {
    const unused = await create('עם קוד פנוי')
    await admin.call('POST', '/api/admin/coupons', { code: 'DEL-FREE', kind: 'price', planId: unused.id, priceAgorot: 500, maxUses: 1 })
    assert.equal((await admin.call('DELETE', `/api/admin/plans/${unused.id}`)).status, 200)
    assert.equal((await pool.query("SELECT 1 FROM coupons WHERE code = 'DEL-FREE'")).rowCount, 0)

    const used = await create('עם קוד שנוצל')
    const coupon = (await admin.call('POST', '/api/admin/coupons', { code: 'DEL-USED', kind: 'price', planId: used.id, priceAgorot: 500, maxUses: 1 })).body.coupon
    const { id } = await newStudent('plan-coupon@example.com')
    await pool.query('INSERT INTO coupon_redemptions (coupon_id, user_id) VALUES ($1, $2)', [coupon.id, id])
    const res = await admin.call('DELETE', `/api/admin/plans/${used.id}`)
    assert.equal(res.status, 409)
    assert.equal(await exists(used.id), true)
  })
})

describe('בריאות', () => {
  test('health', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' })
    assert.equal(res.statusCode, 200)
  })
})

describe('מנהלים ודפים משפטיים', () => {
  const login = async (identifier, password) => {
    const session = client()
    const response = await session.call('POST', '/api/auth/login', { identifier, password })
    assert.equal(response.status, 200)
    return session
  }

  test('הוספת מנהל דורשת מנהל וסיסמה נכונה, והסרת ההרשאה מנתקת אותו', async () => {
    const admin = await login('admin@example.com', 'admin-pass-123')
    const body = { firstName: 'שנייה', email: 'second@example.com', password: 'second-pass-123', currentPassword: 'admin-pass-123' }
    assert.equal((await client().call('POST', '/api/admin/admins', body)).status, 401)
    assert.equal((await admin.call('POST', '/api/admin/admins', { ...body, currentPassword: 'wrong' })).status, 400)
    assert.equal((await admin.call('POST', '/api/admin/admins', { ...body, password: 'short' })).status, 400)
    assert.equal((await admin.call('POST', '/api/admin/admins', body)).status, 200)

    const second = await login('second@example.com', 'second-pass-123')
    const { admins } = (await admin.call('GET', '/api/admin/admins')).body
    const added = admins.find(item => item.email === 'second@example.com')
    const self = admins.find(item => item.self)
    assert.equal((await admin.call('POST', `/api/admin/admins/${self.id}/revoke`, { currentPassword: 'admin-pass-123' })).status, 400)
    assert.equal((await admin.call('POST', `/api/admin/admins/${added.id}/revoke`, { currentPassword: 'admin-pass-123' })).status, 200)
    assert.equal((await second.call('GET', '/api/admin/admins')).status, 401)

    // חשבון קיים הופך למנהל רק באישור מפורש
    const again = { email: 'second@example.com', currentPassword: 'admin-pass-123' }
    const refused = await admin.call('POST', '/api/admin/admins', again)
    assert.equal(refused.status, 409)
    assert.equal(refused.body.exists, true)
    assert.equal((await admin.call('POST', '/api/admin/admins', { ...again, promote: true })).status, 200)
  })

  test('דפים משפטיים: קריאה ציבורית, עריכה למנהל והחזרה למקור', async () => {
    const admin = await login('admin@example.com', 'admin-pass-123')
    const { content } = (await client().call('GET', '/api/legal')).body
    assert.equal(content.draft, false)
    assert.equal((await client().call('PUT', '/api/admin/legal', content)).status, 401)
    assert.equal((await admin.call('PUT', '/api/admin/legal', { ...content, operator: '[שם המפעיל]' })).status, 400)
    const next = { ...content, draft: false, operator: 'מפעיל לבדיקה', contact: 'help@example.com' }
    assert.equal((await admin.call('PUT', '/api/admin/legal', next)).status, 200)
    assert.equal((await client().call('GET', '/api/legal')).body.content.operator, 'מפעיל לבדיקה')
    assert.equal((await admin.call('DELETE', '/api/admin/legal')).status, 200)
    assert.equal((await client().call('GET', '/api/legal')).body.content.operator, content.operator)
  })
})

describe('התקנת אופליין עם רישיון', () => {
  test('עם מפתח פרטי: רק רישיון שהשרת חתם עובר, והסוד הישן לא מתקבל', async () => {
    const { generateKeyPairSync } = await import('node:crypto')
    const { buildOfflineLicense, buildTrailer, fetchInstaller } = await import('../src/routes/license.js')
    const desktop = createRequire(import.meta.url)('../../electron/license.cjs')
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })
    const user = { id: 'u1', role: 'student', first_name: 'א'.repeat(80), last_name: 'ב', subscription_status: 'active', subscription_until: new Date(Date.now() + 86400000 * 30) }
    const oldStyle = buildOfflineLicense(user)
    process.env.LICENSE_PRIVATE_KEY = Buffer.from(privateKey).toString('base64')
    try {
      const license = buildOfflineLicense(user)
      assert.equal(desktop.validateLicense(license, { publicKey }).valid, true)
      assert.equal(desktop.validateLicense({ ...license, endDate: '2999-01-01' }, { publicKey }).reason, 'invalid_signature')
      assert.equal(desktop.validateLicense(oldStyle, { publicKey }).reason, 'invalid_signature')
      assert.equal(buildTrailer(license).length, 1000)
    } finally {
      delete process.env.LICENSE_PRIVATE_KEY
    }

    // מאגר פרטי: קודם מאתרים את הקובץ ב-API, ואז מורידים אותו עם האסימון
    const calls = []
    process.env.GITHUB_RELEASE_TOKEN = 'test-token'
    try {
      await fetchInstaller(async (url, options) => {
        calls.push([url, options.headers.Authorization])
        return Response.json({ assets: [{ name: 'KidsQuizOfflineSetup.exe', url: 'https://api.github.com/asset/1' }] })
      })
    } finally {
      delete process.env.GITHUB_RELEASE_TOKEN
    }
    assert.equal(calls[1][0], 'https://api.github.com/asset/1')
    assert.equal(calls[1][1], 'Bearer test-token')
  })

  test('החזרת שעון המחשב אחורה נועלת, גם אחרי טעינה מחדש של אותו רישיון', async () => {
    const { generateKeyPairSync, sign } = await import('node:crypto')
    const desktop = createRequire(import.meta.url)('../../electron/license.cjs')
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })
    const DAY = 86400000
    const start = Date.now()
    const licenseFrom = (from, days) => {
      const payload = {
        customerName: 'בדיקה', customerId: 'u1', startDate: new Date(start + from * DAY).toISOString(),
        endDate: new Date(start + (from + days) * DAY).toISOString(), seats: 1, notes: '',
      }
      return { ...payload, signature: sign(null, Buffer.from(JSON.stringify(payload)), privateKey).toString('base64') }
    }
    const folder = mkdtempSync(join(tmpdir(), 'kq-clock-'))
    const clockPath = join(folder, 'clock.json')
    const RealDate = Date
    // מריץ את הבדיקה כאילו התאריך במחשב הוא day ימים מהיום
    const check = (day, license) => {
      const now = start + day * DAY
      globalThis.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : [now])) }
        static now() { return now }
      }
      try { return desktop.validateLicense(license, { publicKey, clockPath }).reason } finally { globalThis.Date = RealDate }
    }
    const license = licenseFrom(-1, 60)

    assert.equal(check(10, license), 'ok')
    assert.equal(check(10 - 5 / 1440, license), 'ok') // תיקון שעון קטן לא נועל
    assert.equal(check(2, license), 'clock_rollback')
    assert.equal(check(61, license), 'expired')
    assert.equal(check(2, license), 'clock_rollback') // אחרי שהתוכנה ראתה שהרישיון פג
    assert.equal(check(2, { ...license }), 'clock_rollback') // אותו רישיון שנטען שוב מקובץ ההתקנה
    // שעון שהיה מקדים בטעות: רישיון חדש מהאתר פותח מחדש, והישן לא
    assert.equal(check(5, licenseFrom(4, 30)), 'ok')
    assert.equal(check(5, licenseFrom(4, 30)), 'ok')
    assert.equal(check(3, licenseFrom(-1, 60)), 'clock_rollback')
    // קובץ פגום לא נועל
    writeFileSync(clockPath, 'xx')
    assert.equal(check(5, license), 'ok')
    rmSync(folder, { recursive: true, force: true })
  })

  test('רק למחובר, והתוכנה קוראת את הרישיון מסוף הקובץ', async () => {
    assert.equal((await client().call('GET', '/api/offline-installer')).status, 401)

    const setup = Buffer.from('MZ-fake-installer')
    const local = await buildApp({
      pool, rateLimitMax: 1000, authRateLimitMax: 1000, mailer: mail,
      installerFetch: async () => new Response(setup, { headers: { 'content-length': String(setup.length) } }),
    })
    const login = await local.inject({ method: 'POST', url: '/api/auth/login', headers: ORIGIN, payload: { identifier: 'admin@example.com', password: 'admin-pass-123' } })
    const cookie = String(login.headers['set-cookie']).split(';')[0]
    const response = await local.inject({ method: 'GET', url: '/api/offline-installer', headers: { ...ORIGIN, cookie } })
    await local.close()

    assert.equal(response.statusCode, 200)
    const file = response.rawPayload
    assert.equal(file.length, setup.length + 1000)
    assert.equal(Number(response.headers['content-length']), file.length)
    assert.deepEqual(file.subarray(0, setup.length), setup)

    const desktop = createRequire(import.meta.url)('../../electron/license.cjs')
    const folder = mkdtempSync(join(tmpdir(), 'kq-license-'))
    assert.equal(desktop.readInstallerLicense(folder), null)
    writeFileSync(join(folder, 'installer-license.txt'), file.subarray(-1000))
    const license = desktop.readInstallerLicense(folder)
    // השרת בבדיקות חותם בלי מפתח פרטי, ולכן בודקים מול המצב בלי מפתח ציבורי (בלי תלות במה שכתוב בקוד)
    const legacy = { publicKey: '' }
    assert.equal(desktop.validateLicense(license, legacy).valid, true)
    assert.equal(desktop.validateLicense({ ...license, endDate: '2999-01-01' }, legacy).reason, 'invalid_signature')

    // קובץ רישיון בתיקייה עדיין נמצא (רישיון ידני)
    writeFileSync(join(folder, 'kidsquiz-license (1).json'), JSON.stringify(license))
    assert.equal(desktop.findDownloadedLicense(folder, legacy).signature, license.signature)
    rmSync(folder, { recursive: true, force: true })
  })
})
