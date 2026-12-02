// טקסטים שהמנהל יכול לערוך: אימות ותבניות. משמש את הדפדפן ואת השרת.
// בקובץ הזה ובשרשרת הייבוא שלו ייבוא יחסי חייב סיומת .js (השרת טוען אותו ישירות)

export const MAX_TEXT_LENGTH = 300

const SLOT = /\{([A-Za-z][A-Za-z0-9_]*)\}/g

// שמות המשתנים שבנוסח, כמו {count}, פעם אחת כל אחד לפי סדר ההופעה
export function placeholdersOf(template) {
  return [...new Set([...String(template).matchAll(SLOT)].map(match => match[1]))]
}

// הנוסח כרצף של טקסט ומשתנים, כדי שאפשר יהיה להציב במשתנה גם אלמנט (למשל קישור)
export function splitTemplate(template) {
  const source = String(template)
  const parts = []
  let last = 0
  for (const match of source.matchAll(SLOT)) {
    if (match.index > last) parts.push({ type: 'text', value: source.slice(last, match.index) })
    parts.push({ type: 'slot', name: match[1] })
    last = match.index + match[0].length
  }
  if (last < source.length) parts.push({ type: 'text', value: source.slice(last) })
  return parts
}

// משתנה שלא נמסר נשאר כפי שהוא, כדי שהחסר יהיה נראה לעין
export function fillText(template, values = {}) {
  return String(template).replace(SLOT, (whole, name) => (
    Object.hasOwn(values, name) && values[name] != null ? String(values[name]) : whole
  ))
}

export function validateTextOverride(defaultText, input) {
  if (typeof input !== 'string') return { ok: false, error: 'הטקסט חייב להיות מחרוזת' }
  // שורות חדשות ורווחים כפולים הופכים לרווח אחד; תווי בקרה מוסרים
  const text = [...input.replace(/\s+/g, ' ')]
    .filter(char => char.charCodeAt(0) > 31 && char.charCodeAt(0) !== 127)
    .join('')
    .replace(/ {2,}/g, ' ')
    .trim()
  if (!text) return { ok: false, error: 'הטקסט ריק. כדי לחזור לנוסח המקורי יש להשתמש בחזרה לנוסח המקורי' }
  if (text.length > MAX_TEXT_LENGTH) return { ok: false, error: `הטקסט ארוך מדי (עד ${MAX_TEXT_LENGTH} תווים)` }

  const allowed = placeholdersOf(defaultText)
  const foreign = placeholdersOf(text).filter(name => !allowed.includes(name))
  if (foreign.length > 0) {
    return { ok: false, error: `המשתנה {${foreign[0]}} לא קיים בנוסח המקורי` }
  }
  return { ok: true, text }
}

// מהאחסון נשארים רק מזהים מוכרים עם טקסט תקין ושונה מברירת המחדל
export function normalizeTextOverrides(input, defaults) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const result = {}
  for (const [id, value] of Object.entries(input)) {
    if (!Object.hasOwn(defaults, id)) continue
    const checked = validateTextOverride(defaults[id], value)
    if (checked.ok && checked.text !== defaults[id]) result[id] = checked.text
  }
  return result
}
