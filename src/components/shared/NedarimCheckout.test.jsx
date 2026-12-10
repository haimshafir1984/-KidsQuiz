import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import NedarimCheckout, { installmentOptions, NEDARIM_ORIGIN } from './NedarimCheckout'
import { api } from '../../utils/api'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const plans = [{ id: 'p1', name: 'חודשיים', priceAgorot: 12000, durationDays: 60, maxInstallments: 3 }]

async function openFrame() {
  api.post.mockResolvedValue({ ok: true, data: { paymentId: 'pay-1', transactionId: '555', key: 'k1' } })
  const onPaid = vi.fn()
  render(<NedarimCheckout plans={plans} onPaid={onPaid} />, { wrapper: MemoryRouter })
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'המשך לתשלום' }))
  const frame = await screen.findByTitle('טופס תשלום של נדרים פלוס')
  const posted = vi.spyOn(frame.contentWindow, 'postMessage').mockImplementation(() => {})
  return { frame, posted, onPaid }
}

const send = (data, origin, source) => act(async () => {
  window.dispatchEvent(new MessageEvent('message', { data, origin, source }))
})

describe('תשלום בנדרים פלוס', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(cleanup)

  test('מספר התשלומים מוגבל לפי המסלול ולפי מינימום לתשלום', () => {
    expect(installmentOptions({ priceAgorot: 12000, maxInstallments: 3 })).toEqual([1, 2, 3])
    expect(installmentOptions({ priceAgorot: 1000, maxInstallments: 12 })).toEqual([1, 2])
    expect(installmentOptions({ priceAgorot: 12000 })).toEqual([1])
  })

  test('בלי אישור הרוכש לא נפתחת עסקה', () => {
    render(<NedarimCheckout plans={plans} />, { wrapper: MemoryRouter })
    fireEvent.click(screen.getByRole('button', { name: 'המשך לתשלום' }))
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('יש לסמן את האישור')
  })

  test('נשלחים לשרת המסלול ומספר התשלומים בלבד, והעסקה נשלחת רק לטופס של נדרים', async () => {
    const { frame, posted } = await openFrame()
    expect(api.post).toHaveBeenCalledWith('/billing/orders', { planId: 'p1', installments: 3 })
    expect(frame.getAttribute('src')).toBe(`${NEDARIM_ORIGIN}/nedarimplus/iframe/v3/?language=he`)
    await send({ Name: 'Ready' }, NEDARIM_ORIGIN, frame.contentWindow)
    expect(posted).toHaveBeenCalledWith(
      { Name: 'StartPayment', Value: { TransactionId: '555', Key: 'k1', Methods: 'Card', ButtonText: 'תשלום' } },
      NEDARIM_ORIGIN,
    )
  })

  test('הודעה ממקור אחר לא מתקבלת', async () => {
    const { frame, posted } = await openFrame()
    await send({ Name: 'Ready' }, 'https://evil.example', frame.contentWindow)
    await send({ Name: 'TransactionResponse', Value: { Status: 'OK' } }, NEDARIM_ORIGIN, window)
    expect(posted).not.toHaveBeenCalled()
    expect(api.get).not.toHaveBeenCalled()
  })

  test('הצלחה בדפדפן לא פותחת מנוי עד שהשרת מאשר', async () => {
    const { frame, onPaid } = await openFrame()
    api.get.mockResolvedValue({ ok: true, data: { status: 'paid', review: false } })
    await send({ Name: 'TransactionResponse', Value: { Status: 'OK' } }, NEDARIM_ORIGIN, frame.contentWindow)
    await waitFor(() => expect(onPaid).toHaveBeenCalled())
    expect(api.get).toHaveBeenCalledWith('/billing/orders/pay-1')
    expect(screen.getByRole('status').textContent).toContain('התשלום אושר')
  })

  test('עדכון שממתין לבדיקה מבקש לא לשלם שוב', async () => {
    const { frame, onPaid } = await openFrame()
    api.get.mockResolvedValue({ ok: true, data: { status: 'pending', review: true } })
    await send({ Name: 'TransactionResponse', Value: { Status: 'OK' } }, NEDARIM_ORIGIN, frame.contentWindow)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('אין לשלם שוב'))
    expect(onPaid).not.toHaveBeenCalled()
  })
})
