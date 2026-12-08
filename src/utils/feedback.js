// משפטי משוב מתחלפים (בלשון רבים, כמו בשאר האתר). המשפט נקבע לפי מספר רץ,
// כך ששתי שאלות סמוכות לא מקבלות אותו משפט, ורענון המסך לא מחליף אותו.
export const CORRECT_PHRASES = [
  'נכון! כל הכבוד',
  'מצוין, ממשיכים כך',
  'יופי של תשובה',
  'בדיוק כך',
  'כל הכבוד, ידעתם',
  'נהדר! עוד צעד קדימה',
  'תשובה מדויקת',
  'יפה מאוד',
]

export const WRONG_PHRASES = [
  'לא בדיוק, אבל עכשיו כבר יודעים',
  'כמעט. בשאלה הבאה זה יצליח',
  'לא נורא, כך לומדים',
  'טעות היא חלק מהלימוד',
  'שווה לזכור לפעם הבאה',
  'ממשיכים לנסות',
]

export const SELF_KNOWN_PHRASES = ['יופי, ממשיכים', 'כל הכבוד, ידעתם', 'מצוין, הלאה']
export const SELF_UNKNOWN_PHRASES = ['לא נורא, זה עוד יגיע', 'טוב שבדקתם, עכשיו זה ברור יותר', 'חוזרים על זה ומצליחים']

export function feedbackPhrase({ isCorrect, isSelfCheck = false, index = 0 }) {
  const list = isSelfCheck
    ? (isCorrect ? SELF_KNOWN_PHRASES : SELF_UNKNOWN_PHRASES)
    : (isCorrect ? CORRECT_PHRASES : WRONG_PHRASES)
  return list[Math.abs(Math.trunc(index)) % list.length]
}

const SUMMARY_TITLES = [
  ['מושלם!', 'ציון מלא!'],
  ['כל הכבוד!', 'מצוין!'],
  ['יפה מאוד!', 'עבודה טובה!'],
  ['התחלה טובה', 'ממשיכים להתאמן'],
]
const SUMMARY_MESSAGES = [
  ['כל התשובות נכונות. איזה יופי של עבודה.', 'לא פספסתם אף שאלה. אפשר להמשיך לאתגר הבא.'],
  ['שליטה מצוינת בחומר. עוד קצת ומגיעים לציון מלא.', 'רוב החומר כבר יושב היטב. שווה לעבור על מה שנשאר.'],
  ['אתם בדרך הנכונה. עוד קצת תרגול ותגיעו למצוין.', 'חלק גדול כבר ברור. תרגול על הטעויות יסגור את הפער.'],
  ['כל תרגול מקרב להצלחה. אפשר לחזור על הטעויות עכשיו.', 'זה הזמן ללמוד מהטעויות ולנסות שוב. בפעם הבאה יהיה קל יותר.'],
]
const REVIEW_PERFECT = 'חזרתם על כל הטעויות ועכשיו הכול נכון. כל הכבוד על ההתמדה!'
const REVIEW_AGAIN = 'חזרה על טעויות היא הדרך הכי טובה ללמוד. אפשר לנסות שוב.'

// כל המשפטים, למאגר הטקסטים שהמנהל יכול לערוך. מוסיפים רק בסוף
export const ALL_PHRASES = [
  ...[...CORRECT_PHRASES, ...WRONG_PHRASES, ...SELF_KNOWN_PHRASES, ...SELF_UNKNOWN_PHRASES].map(text => ({ screen: 'quiz', text })),
  ...[...SUMMARY_TITLES.flat(), ...SUMMARY_MESSAGES.flat(), REVIEW_PERFECT, REVIEW_AGAIN].map(text => ({ screen: 'summary', text })),
]
export const phraseKey = text => ALL_PHRASES.findIndex(phrase => phrase.text === text)

// כותרת, כוכבים ומשפט סיום למסך הציון
export function summaryFeedback(percent, { isReview = false, index = 0 } = {}) {
  const tier = percent === 100 ? 0 : percent >= 80 ? 1 : percent >= 60 ? 2 : 3
  const titles = SUMMARY_TITLES[tier]
  const messages = SUMMARY_MESSAGES[tier]

  let message = messages[Math.abs(index) % messages.length]
  if (isReview) {
    message = percent === 100
      ? REVIEW_PERFECT
      : REVIEW_AGAIN
  }
  return { title: titles[Math.abs(index) % titles.length], message, stars: [3, 2, 1, 0][tier] }
}
