import { MemoryRouter } from 'react-router-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { MAX_TEXT_LENGTH } from '../../utils/siteTexts'
import { SCREEN_LABELS, TEXTS } from '../../data/siteTexts'
import { TextsProvider, useTexts } from '../../context/TextsContext'
import T from './T'
import TextEditBar from './TextEditBar'
import TextEditorDialog from './TextEditorDialog'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/api', () => ({ API_ENABLED: true, api: apiMock }))

const admin = { id: 'a', role: 'admin' }

function Harness() {
  const { setEditMode } = useTexts()
  return (
    <>
      <button type="button" onClick={() => setEditMode(true)}>הפעל עריכה</button>
      <h1><T id="age.title" /></h1>
      <TextEditBar />
      <TextEditorDialog />
    </>
  )
}

function mount(overrides = {}) {
  apiMock.get.mockResolvedValue({ ok: true, data: { texts: overrides } })
  render(<MemoryRouter><TextsProvider user={admin}><Harness /></TextsProvider></MemoryRouter>)
  fireEvent.click(screen.getByText('הפעל עריכה'))
}

beforeEach(() => {
  apiMock.get.mockReset()
  apiMock.put.mockReset()
  apiMock.delete.mockReset()
  localStorage.clear()
})

describe('חלון עריכת טקסט', () => {
  test('מציג מזהה, נוסח מקורי ונוסח נוכחי', async () => {
    mount({ 'age.title': 'כותרת ערוכה' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('כותרת ערוכה'))
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('age.title')).toBeTruthy()
    expect(within(dialog).getByRole('textbox').value).toBe('כותרת ערוכה')
    expect(within(dialog).getByText(TEXTS['age.title'])).toBeTruthy()
  })

  test('שמירה שולחת את הטקסט וסוגרת את החלון', async () => {
    mount()
    apiMock.put.mockResolvedValue({ ok: true, data: { success: true, text: 'חדש', changed: true } })
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'חדש' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'שמירה' })) })
    expect(apiMock.put).toHaveBeenCalledWith('/admin/texts/age.title', { text: 'חדש' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('חדש')
  })

  test('טקסט ארוך מדי מציג שגיאה ומנטרל שמירה', () => {
    mount()
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'א'.repeat(MAX_TEXT_LENGTH + 1) } })
    expect(screen.getByRole('alert').textContent).toContain('300')
    expect(screen.getByRole('button', { name: 'שמירה' }).disabled).toBe(true)
  })

  test('שגיאת שרת מוצגת והחלון נשאר פתוח', async () => {
    mount()
    apiMock.put.mockResolvedValue({ ok: false, error: 'אין חיבור לשרת' })
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'חדש' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'שמירה' })) })
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('אין חיבור לשרת')).toBeTruthy()
  })

  test('"חזרה לנוסח המקורי" מוצג רק כשהטקסט שונה', async () => {
    mount()
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    expect(screen.queryByRole('button', { name: 'חזרה לנוסח המקורי' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'ביטול' }))

    apiMock.put.mockResolvedValue({ ok: true, data: { success: true, text: 'חדש', changed: true } })
    apiMock.delete.mockResolvedValue({ ok: true, data: { success: true } })
    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'חדש' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'שמירה' })) })

    fireEvent.click(screen.getByRole('heading', { level: 1 }).querySelector('[data-text-id]'))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'חזרה לנוסח המקורי' })) })
    expect(apiMock.delete).toHaveBeenCalledWith('/admin/texts/age.title')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(TEXTS['age.title'])
  })
})

describe('סרגל העריכה ורשימת כל הטקסטים', () => {
  test('יציאה ממצב עריכה מסירה את הסרגל', () => {
    mount()
    expect(screen.getByRole('region', { name: 'מצב עריכת טקסטים' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'יציאה ממצב עריכה' }))
    expect(screen.queryByRole('region', { name: 'מצב עריכת טקסטים' })).toBeNull()
  })

  test('הרשימה מקובצת לפי מסך, החיפוש מסנן, והבחירה פותחת את העורך', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'כל הטקסטים' }))
    const list = screen.getByRole('dialog', { name: 'כל הטקסטים' })
    for (const label of Object.values(SCREEN_LABELS)) expect(within(list).getByText(label)).toBeTruthy()

    fireEvent.change(within(list).getByRole('searchbox'), { target: { value: TEXTS['age.offline.question'] } })
    const items = within(list).getAllByRole('button').filter(button => button.textContent.includes(TEXTS['age.offline.question']))
    expect(items).toHaveLength(1)
    fireEvent.click(items[0])
    expect(screen.queryByRole('dialog', { name: 'כל הטקסטים' })).toBeNull()
    expect(within(screen.getByRole('dialog')).getByText('age.offline.question')).toBeTruthy()
  })

  test('חיפוש בלי תוצאות מציג הודעה', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'כל הטקסטים' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz-לא-קיים' } })
    expect(screen.getByText('לא נמצא טקסט מתאים.')).toBeTruthy()
  })
})
