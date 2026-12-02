import { render } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { AUTH_META, HOME_META, SITE_URL } from '../data/seo'
import { usePageMeta } from './usePageMeta'

function Probe({ meta }) {
  usePageMeta(meta)
  return null
}
const robots = () => document.head.querySelector('meta[name="robots"]')?.content
const canonical = () => document.head.querySelector('link[rel="canonical"]')?.href

describe('מטא-נתוני עמוד', () => {
  test('מגדיר כותרת, תיאור, כתובת קנונית ואינדוקס', () => {
    render(<Probe meta={AUTH_META} />)
    expect(document.title).toBe(AUTH_META.title)
    expect(document.head.querySelector('meta[name="description"]').content).toBe(AUTH_META.description)
    expect(canonical()).toBe(`${SITE_URL}/auth`)
    expect(robots()).toBe('index, follow')
  })

  test('עמוד טיוטה מסומן noindex, וביציאה חוזרים לערכי עמוד הפתיחה', () => {
    const { unmount } = render(<Probe meta={{ title: 'תנאי שימוש', index: false }} />)
    expect(robots()).toBe('noindex, nofollow')
    unmount()
    expect(document.title).toBe(HOME_META.title)
    expect(canonical()).toBe(`${SITE_URL}/`)
    expect(robots()).toBe('index, follow')
  })
})
