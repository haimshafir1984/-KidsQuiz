import { describe, expect, test } from 'vitest'
import { LEGAL_DEFAULTS } from '../data/legalDefaults'
import { legalBlocks, normalizeLegal, validateLegal } from './legalContent'

describe('דפים משפטיים', () => {
  test('ברירת המחדל תקינה', () => {
    expect(validateLegal(LEGAL_DEFAULTS).content).toEqual(LEGAL_DEFAULTS)
  })

  test('אי אפשר לסמן כסופי כשנשארו פרטים להשלמה', () => {
    const unfinished = { ...LEGAL_DEFAULTS, draft: false, operator: '[שם המפעיל]' }
    expect(validateLegal(unfinished).error).toContain('סוגריים')
    expect(validateLegal({ ...unfinished, draft: true }).content.draft).toBe(true)
  })

  test('כותרות, פסקאות והצבת שם המפעיל', () => {
    expect(legalBlocks('## כותרת\n\nפנו אל {contact}.', { operator: '', contact: 'a@b.co' })).toEqual([
      { heading: true, text: 'כותרת' },
      { heading: false, text: 'פנו אל a@b.co.' },
    ])
  })

  test('נתון פגום חוזר לברירת המחדל', () => {
    expect(normalizeLegal({ pages: {} })).toBe(LEGAL_DEFAULTS)
  })
})
