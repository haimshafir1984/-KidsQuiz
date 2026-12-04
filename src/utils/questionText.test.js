import { describe, expect, test } from 'vitest'
import { splitPassage } from './questionText'

const passage = 'מילה '.repeat(40).trim()

describe('splitPassage', () => {
  test('מפריד כותרת, קטע ושאלה', () => {
    expect(splitPassage(`קטע 1: כותרת\n\n${passage}\n\nשאלה: מה המטרה?`))
      .toEqual({ title: 'קטע 1: כותרת', passage, question: 'מה המטרה?' })
  })
  test('שאלה רגילה, גם עם שורה ריקה, נשארת שלמה', () => {
    expect(splitPassage('השלימו:\n\nמה חסר?').passage).toBe('')
    expect(splitPassage('מה חסר?').question).toBe('מה חסר?')
  })
})
