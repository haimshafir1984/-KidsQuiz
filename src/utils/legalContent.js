// תוכן הדפים המשפטיים: בדיקת תקינות ופירוק לפסקאות. משותף לאתר ולשרת (ייבוא יחסי עם סיומת .js)
import { LEGAL_DEFAULTS } from '../data/legalDefaults.js'

export const LEGAL_PAGE_LABELS = { terms: 'תנאי שימוש', privacy: 'מדיניות פרטיות', accessibility: 'הצהרת נגישות' }
export const LEGAL_LIMITS = { title: 120, body: 20000, operator: 160, contact: 160 }

const clean = value => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '')
const PLACEHOLDER = /\[[^\]]+\]/

// מחזיר { content } נקי, או { error } להצגה למנהל
export function validateLegal(input) {
  if (!input || typeof input.pages !== 'object' || !input.pages) return { error: 'בקשה לא תקינה' }
  const operator = clean(input.operator)
  const contact = clean(input.contact)
  if (!operator) return { error: 'חסר שם הגוף המפעיל' }
  if (!contact) return { error: 'חסרה כתובת לפניות' }
  if (operator.length > LEGAL_LIMITS.operator || contact.length > LEGAL_LIMITS.contact) return { error: 'שם המפעיל או כתובת הפניות ארוכים מדי' }

  const pages = {}
  for (const [key, label] of Object.entries(LEGAL_PAGE_LABELS)) {
    const title = clean(input.pages[key]?.title)
    const body = clean(input.pages[key]?.body)
    if (!title || !body) return { error: `בדף "${label}" חסרים כותרת או תוכן` }
    if (title.length > LEGAL_LIMITS.title || body.length > LEGAL_LIMITS.body) return { error: `הדף "${label}" ארוך מדי` }
    pages[key] = { title, body }
  }

  const draft = input.draft !== false
  // נוסח סופי לא יכול לכלול פרטים בסוגריים מרובעים שעוד לא הושלמו
  if (!draft && [operator, contact, ...Object.values(pages).map(page => page.body)].some(text => PLACEHOLDER.test(text))) {
    return { error: 'עדיין יש פרטים בסוגריים מרובעים [ ] להשלמה. השלימו אותם, או השאירו את הדפים כטיוטה' }
  }
  return { content: { draft, operator, contact, pages } }
}

export const normalizeLegal = saved => (saved && validateLegal(saved).content) || LEGAL_DEFAULTS

// גוף הדף כרשימת כותרות ופסקאות, אחרי הצבת שם המפעיל וכתובת הפניות
export function legalBlocks(body, { operator, contact }) {
  return String(body)
    .replaceAll('{operator}', () => operator)
    .replaceAll('{contact}', () => contact)
    .split(/\n\s*\n/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => (block.startsWith('## ') ? { heading: true, text: block.slice(3).trim() } : { heading: false, text: block }))
}
