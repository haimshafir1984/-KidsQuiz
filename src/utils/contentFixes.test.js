import { describe, expect, test } from 'vitest'
import contentFixes from '../data/contentFixes'
import seedQuestions from '../data/seedQuestions'
import siteDefaults from '../data/siteDefaults'
import contentFixesRound2 from '../data/contentFixesRound2'
import contentFixesRound3 from '../data/contentFixesRound3'
import contentFixesRound5 from '../data/contentFixesRound5'
import { CONTENT_ROUNDS } from '../data/contentRounds'
import { applyContentFixes, applyContentRounds, pendingRounds, CONTENT_FIXES_VERSION } from './contentFixes'
import { evaluateQuestionAnswer } from './questionAnswers'
import { fuzzyMatch } from './fuzzyMatch'
import { groupDemoQuestions, normalizeSiteSettings, pickDemoQuestions } from './siteSettings'

const byId = new Map(seedQuestions.map(question => [question.id, question]))
const original = item => ({ id: item.id, grade: 'grade-8', subject: 'נושא', ...item.from })

// המצב הצפוי אחרי כל הסבבים: התיקונים מצטברים לפי הסדר, ושאלה שהוסרה בסבב כלשהו לא קיימת
const removedIds = new Set(CONTENT_ROUNDS.flatMap(round => round.fixes.removals.map(item => item.id)))
const expected = new Map()
CONTENT_ROUNDS.forEach(round => round.fixes.updates.forEach(item => expected.set(item.id, { ...expected.get(item.id), ...item.to })))

