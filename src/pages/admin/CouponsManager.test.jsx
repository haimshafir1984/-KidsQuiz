import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CouponsManager from './CouponsManager'
import { api } from '../../utils/api'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = name => fireEvent.click(screen.getByRole('button', { name }))
const plans = [{ id: 'p1', name: 'חודשיים', priceAgorot: 10000, durationDays: 60, active: true }]
const coupon = {
  id: 'c1', code: 'TOV2000', kind: 'free', durationDays: 60, maxUses: 20, uses: 1, active: true, expiresOn: null,
  redemptions: [{ name: 'דנה כהן', email: 'dana@example.com', at: '2026-12-14T10:00:00Z' }],
}

beforeEach(() => {
  api.get.mockImplementation(async url => ({ ok: true, data: url === '/admin/plans' ? { plans } : { coupons: [coupon] } }))
  api.post.mockResolvedValue({ ok: true, data: {} })
  api.patch.mockResolvedValue({ ok: true, data: {} })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('קודי קופון בניהול', () => {
  test('מוצגים הקוד, כמה נוצל ומי השתמשה, ואפשר להשבית', async () => {
    render(<CouponsManager />)
    expect(await screen.findByText('TOV2000')).toBeTruthy()
    expect(screen.getByText(/נוצל 1 מתוך 20/)).toBeTruthy()
    expect(screen.getByText(/dana@example.com/)).toBeTruthy()
    click('השבתה')
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/coupons/c1', { active: false }))
  })

  test('יצירת קוד כניסה חינם', async () => {
    render(<CouponsManager />)
    await screen.findByText('TOV2000')
    type('הקוד', 'summer1')
    type('מספר ימי גישה', '45')
    type('כמה תלמידות יוכלו להשתמש', '3')
    click('יצירת קוד')
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/coupons', { code: 'summer1', kind: 'free', durationDays: 45, maxUses: 3, expiresOn: null }))
  })

  test('יצירת קוד הנחה שולחת מסלול ומחיר באגורות', async () => {
    render(<CouponsManager />)
    await screen.findByText('TOV2000')
    type('הקוד', 'sale')
    type('מה הקוד נותן', 'price')
    type('לאיזה מסלול', 'p1')
    type('המחיר עם הקוד (בשקלים)', '50')
    type('כמה תלמידות יוכלו להשתמש', '1')
    type('תקף עד (לא חובה)', '2027-01-31')
    click('יצירת קוד')
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/coupons', { code: 'sale', kind: 'price', planId: 'p1', priceAgorot: 5000, maxUses: 1, expiresOn: '2027-01-31' }))
  })

  test('שדות חסרים לא נשלחים לשרת', async () => {
    render(<CouponsManager />)
    await screen.findByText('TOV2000')
    click('יצירת קוד')
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toContain('יש למלא')
  })
})
