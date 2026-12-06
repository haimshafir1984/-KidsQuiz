import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'
import { api } from '../utils/api'

vi.mock('../utils/api', () => ({ api: { post: vi.fn() }, API_ENABLED: true }))

const renderPage = page => render(<MemoryRouter>{page}</MemoryRouter>)
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => window.history.replaceState(null, '', '/'))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('שכחתי סיסמה', () => {
  test('מייל לא תקין לא נשלח, ומייל תקין מציג הודעה שמזכירה את הכתובת', async () => {
    api.post.mockResolvedValue({ ok: true, data: { success: true } })
    renderPage(<ForgotPasswordPage />)
    type('מייל', 'abc')
    fireEvent.click(screen.getByRole('button', { name: 'שליחת קישור' }))
    expect(screen.getByRole('alert').textContent).toContain('כתובת מייל תקינה')
    expect(api.post).not.toHaveBeenCalled()

    type('מייל', ' dana@example.com ')
    fireEvent.click(screen.getByRole('button', { name: 'שליחת קישור' }))
    await screen.findByText('בדקו את תיבת המייל')
    expect(api.post).toHaveBeenCalledWith('/auth/forgot-password', { email: 'dana@example.com' })
    expect(screen.getByText('dana@example.com')).toBeTruthy()
  })

  test('שגיאה מהשרת (למשל שחזור לא זמין) מוצגת', async () => {
    api.post.mockResolvedValue({ ok: false, status: 503, error: 'שחזור סיסמה במייל אינו זמין כרגע' })
    renderPage(<ForgotPasswordPage />)
    type('מייל', 'dana@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'שליחת קישור' }))
    expect((await screen.findByRole('alert')).textContent).toContain('אינו זמין')
  })
})

describe('בחירת סיסמה חדשה', () => {
  test('בלי אסימון בכתובת מוצג קישור לא תקף עם בקשה לקישור חדש', () => {
    renderPage(<ResetPasswordPage />)
    expect(screen.getByText('הקישור כבר לא תקף')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'בקשת קישור חדש' }).getAttribute('href')).toBe('/forgot-password')
    expect(api.post).not.toHaveBeenCalled()
  })

  test('האסימון נבדק, נמחק מהכתובת, ואחרי שמירה מוצגת הודעת הצלחה', async () => {
    window.history.replaceState(null, '', '/reset-password#token=abc123token')
    api.post.mockResolvedValue({ ok: true, data: { success: true } })
    renderPage(<ResetPasswordPage />)
    expect(window.location.hash).toBe('')
    await screen.findByText('בחירת סיסמה חדשה')
    expect(api.post).toHaveBeenCalledWith('/auth/reset-password/check', { token: 'abc123token' })

    type('סיסמה חדשה', '123')
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))
    expect(screen.getByRole('alert').textContent).toContain('קצרה מדי')
    type('סיסמה חדשה', 'new-pass-22')
    type('הקלידו שוב את הסיסמה', 'new-pass-23')
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))
    expect(screen.getByRole('alert').textContent).toContain('אינן זהות')
    expect(api.post).toHaveBeenCalledTimes(1)

    type('הקלידו שוב את הסיסמה', 'new-pass-22')
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))
    await screen.findByText('הסיסמה עודכנה')
    expect(api.post).toHaveBeenLastCalledWith('/auth/reset-password', { token: 'abc123token', password: 'new-pass-22' })
    expect(screen.getByRole('link', { name: 'כניסה' }).getAttribute('href')).toBe('/auth')
  })

  test('קישור שפג בבדיקה, או בזמן השמירה, מציג קישור לא תקף', async () => {
    window.history.replaceState(null, '', '/reset-password#token=old')
    api.post.mockResolvedValue({ ok: false, status: 400, error: 'הקישור כבר לא תקף. אפשר לבקש קישור חדש' })
    renderPage(<ResetPasswordPage />)
    await screen.findByText('הקישור כבר לא תקף')

    cleanup()
    window.history.replaceState(null, '', '/reset-password#token=late')
    api.post.mockResolvedValueOnce({ ok: true, data: {} })
    api.post.mockResolvedValueOnce({ ok: false, status: 400, error: 'הקישור כבר לא תקף. אפשר לבקש קישור חדש' })
    renderPage(<ResetPasswordPage />)
    await screen.findByText('בחירת סיסמה חדשה')
    type('סיסמה חדשה', 'new-pass-22')
    type('הקלידו שוב את הסיסמה', 'new-pass-22')
    fireEvent.click(screen.getByRole('button', { name: 'שמירת הסיסמה' }))
    await waitFor(() => expect(screen.getByText('הקישור כבר לא תקף')).toBeTruthy())
  })
})
