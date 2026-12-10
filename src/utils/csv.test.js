import { describe, expect, test } from 'vitest'
import { csvCell } from './csv'

describe('תא CSV', () => {
  test('ערך שנראה כמו נוסחה מנוטרל', () => {
    for (const value of ['=HYPERLINK("http://x")', '+1+1', '-2', '@SUM(A1)', '\t=1']) {
      expect(csvCell(value).startsWith(`"'`)).toBe(true)
    }
  })

  test('טקסט רגיל נשאר כמו שהוא, ומרכאות מוכפלות', () => {
    expect(csvCell('בני ברק')).toBe('"בני ברק"')
    expect(csvCell('תנ"ך')).toBe('"תנ""ך"')
    expect(csvCell(null)).toBe('""')
  })
})
