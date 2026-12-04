import { describe, expect, test } from 'vitest'
import { feedbackPhrase, summaryFeedback } from './feedback'

describe('משפטי משוב', () => {
  test('שאלות סמוכות מקבלות משפטים שונים', () => {
    for (const isCorrect of [true, false]) {
      expect(feedbackPhrase({ isCorrect, index: 3 })).not.toBe(feedbackPhrase({ isCorrect, index: 4 }))
    }
  })
  test('כוכבים לפי הציון', () => {
    expect([100, 80, 60, 20].map(percent => summaryFeedback(percent).stars)).toEqual([3, 2, 1, 0])
  })
})
