// שחזור סיסמה במייל: יצירת אסימון חד-פעמי, ותוכן המיילים.
// האסימון נשלח בקישור עם # (אחרי הסולמית), ולכן לא מגיע לשרת האתר וליומני ה-nginx.
import { createHash, randomBytes } from 'node:crypto'

export const RESET_MINUTES = 60
export const hashResetToken = token => createHash('sha256').update(String(token)).digest('hex')

// מבטל אסימונים קודמים שלא נוצלו, ויוצר חדש. מחזיר את האסימון עצמו (נשמר רק ה-hash)
export async function createResetToken(pool, userId) {
  const token = randomBytes(32).toString('base64url')
  await pool.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId])
  await pool.query(
    `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))`,
    [userId, hashResetToken(token), RESET_MINUTES],
  )
  return token
}

// אסימון תקף: לא נוצל, לא פג, והחשבון לא חסום. מחזיר את המשתמש או null
export async function findValidReset(db, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null
  const { rows } = await db.query(
    `SELECT r.id AS reset_id, u.id, u.first_name, u.email FROM password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now() AND NOT u.disabled`,
    [hashResetToken(token)],
  )
  return rows[0] || null
}

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function wrap(body) {
  return `<div dir="rtl" style="font-family:Assistant,sans-serif;font-size:17px;line-height:1.7;color:#0f172a;text-align:right">${body}</div>`
}

export function buildResetMail({ firstName, username, link }) {
  const account = username ? `\nהקישור הוא לחשבון של שם המשתמש: ${username}` : ''
  const name = firstName ? `שלום ${firstName},` : 'שלום,'
  const text = `${name}\n\nקיבלנו בקשה לאיפוס הסיסמה באתר "טוב לדעת".${account}\nלבחירת סיסמה חדשה לחצו על הקישור (תקף ל-${RESET_MINUTES} דקות):\n${link}\n\nאם לא ביקשתם לאפס את הסיסמה, אפשר להתעלם מהמייל. הסיסמה הקיימת לא תשתנה.`
  const html = wrap(`
    <p>${escapeHtml(name)}</p>
    <p>קיבלנו בקשה לאיפוס הסיסמה באתר "טוב לדעת".</p>
    ${username ? `<p>הקישור הוא לחשבון של שם המשתמש: <strong>${escapeHtml(username)}</strong></p>` : ''}
    <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold">בחירת סיסמה חדשה</a></p>
    <p style="font-size:15px;color:#475569">הקישור תקף ל-${RESET_MINUTES} דקות. אם הכפתור לא נפתח, אפשר להעתיק את הכתובת לדפדפן:<br><span dir="ltr">${escapeHtml(link)}</span></p>
    <p style="font-size:15px;color:#475569">אם לא ביקשתם לאפס את הסיסמה, אפשר להתעלם מהמייל. הסיסמה הקיימת לא תשתנה.</p>`)
  return { subject: 'איפוס סיסמה - טוב לדעת', text, html }
}

export function buildChangedMail({ firstName }) {
  const name = firstName ? `שלום ${firstName},` : 'שלום,'
  const text = `${name}\n\nהסיסמה באתר "טוב לדעת" שונתה הרגע, וכל המכשירים נותקו.\nאם לא אתם שינתם אותה, פנו למנהל המערכת בהקדם.`
  const html = wrap(`
    <p>${escapeHtml(name)}</p>
    <p>הסיסמה באתר "טוב לדעת" שונתה הרגע, וכל המכשירים נותקו.</p>
    <p>אם לא אתם שינתם אותה, פנו למנהל המערכת בהקדם.</p>`)
  return { subject: 'הסיסמה שונתה - טוב לדעת', text, html }
}