describe('תיקוני ההגהה', () => {
  test('המאגר שבקוד כבר מתוקן: כל ההסרות והתיקונים מכל הסבבים הוחלו', () => {
    expect(contentFixes.removals).toHaveLength(95)
    removedIds.forEach(id => expect(byId.has(id), id).toBe(false))
    expected.forEach((to, id) => {
      if (!removedIds.has(id)) expect(byId.get(id), id).toMatchObject(to)
    })
  })

  test('הסבב השני מתחיל מהנוסח שאחרי הסבב הראשון, ומוחל על מי שכבר קיבל את הראשון', () => {
    const afterFirst = contentFixesRound2.updates.map(original)
    const rounds = pendingRounds('proofreading-1')
    expect(rounds.map(round => round.version)).toEqual(['proofreading-2', 'proofreading-3', 'proofreading-4', 'similar-answers-5'])
    expect(applyContentRounds(afterFirst, rounds.slice(0, 1)).updated).toHaveLength(contentFixesRound2.updates.length)
    expect(pendingRounds(null)).toHaveLength(CONTENT_ROUNDS.length)
    expect(pendingRounds(CONTENT_FIXES_VERSION)).toHaveLength(0)
  })

  test('הסבב השלישי מוחל במלואו על מי שכבר קיבל את שני הראשונים', () => {
    const afterSecond = [...contentFixesRound3.updates, ...contentFixesRound3.removals].map(original)
    const result = applyContentRounds(afterSecond, pendingRounds('proofreading-2'))
    expect(result.updated).toHaveLength(contentFixesRound3.updates.length)
    expect(result.removed).toHaveLength(contentFixesRound3.removals.length)
  })

  test('סבב שלישי: שאלות הבחירה, "איפה זה כתוב" והתשובות לפי הלקוחה', () => {
    for (let n = 1; n <= 5; n += 1) {
      const question = byId.get(`jw-new-common-${n}`)
      expect(question.type).toBe('multiple')
      expect(question.options).toHaveLength(5)
      expect(question.options.filter(option => question.correct_answer.includes(option))).toHaveLength(1)
    }
    const adam = byId.get('jw-new-whereWritten-11')
    expect(adam.text).toBe('איזה ספר מתחיל במילים "אדם שת אנוש"?')
    expect(evaluateQuestionAnswer(adam, 'דברי הימים')).toBe(true)
    expect(evaluateQuestionAnswer(adam, 'בראשית')).toBe(false)
    expect(evaluateQuestionAnswer(adam, 'חומש בראשית')).toBe(false)
    expect(evaluateQuestionAnswer(byId.get('tanakh-new-where-4'), 'בתמנת חרס')).toBe(true)
    expect(byId.get('sh-new-special-3').correct_answer[0]).toBe('בשבת שלפני ראש חודש ניסן')
  })

  test('סבב רביעי: "איפה זה כתוב" בנוסח הלקוחה, ובלי קו נטוי בהר הכרמל', () => {
    ;[1, 5, 8].forEach(n => expect(byId.get(`jw-new-whereWritten-${n}`).text).toMatch(/^איזה ספר מתחיל במילים "/))
    // "ותשר דבורה" באמצע ספר שופטים, ולכן לא נוסחה כ"מתחיל במילים" עד להחלטה
    expect(byId.get('jw-new-whereWritten-10').text).toMatch(/^באיזה ספר או חיבור/)
    expect(evaluateQuestionAnswer(byId.get('jw-new-whereWritten-1'), 'רש"י')).toBe(true)
    expect(byId.get('jw-new-place-3').correct_answer).toEqual(['אליהו ונביאי הבעל. הורדת אש מהשמים'])
  })

  test('סבב חמישי: תשובות דומות מתקבלות גם אחרי כל הסבבים הקודמים', () => {
    expect(evaluateQuestionAnswer(byId.get(contentFixesRound5.updates[0].id), contentFixesRound5.updates[0].to.correct_answer.at(-1))).toBe(true)
    contentFixesRound5.updates.forEach(item => expect(byId.get(item.id)?.correct_answer, item.id).toEqual(item.to.correct_answer))
    // רק מוסיפים: התשובה המקורית נשארת ראשונה
    contentFixesRound5.updates.forEach(item => expect(item.to.correct_answer.slice(0, item.from.correct_answer.length)).toEqual(item.from.correct_answer))
  })

  test('סבב שני: נוסח השבתות קוצר, והתשובות שנוספו מתקבלות', () => {
    expect(byId.get('sh-new-special-2').text).toBe('מתי חלה שבת שקלים?')
    expect(evaluateQuestionAnswer(byId.get('sh-new-special-3'), 'בשבת שלפני ראש חודש ניסן')).toBe(true)
    expect(evaluateQuestionAnswer(byId.get('pr-new-where-1'), 'שירת הים')).toBe(true)
  })

  test('שאלה מקורית מתוקנת ומוסרת, והרצה שנייה לא משנה כלום', () => {
    const stored = [...contentFixes.updates, ...contentFixes.removals].map(original)
    const first = applyContentFixes(stored, contentFixes)
    expect(first.updated).toHaveLength(contentFixes.updates.length)
    expect(first.removed).toHaveLength(contentFixes.removals.length)
    const second = applyContentFixes(first.questions, contentFixes)
    expect(second.updated).toHaveLength(0)
    expect(second.removed).toHaveLength(0)
  })

  test('שאלה שנערכה בניהול לא נדרסת ולא מוסרת', () => {
    const edited = [contentFixes.updates[0], contentFixes.removals[0]].map(item => ({ ...original(item), text: 'נוסח שערך המנהל' }))
    const result = applyContentFixes(edited, contentFixes)
    expect(result.questions).toEqual(edited)
  })

  test('שדות שאינם חלק מהתיקון (כמו שיוכים נוספים) נשמרים', () => {
    const item = contentFixes.updates[0]
    const placements = [{ grade: 'grade-8', subject: 'א' }, { grade: 'grade-12', subject: 'ב' }]
    const [fixed] = applyContentFixes([{ ...original(item), placements, position: 7 }], contentFixes).questions
    expect(fixed.placements).toEqual(placements)
    expect(fixed.position).toBe(7)
  })

  test('כל תשובה ראשית בשאלה פתוחה שתוקנה מתקבלת', () => {
    contentFixes.updates.forEach(item => {
      const question = byId.get(item.id)
      // שאלה שהוסרה בסבב מאוחר לא נבדקת, ותשובה שסבב מאוחר צמצם נבדקת לפי המצב הסופי
      if (!question || question.type !== 'open') return
      question.correct_answer.forEach(answer => expect(evaluateQuestionAnswer(question, answer), `${question.text} ← ${answer}`).toBe(true))
    })
  })

  test('קיצורי תואר (ר\', רב) וברכת זיכרון לא פוסלים תשובה', () => {
    expect(fuzzyMatch("ר' ישראל סלנטר", ['ישראל סלנטר'])).toBe(true)
    expect(fuzzyMatch('רב ישראל סלנטר זצ"ל', ['ישראל סלנטר'])).toBe(true)
  })
})

describe('הגדרות האתר', () => {
  test('ברירת המחדל: רק ההכנה לסמינר גלויה, והתנסות של 2 נושאים, 2 תתי-נושאים ו-2 שאלות בכל אחד', () => {
    const settings = normalizeSiteSettings(null)
    expect(settings.hiddenGrades).toEqual(['grade-12', 'thinking-challenge'])
    const picked = pickDemoQuestions(seedQuestions, siteDefaults.demoQuestionIds)
    expect(picked).toHaveLength(siteDefaults.demoQuestionIds.length)
    const topics = groupDemoQuestions(picked)
    expect(topics).toHaveLength(2)
    topics.forEach(topic => {
      expect(topic.subtopics).toHaveLength(2)
      topic.subtopics.forEach(subtopic => expect(subtopic.questions).toHaveLength(2))
    })
  })

  test('אי אפשר להסתיר את כל הקטגוריות, ורשימה ריקה של שאלות נשמרת ריקה', () => {
    const settings = normalizeSiteSettings({ hiddenGrades: ['grade-8', 'grade-12', 'thinking-challenge'], demoQuestionIds: [] })
    expect(settings.hiddenGrades).not.toContain('grade-8')
    expect(settings.demoQuestionIds).toEqual([])
    expect(normalizeSiteSettings({ hiddenGrades: [] }).hiddenGrades).toEqual([])
  })
})
