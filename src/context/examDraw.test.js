import { describe, expect, test } from 'vitest'
import { drawExamQuestions, GENERAL_EXAM_QUESTION_COUNT } from './appHelpers'
import { countContent } from '../utils/siteSettings'
import { BASE_VISIBLE_TRACKS } from '../data/learningTracks'

const pool = count => Array.from({ length: count }, (_, index) => ({ id: `q${index}` }))
const keepOrder = list => [...list]

describe('מבחן כללי', () => {
  test('20 שאלות, כך שכל שאלה שווה 5 נקודות', () => {
    expect(GENERAL_EXAM_QUESTION_COUNT).toBe(20)
    expect(drawExamQuestions(pool(100), [], keepOrder)).toHaveLength(20)
  })

  test('מבחן נוסף מגריל שאלות שלא היו בקודם', () => {
    const first = drawExamQuestions(pool(100), [], keepOrder)
    const second = drawExamQuestions(pool(100), first.map(question => question.id), keepOrder)
    expect(second.filter(question => first.includes(question))).toHaveLength(0)
    expect(second.map(question => question.id)).not.toContain('q0')
  })

  test('כשאין מספיק שאלות חדשות, משלימים מהקודמות בלי כפילויות', () => {
    const used = pool(25).slice(0, 20).map(question => question.id)
    const drawn = drawExamQuestions(pool(25), used, keepOrder)
    expect(drawn).toHaveLength(20)
    expect(new Set(drawn.map(question => question.id)).size).toBe(20)
    expect(drawn.slice(0, 5).map(question => question.id)).toEqual(['q20', 'q21', 'q22', 'q23', 'q24'])
  })
})

describe('מספרי עמוד הפתיחה ושאלון הולנד', () => {
  test('נספרות רק קטגוריות מוצגות, ושאלה בכמה מקומות נספרת פעם אחת', () => {
    const questions = [
      { grade: 'grade-8', subject: 'א' },
      { grade: 'grade-8', subject: 'א', placements: [{ grade: 'grade-8', subject: 'א' }, { grade: 'grade-8', subject: 'ב' }] },
      { grade: 'grade-12', subject: 'מוסתר' },
      { grade: 'grade-12', subject: 'ג', placements: [{ grade: 'grade-12', subject: 'ג' }, { grade: 'grade-8', subject: 'ב' }] },
    ]
    expect(countContent(questions, ['grade-12'])).toEqual({ questions: 3, topics: 2 })
  })

  test('שאלון הולנד לא מופיע באף קטגוריה', () => {
    Object.values(BASE_VISIBLE_TRACKS).forEach(tracks => expect(tracks.map(track => track.subject)).not.toContain('שאלון הולנד'))
  })
})
