import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import FinanceTab from './FinanceTab'
import { api } from '../../utils/api'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), download: vi.fn() } }))
vi.mock('./PaymentReviews', () => ({ default: () => null }))

const report = {
  totals: { monthAgorot: 28500, monthCount: 2, yearAgorot: 50000, yearCount: 4, allAgorot: 90000, allCount: 7 },
  filtered: { count: 2, totalAgorot: 28500, averageAgorot: 14250, onlineCount: 1, onlineAgorot: 24000, manualCount: 1, manualAgorot: 4500 },
  expiring: [{ id: 'u1', name: 'רחל לוי', email: 'r@example.com', phone: '0501234567', status: 'active', until: '2026-12-10T00:00:00Z' }],
  pendingReviews: 0,
  truncated: false,
  payments: [
    { id: 'p1', userId: 'u1', at: '2026-12-01T10:00:00Z', name: 'רחל לוי', email: 'r@example.com', phone: '0501234567', planName: 'שנתי', amountAgorot: 24000, installments: 3, method: 'online', status: 'paid', transactionId: 'N-1', note: '' },
    { id: 'p2', userId: 'u2', at: '2026-12-02T10:00:00Z', name: 'דנה כהן', email: 'd@example.com', phone: '', planName: 'חודשי', amountAgorot: 4500, installments: 1, method: 'cash', status: 'paid', transactionId: '', note: 'שולם במזומן' },
  ],
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('לשונית כספים', () => {
  test('מציגה סיכומים, תשלומים ומנויים שעומדים לפוג', async () => {
    api.get.mockResolvedValue({ ok: true, data: report })
    render(<FinanceTab />)
    expect(await screen.findByText('דנה כהן')).toBeTruthy()
    expect(screen.getByText('החודש').nextSibling.textContent).toContain('285')
    expect(screen.getByText('N-1')).toBeTruthy()
    expect(screen.getByText('3 תשלומים')).toBeTruthy()
    expect(screen.getByText('שולם במזומן')).toBeTruthy()
    expect(screen.getByText(/מסתיימים בשבועיים הקרובים \(1\)/)).toBeTruthy()
    expect(api.get).toHaveBeenCalledWith('/admin/finance')
  })

  test('סינון לפי אמצעי תשלום ותאריך פונה לשרת עם הפרמטרים', async () => {
    api.get.mockResolvedValue({ ok: true, data: report })
    render(<FinanceTab />)
    await screen.findByText('דנה כהן')
    fireEvent.change(screen.getByLabelText('אמצעי תשלום'), { target: { value: 'online' } })
    fireEvent.change(screen.getByLabelText('מתאריך'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/admin/finance?method=online&from=2026-12-01'))
  })

  test('תאריכים בסדר הפוך מציגים הודעה ולא מאפשרים ייצוא', async () => {
    api.get.mockResolvedValue({ ok: true, data: report })
    render(<FinanceTab />)
    await screen.findByText('דנה כהן')
    fireEvent.change(screen.getByLabelText('מתאריך'), { target: { value: '2026-12-31' } })
    fireEvent.change(screen.getByLabelText('עד תאריך'), { target: { value: '2026-01-01' } })
    expect(screen.getByRole('alert').textContent).toContain('מאוחר')
    expect(screen.getByRole('button', { name: /ייצוא ל-Excel/ }).disabled).toBe(true)
  })

  test('שגיאה מהשרת מוצגת, וייצוא שנכשל מציג את ההודעה', async () => {
    api.get.mockResolvedValue({ ok: false, error: 'אין הרשאה' })
    render(<FinanceTab />)
    expect((await screen.findByRole('alert')).textContent).toBe('אין הרשאה')

    cleanup()
    api.get.mockResolvedValue({ ok: true, data: report })
    api.download.mockResolvedValue({ ok: false, error: 'שגיאה בשרת, נסו שוב' })
    render(<FinanceTab />)
    await screen.findByText('דנה כהן')
    fireEvent.click(screen.getByRole('button', { name: /ייצוא ל-Excel/ }))
    expect((await screen.findByRole('status')).textContent).toContain('שגיאה בשרת')
    expect(api.download).toHaveBeenCalledWith('/admin/finance/export')
  })
})
