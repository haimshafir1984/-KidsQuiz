// פיצול שאלת הבנת הנקרא לקטע קריאה ולשאלה עצמה, כדי להציג כל חלק בגופן שמתאים לו.
// הנתונים לא משתנים: הקטע והשאלה נשמרים יחד בשדה text.
const PASSAGE_MIN_LENGTH = 150
export const LONG_QUESTION_LENGTH = 220

// שורה בלי אותיות בעברית (סדרת מספרים, משפט באנגלית) נקראת משמאל לימין.
// העטיפה בתווי בידוד משפיעה על התצוגה בלבד
export function isolateLtr(text = '') {
  return String(text)
    .split('\n')
    .map(line => (/[\u0590-\u05FF]/.test(line) || !/[A-Za-z0-9¼½¾]/.test(line) ? line : `\u2066${line.trim()}\u2069`))
    .join('\n')
}

export function splitPassage(text = '') {
  const full = String(text).replace(/\r\n/g, '\n').trim()
  const parts = full.split(/\n\s*\n/)
  const body = parts.slice(0, -1)
  if (body.join('\n\n').length < PASSAGE_MIN_LENGTH) return { title: '', passage: '', question: full }

  const question = parts[parts.length - 1].replace(/^שאלה\s*:\s*/, '')
  // שורה ראשונה קצרה לפני הקטע היא הכותרת שלו
  const hasTitle = body.length > 1 && body[0].length <= 80
  return {
    title: hasTitle ? body[0] : '',
    passage: (hasTitle ? body.slice(1) : body).join('\n\n'),
    question,
  }
}
