import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { TEXTS } from '../../data/siteTexts'
import { TextsProvider, useT, useTexts } from '../../context/TextsContext'
import T from './T'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/api', () => ({ API_ENABLED: true, api: apiMock }))

const admin = { id: 'a', role: 'admin' }
const student = { id: 's', role: 'student' }

function Probe() {
  const texts = useTexts()
  return (
    <div>
      <button type="button" onClick={() => texts.setEditMode(true)}>הפעל</button>
      <span data-testid="editing">{texts.editing ?? 'none'}</span>
      <span data-testid="can">{String(texts.canEdit)}</span>
    </div>
  )
}

beforeEach(() => {
  apiMock.get.mockReset().mockResolvedValue({ ok: true, data: { texts: {} } })
  apiMock.put.mockReset()
  apiMock.delete.mockReset()
  localStorage.clear()
})

describe('<T> בלי ספק', () => {
  test('מציג את הנוסח המקורי כטקסט בלבד', () => {
    const { container } = render(<T id="age.title" />)
    expect(container.innerHTML).toBe(TEXTS['age.title'])
  })

  test('מילוי משתנה, ומזהה לא מוכר מציג את המזהה', () => {
    const { container } = render(<><T id="age.resume.all" values={{ count: 4 }} /> <T id="no.such.id" /></>)
    expect(container.textContent).toContain('4')
    expect(container.textContent).toContain('no.such.id')
  })

  test('useT מחזיר מחרוזת מלאה', () => {
    let result
    function Reader() { result = useT()('age.resume.all', { count: 7 }); return null }
    render(<Reader />)
    expect(typeof result).toBe('string')
    expect(result).toContain('7')
  })

  test('משתנה מסוג אלמנט מוצג כאלמנט', () => {
    const { container } = render(<T id="auth.terms" values={{ terms: <a href="/terms">תנאים</a>, privacy: <a href="/privacy">פרטיות</a> }} />)
    expect(container.querySelectorAll('a')).toHaveLength(2)
  })

  test('בלי ספק אי אפשר לערוך', () => {
    render(<Probe />)
    expect(screen.getByTestId('can').textContent).toBe('false')
  })

  test('הספק לא מאפשר עריכה למי שאינו מנהל', () => {
    render(<TextsProvider user={student}><Probe /></TextsProvider>)
    expect(screen.getByTestId('can').textContent).toBe('false')
  })
})

describe('עם ספק', () => {
  test('נוסח ששונה מוצג, ונשמר במטמון', async () => {
    apiMock.get.mockResolvedValue({ ok: true, data: { texts: { 'age.title': 'כותרת חדשה' } } })
    const { container } = render(<TextsProvider user={student}><T id="age.title" /></TextsProvider>)
    await waitFor(() => expect(container.innerHTML).toBe('כותרת חדשה'))
    expect(JSON.parse(localStorage.getItem('kq_site_texts'))).toEqual({ 'age.title': 'כותרת חדשה' })
  })

  test('נוסח מהמטמון מוצג מיד, לפני שהשרת ענה', () => {
    localStorage.setItem('kq_site_texts', JSON.stringify({ 'age.title': 'ממטמון' }))
    apiMock.get.mockReturnValue(new Promise(() => {}))
    const { container } = render(<TextsProvider user={null}><T id="age.title" /></TextsProvider>)
    expect(container.innerHTML).toBe('ממטמון')
  })
})

