// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import QuizPage from './QuizPage'

let app
vi.mock('../context/AppContext', () => ({ useApp: () => app }))

const questions = Array.from({ length: 20 }, (_, index) => ({ id: `q${index}`, text: `שאלה מספר ${index}`, type: 'open', correct_answer: ['x'] }))

function renderExam() {
  app = {
    quizQuestions: questions,
    activeQuizProgress: null,
    quizSession: { deadlineAt: Date.now() + 600000 },
    selectedGrade: 'grade-8',
    selectedSubject: 'מבחן כללי',
    selectedLevel: null,
    selectedActivity: 'exam',
    saveQuizProgress: vi.fn(),
    clearQuizProgress: vi.fn(),
    finishQuiz: vi.fn(),
  }
  return render(<MemoryRouter><QuizPage /></MemoryRouter>)
}

describe('מסך המבחן המסכם', () => {
  test('נוסח השאלה באותו גודל כמו בתרגול', () => {
    const { container } = renderExam()
    const texts = [...container.querySelectorAll('.study-page article p.study-question')]
    expect(texts).toHaveLength(5)
    texts.forEach(node => expect(node.className).not.toMatch(/text-2xl/))
  })

  test('נקודות התקדמות: שאלות העמוד מסומנות, ושאלה שנענתה נצבעת', () => {
    const { container } = renderExam()
    expect(container.querySelectorAll('.study-dot')).toHaveLength(20)
    expect(container.querySelectorAll('.study-dot--cur')).toHaveLength(5)
    fireEvent.change(container.querySelector('.study-input'), { target: { value: 'תשובה' } })
    expect(container.querySelectorAll('.study-dot--done')).toHaveLength(1)
    expect(container.querySelectorAll('.study-dot--cur')).toHaveLength(4)
  })
})
