// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import ScrollToTop from './ScrollToTop'

function Page({ to }) {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate(to)}>קדימה</button>
      <button onClick={() => navigate(-1)}>אחורה</button>
    </>
  )
}

describe('ScrollToTop', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn()
  })
  afterEach(cleanup)

  function renderApp() {
    render(
      <MemoryRouter initialEntries={['/subject']}>
        <ScrollToTop />
        <Routes>
          <Route path="/subject" element={<Page to="/track" />} />
          <Route path="/track" element={<Page to="/quiz" />} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('גולל לראש הדף במעבר למסך חדש', () => {
    renderApp()
    window.scrollTo.mockClear()
    fireEvent.click(screen.getByText('קדימה'))
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('לא נוגע בגלילה בחזרה אחורה, כדי שהדפדפן ישחזר את המקום', () => {
    renderApp()
    fireEvent.click(screen.getByText('קדימה'))
    window.scrollTo.mockClear()
    fireEvent.click(screen.getByText('אחורה'))
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
})
