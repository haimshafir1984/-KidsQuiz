// עמודי נחיתה ציבוריים לקידום (SEO). כל הנוסחים כאן, כדי שקל לתקן אותם במקום אחד.
// הנוסחים הם טיוטה עד לאישור הלקוחה. sampleIds = מזהי שאלות מהמאגר שבקוד, שמוצגות בחינם לדוגמה.
// עמוד חדש: להוסיף כאן, ב-public/sitemap.xml ובקישורים של WelcomePage.
// בקובץ הזה ובשרשרת הייבוא שלו ייבוא יחסי חייב סיומת .js
import { LAWS_NEW_LEVEL_LIST } from './lawsNewQuestions.js'
import { TANAKH_NEW_LEVEL_LIST } from './tanakhNewQuestions.js'

export const LANDING_PAGES = [
  {
    slug: 'hachana-leseminar',
    title: 'הכנה למבחני כניסה לסמינרים | טוב לדעת - נעמי פרבשטיין',
    description: 'נעמי פרבשטיין, הכנה למבחני כניסה לסמינרים: תרגול אונליין לקראת מבחן הכניסה לסמינר ביהדות, שפה, מתמטיקה ואינטליגנציה כללית. שאלות לדוגמה עם תשובות.',
    heading: 'הכנה למבחני כניסה לסמינרים',
    linkLabel: 'הכנה למבחני כניסה לסמינרים',
    intro: [
      '״טוב לדעת״ של נעמי פרבשטיין היא מערכת תרגול אונליין להכנה לסמינר. מתרגלים בבית, בקצב אישי, ומקבלים משוב מידי על כל תשובה.',
      'ההכנה למבחן הכניסה לסמינר כוללת תרגול לפי נושאים וגם מבחן כללי מתוזמן, כדי להגיע למבחן רגועה ומוכנה.',
    ],
    topicsTitle: 'מה מתרגלים לקראת מבחן הכניסה לסמינר',
    topics: [
      'יהדות: תנ״ך, דינים, שבת, תפילה וברכות, מעגל השנה ופרקי אבות',
      'אינטליגנציה כללית ואינטליגנציה יהודית',
      'שפה: אוצר מילים, הבנת הנקרא והשלמת משפטים',
      'מתמטיקה וסדרות',
    ],
    sampleIds: ['tanakh-new-who-1', 'law-new-blessing-4', 'gi-new-common-5', 'tanakh-new-number-1', 'gi-new-common-4'],
  },
  {
    slug: 'dinim-leseminar',
    title: 'שאלות בדינים למבחן כניסה לסמינר | טוב לדעת - נעמי פרבשטיין',
    description: 'תרגול דינים להכנה למבחני כניסה לסמינרים: ברכות, דיני קדימה ומושגים. שאלות לדוגמה עם תשובות מתוך ״טוב לדעת״ של נעמי פרבשטיין.',
    heading: 'דינים: הכנה למבחן הכניסה לסמינר',
    linkLabel: 'שאלות בדינים למבחן לסמינר',
    intro: [
      'בדינים חשוב לא רק לזכור את ההלכה אלא גם לדעת ליישם אותה: איזו ברכה מברכים, ומה מברכים קודם.',
      'ב״טוב לדעת״, הכנה למבחני כניסה לסמינרים של נעמי פרבשטיין, מתרגלים דינים בשאלות קצרות עם משוב מידי.',
    ],
    topicsTitle: 'תתי-הנושאים בדינים',
    topics: LAWS_NEW_LEVEL_LIST,
    sampleIds: ['law-new-blessing-2', 'law-new-blessing-4', 'law-new-blessing-6', 'law-new-first-2', 'law-new-first-4'],
  },
  {
    slug: 'tanach-leseminar',
    title: 'שאלות בתנ״ך למבחן כניסה לסמינר | טוב לדעת - נעמי פרבשטיין',
    description: 'תרגול תנ״ך להכנה למבחני כניסה לסמינרים: מי אמר למי, איפה, מתי ומה הקשר. שאלות לדוגמה עם תשובות מתוך ״טוב לדעת״ של נעמי פרבשטיין.',
    heading: 'תנ״ך: הכנה למבחן הכניסה לסמינר',
    linkLabel: 'שאלות בתנ״ך למבחן לסמינר',
    intro: [
      'ידע בתנ״ך הוא חלק מרכזי בהכנה לסמינר: דמויות, מקומות, מספרים, ציטוטים והקשרים ביניהם.',
      'ב״טוב לדעת״, הכנה למבחני כניסה לסמינרים של נעמי פרבשטיין, התנ״ך מחולק לתתי-נושאים קצרים, כך שקל לראות מה כבר יודעים ועל מה לחזור.',
    ],
    topicsTitle: 'תתי-הנושאים בתנ״ך',
    topics: TANAKH_NEW_LEVEL_LIST,
    sampleIds: ['tanakh-new-who-1', 'tanakh-new-who-5', 'tanakh-new-number-1', 'tanakh-new-animals-2', 'tanakh-new-where-6', 'tanakh-new-relation-4'],
  },
]

// טקסטים משותפים לכל עמודי הנחיתה
export const LANDING_COMMON = {
  'landing.cta.register': 'יצירת חשבון חדש',
  'landing.cta.continue': 'להמשך תרגול: הרשמה',
  'landing.samples.title': 'שאלות לדוגמה',
  'landing.samples.answer': 'הצגת התשובה',
  'landing.more.title': 'עוד בהכנה לסמינר',
  'landing.more.login': 'כניסה לחשבון',
}

// הטקסטים שהמנהל יכול לערוך. כותרת הדפדפן והתיאור לגוגל נשארים כאן בקוד, כי סורקים קוראים אותם בלי להריץ קוד
export const LANDING_TEXTS = {
  ...LANDING_COMMON,
  ...Object.fromEntries(LANDING_PAGES.flatMap(page => [
    [`landing.${page.slug}.heading`, page.heading],
    ...page.intro.map((text, index) => [`landing.${page.slug}.intro${index + 1}`, text]),
    [`landing.${page.slug}.topicsTitle`, page.topicsTitle],
  ])),
}

