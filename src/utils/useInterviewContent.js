// טעינה ושמירה של שאלון הריאיון: מהשרת באתר המקוון, ומהדפדפן במצב מקומי
import { useCallback, useEffect, useState } from 'react'
import { api, API_ENABLED } from './api'
import { DEFAULT_INTERVIEW, normalizeInterview, validateInterview } from './interviewContent'
import { clearInterview, getInterview, saveInterview } from './storage'

export function useInterviewContent() {
  // content ריק פירושו שעוד לא נטען (או שהטעינה נכשלה), כדי שלא יוצג ולא יישמר שאלון לא עדכני
  const [content, setContent] = useState(() => (API_ENABLED ? null : normalizeInterview(getInterview())))
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!API_ENABLED) return
    setError('')
    const response = await api.get('/interview')
    if (response.ok) setContent(normalizeInterview(response.data?.content))
    else setError(response.error)
  }, [])

  useEffect(() => { load() }, [load])

  // מחזירים { error } או {}
  async function save(next) {
    const checked = validateInterview(next)
    if (checked.error) return { error: checked.error }
    if (API_ENABLED) {
      const response = await api.put('/admin/interview', checked.content)
      if (!response.ok) return { error: response.error }
    } else if (!saveInterview(checked.content)) {
      return { error: 'השמירה בדפדפן נכשלה' }
    }
    setContent(checked.content)
    return {}
  }

  async function reset() {
    if (API_ENABLED) {
      const response = await api.delete('/admin/interview')
      if (!response.ok) return { error: response.error }
    } else {
      clearInterview()
    }
    setContent(DEFAULT_INTERVIEW)
    return {}
  }

  return { content, error, reload: load, save, reset }
}
