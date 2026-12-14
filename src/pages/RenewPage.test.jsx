import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RenewPage from './RenewPage'
import { api } from '../utils/api'

const refreshUser = vi.fn()
vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../context/AppContext', () => ({
  useApp: () => ({ user: { subscription: { valid: false } }, userDisplayName: 'דנה', logout: vi.fn(), refreshUser }),
}))

const plan = { id: 'p1', name: 'חודשיים', priceAgorot: 10000, durationDays: 60, maxInstallments: 1, active: true }
let onlineEnabled = false

const open = async () => {
  render(<MemoryRouter><RenewPage /></MemoryRouter>)
  await screen.findAllByText('חודשיים')
}
const submit = code => {
  fireEvent.change(screen.getByLabelText('יש לך קוד? הקלידי אותו כאן'), { target: { value: code } })
  fireEvent.click(screen.getByRole('button', { name: 'אישור הקוד' }))
}

beforeEach(() => {
  api.get.mockImplementation(async () => ({ ok: true, data: { plans: [plan], payments: [], onlineEnabled } }))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  onlineEnabled = false
})

describe('קוד קופון במסך החידוש', () => {
  test('קוד חינם נשלח ופותח גישה', async () => {
    api.post.mockResolvedValue({ ok: true, data: { kind: 'free', durationDays: 60 } })
    await open()
    submit('tov2000')
    await waitFor(() => expect(refreshUser).toHaveBeenCalled())
    expect(api.post).toHaveBeenCalledWith('/billing/coupon', { code: 'tov2000' })
  })

  test('קוד שגוי: מוצגת הודעת השרת', async () => {
    api.post.mockResolvedValue({ ok: false, error: 'הקוד לא תקין או שאינו בתוקף' })
    await open()
    submit('nope')
    expect((await screen.findByRole('alert')).textContent).toContain('הקוד לא תקין')
    expect(refreshUser).not.toHaveBeenCalled()
  })

  test('קוד מחיר בלי תשלום באתר: מוצג המחיר והפניה למנהל', async () => {
    api.post.mockResolvedValue({ ok: true, data: { kind: 'price', code: 'SALE', plan: { ...plan, priceAgorot: 5000, originalPriceAgorot: 10000 } } })
    await open()
    submit('sale')
    const note = await screen.findByRole('status')
    expect(note.textContent).toContain('50')
    expect(note.textContent).toContain('מנהל')
  })

  test('קוד מחיר עם תשלום באתר: ההזמנה נשלחת עם הקוד', async () => {
    onlineEnabled = true
    api.post.mockImplementation(async url => url === '/billing/coupon'
      ? { ok: true, data: { kind: 'price', code: 'SALE', plan: { ...plan, priceAgorot: 5000, originalPriceAgorot: 10000 } } }
      : { ok: false, error: 'עצירה' })
    await open()
    submit('sale')
    await screen.findByRole('status')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'המשך לתשלום' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/billing/orders', { planId: 'p1', installments: 1, couponCode: 'SALE' }))
  })
})
