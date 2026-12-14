// בדיקת קובץ הרישיון של גרסת האופליין. בלי תלות ב-Electron, כדי שאפשר לבדוק אותה גם בבדיקות השרת
const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')
const PUBLIC_KEY = require('./licensePublicKey.cjs')

const LICENSE_SECRET = process.env.KQ_LICENSE_SECRET || 'kidsquiz-offline-license-secret'
const DEFAULT_DURATION_DAYS = 180
const CLOCK_SKEW_TOLERANCE_MS = 10 * 60 * 1000
// הקובץ שהאתר מוריד יחד עם ההתקנה (הדפדפן עשוי להוסיף " (1)"), וגם קובץ שנשלח ידנית
const DOWNLOADED_NAME = /^(kidsquiz-)?license.*\.json$/i

function readJsonFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return null
  }
}

function writeJsonFile(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8')
    return true
  } catch {
    return false
  }
}

function normalizeSignedPayload(license) {
  if (license.licenseId || license.durationDays || license.issuedAt) {
    return {
      customerName: license.customerName || '',
      customerId: license.customerId || '',
      licenseId: license.licenseId || '',
      issuedAt: license.issuedAt || '',
      durationDays: Number(license.durationDays || DEFAULT_DURATION_DAYS),
      notes: license.notes || '',
    }
  }

  return {
    customerName: license.customerName || '',
    customerId: license.customerId || '',
    startDate: license.startDate || '',
    endDate: license.endDate || '',
    seats: license.seats || 1,
    notes: license.notes || '',
  }
}

// עם מפתח ציבורי: חתימת Ed25519 שרק השרת יכול ליצור. בלעדיו: הסוד המשותף הישן
function isSignatureValid(payload, signature, publicKey) {
  const text = JSON.stringify(payload)
  if (!publicKey) return signature === crypto.createHmac('sha256', LICENSE_SECRET).update(text).digest('hex')
  try {
    return crypto.verify(null, Buffer.from(text), publicKey, Buffer.from(String(signature || ''), 'base64'))
  } catch {
    return false
  }
}

function isActivationLicense(license) {
  return Boolean(license.licenseId || license.durationDays || license.issuedAt)
}

function addDays(date, days) {
  const value = new Date(date)
  value.setDate(value.getDate() + days)
  return value
}

function formatDate(date) {
  return new Date(date).toISOString()
}

function calculateDaysLeft(endDate) {
  const diffMs = new Date(endDate).getTime() - Date.now()
  return Math.max(0, Math.ceil(diffMs / 86400000))
}

// רישיון לפי תאריכים: זוכרים את המועד המאוחר ביותר שהמחשב הראה, כדי שהחזרת השעון לא תפתח אותו מחדש.
// הרישום נשמר בנפרד מהרישיון, כי רישיון אפשר לטעון שוב מקובץ ההתקנה. רישיון חדש יותר מהאתר
// (תאריך התחלה מאוחר מכל מה שנראה) מאפס את הרישום, כדי ששעון שהיה מקדים בטעות לא ינעל לתמיד
function isClockRolledBack(clockPath, startTime) {
  if (!clockPath) return false
  const state = readJsonFile(clockPath) || {}
  const lastSeen = Number(state.lastSeenAt) || 0
  const licenseStart = Number(state.licenseStart) || 0
  const now = Date.now()
  const renewed = startTime > licenseStart && now >= startTime
  if (!renewed && now + CLOCK_SKEW_TOLERANCE_MS < lastSeen) return true
  writeJsonFile(clockPath, { lastSeenAt: renewed ? now : Math.max(lastSeen, now), licenseStart: Math.max(licenseStart, renewed ? startTime : 0) })
  return false
}

function persistLicenseCopies(license, persistPaths = []) {
  persistPaths.forEach(filePath => {
    if (filePath) writeJsonFile(filePath, license)
  })
}