describe('מצב עריכה', () => {
  function setup(user = admin) {
    const onClick = vi.fn()
    const view = render(
      <TextsProvider user={user}>
        <Probe />
        <button type="button" onClick={onClick} data-testid="single"><T id="age.title" /></button>
        <button type="button" onClick={onClick} data-testid="two"><T id="age.badge" /> <T id="age.title" /></button>
        <div data-edit-ui><button type="button" onClick={onClick} data-testid="ui"><T id="age.title" /></button></div>
      </TextsProvider>,
    )
    return { ...view, onClick }
  }

  test('מחוץ למצב עריכה אין עטיפה והכפתור פועל', () => {
    const { container, onClick } = setup()
    expect(container.querySelector('[data-text-id]')).toBeNull()
    fireEvent.click(screen.getByTestId('single'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('במצב עריכה הטקסט עטוף, ולחיצה עליו פותחת עורך ואינה מפעילה את הכפתור', () => {
    const { onClick } = setup()
    fireEvent.click(screen.getByText('הפעל'))
    const span = screen.getByTestId('single').querySelector('[data-text-id="age.title"]')
    expect(span).not.toBeNull()
    fireEvent.click(span)
    expect(screen.getByTestId('editing').textContent).toBe('age.title')
    expect(onClick).not.toHaveBeenCalled()
  })

  test('לחיצה על כפתור שיש בו טקסט אחד בדיוק מכוונת אליו', () => {
    const { onClick } = setup()
    fireEvent.click(screen.getByText('הפעל'))
    fireEvent.click(screen.getByTestId('single'))
    expect(screen.getByTestId('editing').textContent).toBe('age.title')
    expect(onClick).not.toHaveBeenCalled()
  })

  test('לחיצה על כפתור עם שני טקסטים לא נפתחת בעורך', () => {
    const { onClick } = setup()
    fireEvent.click(screen.getByText('הפעל'))
    fireEvent.click(screen.getByTestId('two'))
    expect(screen.getByTestId('editing').textContent).toBe('none')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('לחיצה עם Ctrl מפעילה את הכפתור כרגיל', () => {
    const { onClick } = setup()
    fireEvent.click(screen.getByText('הפעל'))
    fireEvent.click(screen.getByTestId('single').querySelector('[data-text-id]'), { ctrlKey: true })
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('editing').textContent).toBe('none')
  })

  test('רכיבי ממשק העריכה אינם מיורטים', () => {
    const { onClick } = setup()
    fireEvent.click(screen.getByText('הפעל'))
    fireEvent.click(screen.getByTestId('ui'))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('editing').textContent).toBe('none')
  })

  test('משתמש שאינו מנהל לא נכנס למצב עריכה', () => {
    const { container } = setup(student)
    fireEvent.click(screen.getByText('הפעל'))
    expect(container.querySelector('[data-text-id]')).toBeNull()
  })
})

describe('שמירה והחזרה לנוסח המקורי', () => {
  function Actions() {
    const texts = useTexts()
    return (
      <div>
        <button type="button" onClick={async () => { window.__result = await texts.save('age.title', 'חדש') }}>שמור</button>
        <button type="button" onClick={async () => { window.__result = await texts.reset('age.title') }}>אפס</button>
        <T id="age.title" />
      </div>
    )
  }

  test('שמירה מוצלחת מעדכנת את המסך', async () => {
    apiMock.put.mockResolvedValue({ ok: true, data: { success: true, text: 'חדש', changed: true } })
    const { container } = render(<TextsProvider user={admin}><Actions /></TextsProvider>)
    await act(async () => { fireEvent.click(screen.getByText('שמור')) })
    expect(apiMock.put).toHaveBeenCalledWith('/admin/texts/age.title', { text: 'חדש' })
    expect(container.textContent).toContain('חדש')
    expect(window.__result).toEqual({ ok: true })
  })

  test('שגיאת שרת מוחזרת ולא משנה את המסך', async () => {
    apiMock.put.mockResolvedValue({ ok: false, error: 'הטקסט ריק' })
    const { container } = render(<TextsProvider user={admin}><Actions /></TextsProvider>)
    await act(async () => { fireEvent.click(screen.getByText('שמור')) })
    expect(window.__result).toEqual({ error: 'הטקסט ריק' })
    expect(container.textContent).toContain(TEXTS['age.title'])
  })

  test('החזרה לנוסח המקורי', async () => {
    apiMock.get.mockResolvedValue({ ok: true, data: { texts: { 'age.title': 'ערוך' } } })
    apiMock.delete.mockResolvedValue({ ok: true, data: { success: true } })
    const { container } = render(<TextsProvider user={admin}><Actions /></TextsProvider>)
    await waitFor(() => expect(container.textContent).toContain('ערוך'))
    await act(async () => { fireEvent.click(screen.getByText('אפס')) })
    expect(apiMock.delete).toHaveBeenCalledWith('/admin/texts/age.title')
    expect(container.textContent).toContain(TEXTS['age.title'])
  })
})
