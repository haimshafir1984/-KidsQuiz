import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AccessibilityMenu from './AccessibilityMenu'
import { A11Y_STORAGE_KEY } from '../../utils/accessibility'

const open = () => fireEvent.click(screen.getByRole('button', { name: 'תפריט נגישות' }))
const mount = () => render(<MemoryRouter><AccessibilityMenu /></MemoryRouter>)

describe('תפריט נגישות', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.className = ''
  })
  afterEach(cleanup)

  test('הבחירות מוחלות על הדף ונשמרות', () => {
    mount()
    open()
    fireEvent.click(screen.getByRole('button', { name: '130%' }))
    fireEvent.click(screen.getByRole('button', { name: 'ניגודיות גבוהה' }))
    expect(document.documentElement.classList.contains('a11y-text-130')).toBe(true)
    expect(document.documentElement.classList.contains('a11y-contrast')).toBe(true)

    cleanup()
    document.documentElement.className = ''
    mount()
    expect(document.documentElement.classList.contains('a11y-contrast')).toBe(true)
  })

  test('איפוס מבטל הכול, ו-Escape סוגר את התפריט', () => {
    window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify({ textSize: 150, motion: true }))
    mount()
    open()
    fireEvent.click(screen.getByRole('button', { name: 'איפוס הגדרות' }))
    expect(document.documentElement.className).toBe('')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('אחסון פגום לא מפיל את התפריט', () => {
    window.localStorage.setItem(A11Y_STORAGE_KEY, '{לא תקין')
    mount()
    open()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
