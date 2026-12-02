import { describe, expect, test } from 'vitest'
import {
  fillText,
  MAX_TEXT_LENGTH,
  normalizeTextOverrides,
  placeholdersOf,
  splitTemplate,
  validateTextOverride,
} from './siteTexts'

describe('תבניות טקסט', () => {
  test('שמות המשתנים בנוסח, פעם אחת כל אחד, לפי סדר ההופעה', () => {
    expect(placeholdersOf('נענו {done} מתוך {total}, {done}')).toEqual(['done', 'total'])
    expect(placeholdersOf('בלי משתנים')).toEqual([])
  })

  test('פירוק לטקסט ולמשתנים לפי הסדר', () => {
    expect(splitTemplate('ל{terms} ול{privacy}.')).toEqual([
      { type: 'text', value: 'ל' },
      { type: 'slot', name: 'terms' },
      { type: 'text', value: ' ול' },
      { type: 'slot', name: 'privacy' },
      { type: 'text', value: '.' },
    ])
  })

  test('מילוי משתנים, ומשתנה חסר נשאר כפי שהוא', () => {
    expect(fillText('{count} שאלות', { count: 3 })).toBe('3 שאלות')
    expect(fillText('{count} שאלות', {})).toBe('{count} שאלות')
    expect(fillText('בלי משתנים')).toBe('בלי משתנים')
  })
})

describe('אימות טקסט שהמנהל כתב', () => {
  const original = 'נענו {done} מתוך {total} שאלות'

  test('רווחים ושורות חדשות מצטמצמים לרווח אחד, ובקצוות מוסרים', () => {
    expect(validateTextOverride('כותרת', '  שלום \n\n  עולם  ')).toEqual({ ok: true, text: 'שלום עולם' })
  })

  test('תווי בקרה מוסרים', () => {
    expect(validateTextOverride('כותרת', 'שלום\u0000 עולם\u0007')).toEqual({ ok: true, text: 'שלום עולם' })
  })

  test('טקסט ריק או שאינו מחרוזת נדחה', () => {
    for (const input of ['', '   \n ', null, undefined, 5, {}]) {
      expect(validateTextOverride('כותרת', input).ok).toBe(false)
    }
  })

  test('300 תווים מתקבלים ו-301 נדחים', () => {
    expect(validateTextOverride('כותרת', 'א'.repeat(MAX_TEXT_LENGTH)).ok).toBe(true)
    const tooLong = validateTextOverride('כותרת', 'א'.repeat(MAX_TEXT_LENGTH + 1))
    expect(tooLong.ok).toBe(false)
    expect(tooLong.error).toContain('300')
  })

  test('משתנה שלא קיים בנוסח המקורי נדחה, והשמטת משתנה מותרת', () => {
    const foreign = validateTextOverride(original, 'נענו {done} מתוך {other}')
    expect(foreign.ok).toBe(false)
    expect(foreign.error).toContain('{other}')
    expect(validateTextOverride(original, 'נענו {done} שאלות')).toEqual({ ok: true, text: 'נענו {done} שאלות' })
  })
})

describe('נירמול הטקסטים השמורים', () => {
  const defaults = { 'a.one': 'ראשון', 'a.two': 'שני {count}' }

  test('נשארים רק מזהים מוכרים, תקינים ושונים מברירת המחדל', () => {
    expect(normalizeTextOverrides({
      'a.one': ' חדש ',
      'a.two': 'שני {count}',
      'a.three': 'לא קיים',
    }, defaults)).toEqual({ 'a.one': 'חדש' })
  })

  test('ערך לא תקין מושמט', () => {
    expect(normalizeTextOverrides({ 'a.one': '', 'a.two': 'שני {x}' }, defaults)).toEqual({})
  })

  test('קלט שאינו אובייקט מחזיר אובייקט ריק', () => {
    for (const input of [null, undefined, 'text', 7, ['a.one']]) {
      expect(normalizeTextOverrides(input, defaults)).toEqual({})
    }
  })
})
