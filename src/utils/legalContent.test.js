import { describe, expect, test } from 'vitest'
import { LEGAL_DEFAULTS } from '../data/legalDefaults'
import { legalBlocks, normalizeLegal, validateLegal } from './legalContent'

describe('דפים משפטיים', () => {
  test('ברירת המחדל תקינה כטיוטה', () => {
    expect(validateLegal(LEGAL_DEFAULTS).content).toEqual(LEGAL_DEFAULTS)
  })

  test('אי אפשר לסמן כסופי כשנשארו פרטים להשלמה', () => {
    expect(validateLegal({ ...LEGAL_DEFAULTS, draft: false }).error).toContain('סוגריים')
    expect(validateLegal({ ...LEGAL_DEFAULTS, draft: false, operator: 'עמותה', contact: 'a@b.co' }).content.draft).toBe(false)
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
