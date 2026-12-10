// סידור שאלות מיובאות: כותרות משנה וקידומות. בלי תוכן שאלות, כדי שאפשר לייבא אותו גם באתר המקוון
import { normalizeSubjectName } from '../data/subjectCatalog.js'

const HEADER_ONLY_TEXTS = new Set([
  'באיזה חודש?',
  'של איזה חודש המזלות האלה?',
  'המשיכי את הציטוט: המשיכי את הציטוט',
  'מי התפלל?',
  'מאיזו תפילה נלקח הציטוט',
  'על מה מברכים קודם: על מה מברכים קודם?',
  'מי חיבר את הספרים האלה?',
  'מה משותף ל: מה משותף ל:?',
])

const SUBJECT_HEADER_CONFIG = {
  'מעגל השנה': {
    headers: {
      'באיזה חודש?': 'באיזה חודש',
      'של איזה חודש המזלות האלה?': 'של איזה חודש המזלות האלה',
    },
  },
  'שבת': {
    headers: {
      'המשיכי את הציטוט: המשיכי את הציטוט': 'המשיכי את הציטוט',
    },
    prefix: 'המשיכי את הציטוט: ',
  },
  'תפילה וברכות': {
    headers: {
      'מי התפלל?': 'מי התפלל',
      'מאיזו תפילה נלקח הציטוט': 'מאיזו תפילה נלקח הציטוט',
    },
  },
  'דינים': {
    headers: {
      'על מה מברכים קודם: על מה מברכים קודם?': 'על מה מברכים קודם',
    },
    prefix: 'על מה מברכים קודם: ',
  },
  'אינטליגנציה יהודית': {
    headers: {
      'מי חיבר את הספרים האלה?': 'מי חיבר את הספרים האלה',
    },
  },
  'אינטליגנציה כללית': {
    headers: {
      'מה משותף ל: מה משותף ל:?': 'מה משותף ל',
    },
    prefix: 'מה משותף ל: ',
  },
}

const SUBJECT_PREFIX_GROUPS = {
  'תנ"ך': [
    { prefix: 'מה הקשר בין ', title: 'מה הקשר בין' },
    { prefix: 'איזה חומש נקרא ', title: 'איזה חומש נקרא' },
  ],
}

function ensureQuestionMark(text) {
  if (!text) return text
  return /[?!…]$/.test(text) ? text : `${text}?`
}

function stripPrefix(text, prefix) {
  if (!text?.startsWith(prefix)) return text
  return text.slice(prefix.length).trim()
}

export function normalizeImportedQuestionStructure(items) {
  const activeHeaders = new Map()

  return items.flatMap(question => {
    const subject = normalizeSubjectName(question.subject)
    const text = question.text?.trim() || ''
    const headerConfig = SUBJECT_HEADER_CONFIG[subject]

    if (HEADER_ONLY_TEXTS.has(text)) {
      if (headerConfig?.headers?.[text]) {
        activeHeaders.set(subject, headerConfig.headers[text])
      }
      return []
    }

    let nextQuestion = { ...question, subject }

    const prefixRule = SUBJECT_PREFIX_GROUPS[subject]?.find(rule => text.startsWith(rule.prefix))
    if (prefixRule) {
      nextQuestion = {
        ...nextQuestion,
        groupTitle: prefixRule.title,
        text: ensureQuestionMark(stripPrefix(text, prefixRule.prefix)),
      }
      return [nextQuestion]
    }

    const activeHeader = activeHeaders.get(subject)
    if (activeHeader) {
      const prefix = headerConfig?.prefix
      const trimmedText = prefix ? stripPrefix(text, prefix) : text
      nextQuestion = {
        ...nextQuestion,
        groupTitle: activeHeader,
        text: ensureQuestionMark(trimmedText),
      }
    }

    return [nextQuestion]
  })
}
