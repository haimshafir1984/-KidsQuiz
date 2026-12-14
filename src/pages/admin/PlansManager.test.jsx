import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import PlansManager from './PlansManager'
import { api } from '../../utils/api'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))

const plan = { id: 'p1', name: 'שנה בטעות', priceAgorot: 10000, durationDays: 365, maxInstallments: 1, active: true }
const click = name => fireEvent.click(screen.getByRole('button', { name }))
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const open = async () => {
  render(<PlansManager />)
  await screen.findByText(/שנה בטעות/)
}

beforeEach(() => {
  api.get.mockResolvedValue({ ok: true, data: { plans: [plan] } })
  api.patch.mockResolvedValue({ ok: true, data: {} })
  api.delete.mockResolvedValue({ ok: true, data: {} })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('עריכה ומחיקה של מסלול', () => {
  test('עריכה פותחת את הערכים הקיימים ושומרת את החדשים', async () => {
    await open()
    click('עריכה')
    expect(screen.getByLabelText('שם המסלול בעריכה').value).toBe('שנה בטעות')
    expect(screen.getByLabelText('מחיר בעריכה').value).toBe('100')
    type('שם המסלול בעריכה', 'חודשיים')
    type('מספר ימים בעריכה', '60')
    click('שמירה')
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/plans/p1', { name: 'חודשיים', priceAgorot: 10000, durationDays: 60 }))
  })

  test('ערך לא תקין בעריכה לא נשלח', async () => {
    await open()
    click('עריכה')
    type('מספר ימים בעריכה', '0')
    click('שמירה')
    expect(api.patch).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toContain('יש למלא')
  })

  test('מחיקה רק אחרי אישור', async () => {
    await open()
    click('מחיקה')
    expect(api.delete).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'מחיקת המסלול' }))
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/admin/plans/p1'))
  })

  test('כשהשרת מסרב למחוק, ההודעה שלו מוצגת', async () => {
    api.delete.mockResolvedValue({ ok: false, error: 'יש למסלול הזה קוד הנחה שכבר נוצל' })
    await open()
    click('מחיקה')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'מחיקת המסלול' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('קוד הנחה'))
  })
})
