import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import InterviewPage from './InterviewPage'
import { INTERVIEW_SECTIONS, INTERVIEW_TITLE } from '../data/interviewQuestions'
import InterviewTab from './admin/InterviewTab'

describe('הכנה לריאיון האישי', () => {
  it('מציג את כל השאלות, ולא שומר את מה שנכתב', () => {
    const save = vi.spyOn(Storage.prototype, 'setItem')
    render(<MemoryRouter><InterviewPage /></MemoryRouter>)

    expect(screen.getByRole('heading', { name: INTERVIEW_TITLE })).toBeTruthy()
    const fields = screen.getAllByRole('textbox', { hidden: true })
    expect(fields).toHaveLength(INTERVIEW_SECTIONS.reduce((sum, section) => sum + section.questions.length, 0))

    fireEvent.change(fields[0], { target: { value: 'תשובה' } })
    expect(fields[0].value).toBe('תשובה')
    expect(save).not.toHaveBeenCalled()
    save.mockRestore()
  })
})

describe('עריכת שאלון הריאיון בניהול (מצב מקומי)', () => {
  it('שינוי, הוספת שאלה ושמירה מוצגים לתלמידה', async () => {
    localStorage.clear()
    const toast = vi.fn()
    const editor = render(<InterviewTab pushToast={toast} />)

    fireEvent.change(screen.getByLabelText('כותרת הפרק'), { target: { value: 'לפני הריאיון' } })
    fireEvent.click(screen.getAllByText('הוספת שאלה')[0])
    const added = screen.getAllByLabelText(`שאלה ${INTERVIEW_SECTIONS[0].questions.length + 1}`, { selector: 'textarea' })[0]
    fireEvent.change(added, { target: { value: 'שאלה חדשה?' } })
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }))
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('השאלון נשמר.', 'success', 'שמירה בוצעה'))
    editor.unmount()

    render(<MemoryRouter><InterviewPage /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'לפני הריאיון' })).toBeTruthy()
    expect(screen.getByText('שאלה חדשה?')).toBeTruthy()
    localStorage.clear()
  // מציגים את כל השאלון פעמיים, ובמחשב עמוס זה עובר את 5 השניות
  }, 20000)
})
