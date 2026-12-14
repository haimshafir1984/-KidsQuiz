import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AuthPage from './AuthPage'
import ModePage from './ModePage'

let app
vi.mock('../context/AppContext', () => ({ useApp: () => app }))
vi.mock('../utils/api', () => ({ API_ENABLED: false, api: {} }))

beforeEach(() => {
  app = {
    user: { username: 'דנה כהן', role: 'student' },
    subscriptionBlocked: false,
    login: vi.fn(async () => ({ success: true, user: { role: 'student' } })),
    register: vi.fn(async () => ({ success: true, user: { role: 'student' } })),
    setMode: vi.fn(),
    chooseGrade: vi.fn(),
    chooseSubject: vi.fn(),
  }
})
afterEach(cleanup)

const open = path => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/mode" element={<ModePage />} />
      <Route path="/age" element={<p>בחירת קטגוריה</p>} />
      <Route path="/renew" element={<p>מסך תשלום</p>} />
      <Route path="/offline-download" element={<p>הורדת התוכנה</p>} />
    </Routes>
  </MemoryRouter>,
)

const type = (label, value) => fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
const fillRegistration = () => {
  type('שם פרטי', 'לאה')
  type('שם משפחה', 'כהן')
  fireEvent.change(document.getElementById('auth-password-2'), { target: { value: 'leah1234' } })
  fireEvent.change(document.getElementById('auth-email'), { target: { value: 'twins@example.com' } })
}
const submit = () => fireEvent.submit(document.querySelector('form'))

describe('בחירת דרך העבודה אחרי כניסה', () => {
  test('אחרי כניסה שואלים באיזו דרך להשתמש במערכת, ולא בוחרים במקום המשתמשת', async () => {
    open('/auth')
    type('שם משתמש', 'דנה כהן')
    fireEvent.change(document.getElementById('auth-password'), { target: { value: 'secret123' } })
    submit()
    await screen.findByText('באיזו דרך תרצי להשתמש במערכת?')
    expect(app.setMode).not.toHaveBeenCalled()
  })

  test('און-ליין עובר למערכת, ואוף-ליין להורדת התוכנה', () => {
    open('/mode')
    fireEvent.click(screen.getByRole('button', { name: /במצב און-ליין/ }))
    expect(app.setMode).toHaveBeenCalledWith('online')
    screen.getByText('בחירת קטגוריה')
    cleanup()
    open('/mode')
    fireEvent.click(screen.getByRole('button', { name: /ללא חיבור לרשת/ }))
    screen.getByText('הורדת התוכנה')
  })

  test('שם המשתמש מוצג במסך הבחירה', () => {
    open('/mode')
    expect(screen.getByText('דנה כהן')).toBeTruthy()
  })

  test('מי שעוד לא שילמה עוברת לתשלום ולא לבחירה', () => {
    app.subscriptionBlocked = true
    open('/mode')
    screen.getByText('מסך תשלום')
  })
})

describe('הרשמה עם מייל שכבר רשום', () => {
  test('מוצג הסבר וכפתור, ורק אחרי אישור נפתח חשבון נוסף', async () => {
    app.register = vi.fn()
      .mockResolvedValueOnce({ error: 'כבר קיים חשבון', emailExists: true })
      .mockResolvedValueOnce({ success: true, user: { role: 'student' } })
    open('/auth?tab=register')
    fillRegistration()
    submit()
    const another = await screen.findByRole('button', { name: 'לפתוח חשבון נוסף עם המייל הזה' })
    expect(app.register.mock.calls[0][0].anotherAccount).toBe(false)
    fireEvent.click(another)
    await waitFor(() => expect(app.register).toHaveBeenCalledTimes(2))
    expect(app.register.mock.calls[1][0].anotherAccount).toBe(true)
    await screen.findByText('באיזו דרך תרצי להשתמש במערכת?')
  })

  test('שינוי המייל מבטל את ההצעה', async () => {
    app.register = vi.fn(async () => ({ error: 'כבר קיים חשבון', emailExists: true }))
    open('/auth?tab=register')
    fillRegistration()
    submit()
    await screen.findByRole('button', { name: 'לפתוח חשבון נוסף עם המייל הזה' })
    fireEvent.change(document.getElementById('auth-email'), { target: { value: 'other@example.com' } })
    expect(screen.queryByRole('button', { name: 'לפתוח חשבון נוסף עם המייל הזה' })).toBeNull()
  })
})
