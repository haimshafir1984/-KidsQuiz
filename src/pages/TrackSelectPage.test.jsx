// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import TrackSelectPage from './TrackSelectPage'

let app
vi.mock('../context/AppContext', () => ({ useApp: () => app }))

function question(id, level, extra = {}) {
  return { id, grade: 'grade-8', subject: 'תנך חדש', level, activityType: 'practice', ...extra }
}

function result(level, extra = {}) {
  return { grade: 'grade-8', subject: 'תנך חדש', level, activityType: 'practice', ...extra }
}

describe('בחירת תת-נושא', () => {
  beforeEach(() => {
    app = {
      selectedGrade: 'grade-8',
      selectedSubject: 'תנך חדש',
      selectedLevel: null,
      setSelectedLevel: vi.fn(),
      prepareQuiz: vi.fn(() => [{ id: 'q' }]),
      getSavedQuizProgress: ({ level }) => (level === 'מתי' ? { currentIdx: 1 } : null),
      clearQuizProgress: vi.fn(),
      beginHollandQuestionnaire: vi.fn(),
      trackCatalog: {
        'grade-8': [{ subject: 'תנך חדש', levels: ['מי?', 'מתי', 'היכן'], levelsKind: 'subtopic', activities: ['practice'] }],
      },
      placedQuestions: [
        question('1', 'מי?'),
        question('2', 'מי?'),
        question('2', 'מי?'),
        question('3', 'מתי'),
        question('4', 'היכן', { grade: 'grade-12' }),
        question('5', 'היכן'),
        question('6', 'היכן', { activityType: 'exam' }),
      ],
      userResults: [
        result('מי?'),
        result('היכן', { activityType: 'exam' }),
        result('היכן', { grade: 'grade-12' }),
      ],
    }
  })

  const renderPage = () => render(<MemoryRouter><TrackSelectPage /></MemoryRouter>)
  const tile = name => screen.getByRole('button', { name: new RegExp(name.replace('?', '\\?')) })

  test('כל משבצת מציגה את מספר השאלות לתרגול, בלי כפילויות', () => {
    renderPage()
    expect(within(tile('מי?')).getByText('2 שאלות')).toBeTruthy()
    expect(within(tile('מתי')).getByText('שאלה אחת')).toBeTruthy()
    expect(within(tile('היכן')).getByText('שאלה אחת')).toBeTruthy()
  })

  test('תת-נושא שתורגל מסומן "הושלם"; מבחן או קטגוריה אחרת לא נחשבים', () => {
    renderPage()
    expect(within(tile('מי?')).getByText('הושלם')).toBeTruthy()
    expect(within(tile('היכן')).queryByText('הושלם')).toBeNull()
    expect(screen.getByText('השלמתם 1 מתוך 3 תתי-נושאים')).toBeTruthy()
  })

  test('תרגול שמור מסומן "להמשיך" ואפשר להתחיל אותו מחדש', () => {
    app.userResults.push(result('מתי'))
    renderPage()
    // שני תגים ב-DOM: אחד לטלפון ואחד למסך רחב (ה-CSS מציג רק אחד)
    expect(within(tile('מתי')).getAllByText('להמשיך')).toHaveLength(2)
    expect(within(tile('מתי')).queryByText('הושלם')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'להתחיל מחדש' }))
    expect(app.clearQuizProgress).toHaveBeenCalledWith(expect.objectContaining({ level: 'מתי' }))
  })

  test('לחיצה על משבצת מתחילה תרגול בתת-הנושא', () => {
    renderPage()
    fireEvent.click(tile('היכן'))
    expect(app.prepareQuiz).toHaveBeenCalledWith(expect.objectContaining({ level: 'היכן', activityType: 'practice' }))
  })

  test('כשיש גם מבחן, בוחרים רמה בלי משבצות התקדמות', () => {
    app.trackCatalog['grade-8'][0].activities = ['practice', 'exam']
    renderPage()
    expect(screen.queryByText(/השלמתם/)).toBeNull()
    expect(screen.queryByText('2 שאלות')).toBeNull()
  })
})