function validateLicense(license, options = {}) {
  const { persistPaths = [], userDataPath = '', publicKey = PUBLIC_KEY, clockPath = '' } = options

  if (!license) {
    return { valid: false, reason: 'missing', message: 'לא נמצא קובץ רישיון מקומי.' }
  }

  const payload = normalizeSignedPayload(license)
  if (!isSignatureValid(payload, license.signature, publicKey)) {
    return { valid: false, reason: 'invalid_signature', message: 'חתימת הרישיון אינה תקינה.' }
  }

  if (isActivationLicense(license)) {
    const durationDays = Number(payload.durationDays || DEFAULT_DURATION_DAYS)
    const nextLicense = {
      ...license,
      activation: {
        ...(license.activation || {}),
      },
    }

    let mutated = false
    if (!nextLicense.activation.firstActivatedAt) {
      const nowIso = formatDate(new Date())
      nextLicense.activation.firstActivatedAt = nowIso
      nextLicense.activation.expiresAt = formatDate(addDays(nowIso, durationDays))
      nextLicense.activation.lastSeenAt = nowIso
      nextLicense.activation.activatedOn = userDataPath
      mutated = true
    }

    const activatedAt = new Date(nextLicense.activation.firstActivatedAt)
    const expiresAt = new Date(nextLicense.activation.expiresAt)
    const lastSeenAt = nextLicense.activation.lastSeenAt ? new Date(nextLicense.activation.lastSeenAt) : null
    const now = new Date()

    if (Number.isNaN(activatedAt.getTime()) || Number.isNaN(expiresAt.getTime())) {
      return { valid: false, reason: 'invalid_activation', message: 'נתוני ההפעלה של הרישיון אינם תקינים.' }
    }

    if (lastSeenAt && !Number.isNaN(lastSeenAt.getTime()) && now.getTime() + CLOCK_SKEW_TOLERANCE_MS < lastSeenAt.getTime()) {
      return { valid: false, reason: 'clock_rollback', message: 'זוהתה חריגה בשעון המערכת ולכן הרישיון ננעל.' }
    }

    if (now > expiresAt) {
      return {
        valid: false,
        reason: 'expired',
        message: 'תקופת האופליין הסתיימה. יש לחדש רישיון.',
        license: nextLicense,
      }
    }

    nextLicense.activation.lastSeenAt = formatDate(now)
    mutated = true

    if (mutated) {
      persistLicenseCopies(nextLicense, persistPaths)
    }

    const daysLeft = calculateDaysLeft(nextLicense.activation.expiresAt)
    return {
      valid: true,
      reason: 'ok',
      message: `הרישיון תקין. נותרו ${daysLeft} ימים לשימוש אופליין.`,
      license: {
        ...nextLicense,
        signedPayload: payload,
      },
    }
  }

  const start = new Date(payload.startDate)
  const end = new Date(payload.endDate)
  const now = new Date()

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { valid: false, reason: 'invalid_dates', message: 'תאריכי הרישיון אינם תקינים.' }
  }

  if (isClockRolledBack(clockPath, start.getTime())) {
    return { valid: false, reason: 'clock_rollback', message: 'שעון המחשב הוזז אחורה. יש לתקן את התאריך במחשב. אם התאריך נכון, מורידים את התוכנה מחדש מהאתר.' }
  }

  if (now < start) {
    return { valid: false, reason: 'not_started', message: 'הרישיון עדיין לא נכנס לתוקף.' }
  }

  if (now > end) {
    return { valid: false, reason: 'expired', message: 'תוקף הרישיון הסתיים.' }
  }

  return {
    valid: true,
    reason: 'ok',
    message: 'הרישיון תקין.',
    license: {
      ...license,
      signedPayload: payload,
    },
  }
}

// מחפש בתיקייה (תיקיית ההורדות) רישיון תקף, ומחזיר את זה שתוקפו הרחוק ביותר, או null
function findDownloadedLicense(folder, options = {}) {
  let names
  try {
    names = fs.readdirSync(folder)
  } catch {
    return null
  }
  const found = names
    .filter(name => DOWNLOADED_NAME.test(name))
    .map(name => readJsonFile(path.join(folder, name)))
    .filter(license => license && validateLicense(license, options).valid)
    .map(license => ({ license, until: new Date(license.endDate || license.activation?.expiresAt || 0).getTime() || 0 }))
    .sort((a, b) => b.until - a.until)
  return found[0]?.license || null
}

// הרישיון שהמתקין העתיק מסוף קובץ ההתקנה (electron/installer.nsh), או null
function readInstallerLicense(userDataPath) {
  try {
    const text = fs.readFileSync(path.join(userDataPath, 'installer-license.txt'), 'latin1')
    const encoded = text.match(/^KQLIC:([A-Za-z0-9+/=]+)/)?.[1]
    return encoded ? JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) : null
  } catch {
    return null
  }
}

module.exports = { readJsonFile, writeJsonFile, validateLicense, findDownloadedLicense, readInstallerLicense }
