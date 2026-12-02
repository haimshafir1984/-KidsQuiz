import { useEffect } from 'react'
import { HOME_META, SITE_URL } from '../data/seo'

function ensure(tag, attribute, key) {
  const selector = `${tag}[${attribute}="${key}"]`
  let element = document.head.querySelector(selector)
  if (!element) {
    element = document.createElement(tag)
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  return element
}

// מגדיר כותרת, תיאור, כתובת קנונית והוראת אינדוקס לעמוד
export function applyPageMeta({ title, description, path, index = true }) {
  if (title) {
    document.title = title
    ensure('meta', 'property', 'og:title').setAttribute('content', title)
  }
  if (description) {
    ensure('meta', 'name', 'description').setAttribute('content', description)
    ensure('meta', 'property', 'og:description').setAttribute('content', description)
  }
  if (path) {
    const url = `${SITE_URL}${path}`
    ensure('link', 'rel', 'canonical').setAttribute('href', url)
    ensure('meta', 'property', 'og:url').setAttribute('content', url)
  }
  ensure('meta', 'name', 'robots').setAttribute('content', index ? 'index, follow' : 'noindex, nofollow')
}

// ביציאה מהעמוד חוזרים לערכי עמוד הפתיחה, שהם גם הערכים הסטטיים ב-index.html
export function usePageMeta(meta) {
  const { title, description, path, index } = meta
  useEffect(() => {
    applyPageMeta({ title, description, path, index })
    return () => applyPageMeta(HOME_META)
  }, [title, description, path, index])
}
