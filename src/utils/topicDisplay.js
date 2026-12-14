// איחוד נושאים בתצוגה לתלמידה בלבד (קטגוריית ההכנה לסמינר).
// הנתונים לא משתנים: שאלות, תוצאות והתקדמות שמורות לפי שם הנושא המקורי, ומסך הניהול מציג את המבנה המקורי.
import { SUBJECT_CATALOG } from '../data/subjectCatalog.js'
import { GENERAL_EXAM_SUBJECT } from '../data/learningTracks.js'

const MERGED_GRADE = 'grade-8'
const OTHER_LABEL = 'שאלות כלליות'
const OTHER_LABEL_TAKEN = 'שאלות כלליות נוספות'

// הנושא החדש (עם תתי-הנושאים) ← הנושא הישן, ששמו הוא גם שם התצוגה של הנושא המאוחד
export const TOPIC_MERGES = {
  'תנך חדש': 'תנ"ך',
  'דינים חדש': 'דינים',
  'פרקי אבות חדש': 'פרקי אבות',
  'מעגל השנה חדש': 'מעגל השנה',
  'שבת חדש': 'שבת',
  'תפילה וברכות חדש': 'תפילה וברכות',
  'אינטליגנציה יהודית חדש': 'אינטליגנציה יהודית',
  'אינטליגנציה כללית חדש': 'אינטליגנציה כללית',
}

const PRIMARY_BY_OLD = new Map(Object.entries(TOPIC_MERGES).map(([primary, old]) => [old, primary]))

// החלוקה של מסך הנושאים, בסדר שהוגדר ע"י הלקוחה
const JEWISH_ORDER = ['תנ"ך', 'דינים', 'פרקי אבות', 'מעגל השנה', 'שבת', 'תפילה וברכות', 'אינטליגנציה יהודית']
// כותרות הקבוצות במסך הנושאים (גם במאגר הטקסטים הניתנים לעריכה)
export const GROUP_TITLES = { exam: 'מבחן מסכם', jewish: 'יהדות', general: 'אינטליגנציה כללית', more: 'נושאים נוספים' }
export const GENERAL_SECTIONS = [
  // בלי כותרת משנה, ולכן ראשון: מתחת לכותרת הקבוצה ולא מתחת ל"מתמטיקה"
  { key: 'general', title: null, names: ['אינטליגנציה כללית', 'השלמת צורות'] },
  { key: 'language', title: 'שפה', names: ['מילולי: אוצר מילים', 'מילולי: הבנת הנקרא', 'מילולי: השלמת משפטים', 'מילולי: הסקת מסקנות', 'אנגלית'] },
  { key: 'math', title: 'מתמטיקה', names: ['מתמטיקה: סדרות מספרים', 'מתמטיקה: שאלות מילוליות'] },
]

// שינוי שם לתצוגה בלבד: השאלות, התוצאות וההתקדמות נשארות בשם המקורי
const DISPLAY_NAMES = { 'השלמת סדרות': 'השלמת צורות' }

const isMergedGrade = grade => grade === MERGED_GRADE

export function displaySubject(grade, subject) {
  return (isMergedGrade(grade) && TOPIC_MERGES[subject]) || DISPLAY_NAMES[subject] || subject
}

function otherLabel(primary) {
  const catalog = SUBJECT_CATALOG[MERGED_GRADE].find(item => item.label === primary)
  return catalog?.levels.includes(OTHER_LABEL) ? OTHER_LABEL_TAKEN : OTHER_LABEL
}

// שם תת-הנושא לתצוגה: שאלות של הנושא הישן בלי תת-נושא מקבלות כותרת
export function displayLevel(grade, subject, level) {
  if (level) return level
  const primary = isMergedGrade(grade) ? PRIMARY_BY_OLD.get(subject) : null
  return primary ? otherLabel(primary) : level || null
}

export function displayTitle(grade, subject, level) {
  return [displaySubject(grade, subject), displayLevel(grade, subject, level)].filter(Boolean).join(' | ')
}

// הנושא שמסך תתי-הנושאים מציג: לנושא ישן שאוחד, הנושא החדש (אם הוא קיים)
export function primarySubject(grade, subject, tracks = []) {
  const primary = isMergedGrade(grade) ? PRIMARY_BY_OLD.get(subject) : null
  return primary && tracks.some(track => track.subject === primary) ? primary : subject
}

// המשבצות של נושא: תתי-הנושאים שלו, ואחריהם השאלות של הנושא הישן שאוחד לתוכו (אם יש כאלה).
// כל משבצת זוכרת את הנושא ותת-הנושא המקוריים, ולפיהם מתחילים תרגול ושומרים תוצאה
export function topicTiles({ grade, subject, tracks = [], questions = [] }) {
  const track = tracks.find(item => item.subject === subject)
  const own = (track?.levels || []).map(level => ({ key: `${subject}::${level}`, label: level, subject, level }))
  const old = isMergedGrade(grade) ? TOPIC_MERGES[subject] : null
  if (!old) return own

  const oldLevels = [...new Set(
    questions
      .filter(question => question.grade === grade && question.subject === old && question.activityType === 'practice')
      .map(question => question.level || null),
  )].sort((first, second) => (first ? 1 : 0) - (second ? 1 : 0))
  const taken = new Set(own.map(tile => tile.label))

  return [...own, ...oldLevels.map(level => {
    let label = level || otherLabel(subject)
    if (taken.has(label)) label = `${label} (נוספות)`
    taken.add(label)
    return { key: `${old}::${level || ''}`, label, subject: old, level }
  })]
}

// חלוקת כרטיסי הנושאים למסך בחירת הנושא. נושא שלא מופיע בחלוקה (למשל נושא שנוסף בניהול) לא נעלם
export function groupSubjectTracks(tracks) {
  const names = new Set(tracks.map(track => track.subject))
  // נושא ישן שאוחד לא מקבל כרטיס משלו כשהנושא החדש קיים
  const cards = tracks
    .filter(track => !(PRIMARY_BY_OLD.has(track.subject) && names.has(PRIMARY_BY_OLD.get(track.subject))))
    .map(track => ({ track, title: displaySubject(MERGED_GRADE, track.subject) }))
  const used = new Set()
  const take = order => order.flatMap(title => cards.filter(card => card.title === title && !used.has(card)).map(card => {
    used.add(card)
    return card
  }))

  const exam = take([GENERAL_EXAM_SUBJECT])
  const jewish = take(JEWISH_ORDER)
  const general = GENERAL_SECTIONS
    .map(section => ({ key: section.key, title: section.title, items: take(section.names) }))
    .filter(section => section.items.length > 0)
  const rest = cards.filter(card => !used.has(card))

  return [
    { key: 'jewish', title: GROUP_TITLES.jewish, sections: [{ key: 'jewish', title: null, items: jewish }] },
    { key: 'general', title: GROUP_TITLES.general, sections: general },
    { key: 'more', title: GROUP_TITLES.more, sections: [{ key: 'more', title: null, items: rest }] },
    // המבחן המסכם בתחתית, אחרי כל הנושאים
    { key: 'exam', title: GROUP_TITLES.exam, sections: [{ key: 'exam', title: null, items: exam }] },
  ].filter(group => group.sections.some(section => section.items.length > 0))
}
