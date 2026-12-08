// תוכן "הכנה לריאיון האישי": ברירת המחדל מהקוד, ובדיקת תקינות. משותף לאתר ולשרת (ייבוא יחסי עם סיומת .js)
import { INTERVIEW_NOTE, INTERVIEW_SECTIONS, INTERVIEW_TITLE } from '../data/interviewQuestions.js'

export const INTERVIEW_LIMITS = { title: 120, note: 300, sections: 30, sectionTitle: 120, questions: 80, question: 500 }

export const DEFAULT_INTERVIEW = {
  visible: true,
  title: INTERVIEW_TITLE,
  note: INTERVIEW_NOTE.join('\n'),
  sections: INTERVIEW_SECTIONS,
}

const clean = value => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '')

// מחזיר { content } נקי, או { error } להצגה למנהל. שאלות ריקות מושמטות
export function validateInterview(input) {
  if (!input || !Array.isArray(input.sections)) return { error: 'בקשה לא תקינה' }
  const title = clean(input.title)
  const note = clean(input.note)
  if (!title) return { error: 'חסרה כותרת לפרק' }
  if (title.length > INTERVIEW_LIMITS.title) return { error: 'כותרת הפרק ארוכה מדי' }
  if (note.length > INTERVIEW_LIMITS.note) return { error: 'כותרת המשנה ארוכה מדי' }
  if (input.sections.length === 0) return { error: 'צריך לפחות חלק אחד' }
  if (input.sections.length > INTERVIEW_LIMITS.sections) return { error: 'יותר מדי חלקים' }

  const sections = []
  for (const [index, section] of input.sections.entries()) {
    const name = clean(section?.title)
    if (!name) return { error: `חסר שם לחלק מספר ${index + 1}` }
    if (name.length > INTERVIEW_LIMITS.sectionTitle) return { error: `השם של חלק מספר ${index + 1} ארוך מדי` }
    const questions = (Array.isArray(section.questions) ? section.questions : []).map(clean).filter(Boolean)
    if (questions.length === 0) return { error: `בחלק "${name}" אין שאלות` }
    if (questions.length > INTERVIEW_LIMITS.questions) return { error: `בחלק "${name}" יש יותר מדי שאלות` }
    if (questions.some(question => question.length > INTERVIEW_LIMITS.question)) return { error: `בחלק "${name}" יש שאלה ארוכה מדי` }
    sections.push({ title: name, questions })
  }

  return { content: { visible: input.visible !== false, title, note, sections } }
}

// מה שנשמר, או ברירת המחדל אם לא נשמר דבר או שהנתון פגום
export const normalizeInterview = saved => (saved && validateInterview(saved).content) || DEFAULT_INTERVIEW
