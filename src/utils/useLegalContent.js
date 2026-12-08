// טעינה ושמירה של הדפים המשפטיים. עריכה רק באתר המקוון; בלי שרת מוצג הנוסח שבקוד
import { useCallback, useEffect, useState } from 'react'
import { LEGAL_DEFAULTS } from '../data/legalDefaults'
import { api, API_ENABLED } from './api'
import { normalizeLegal, validateLegal } from './legalContent'

export function useLegalContent() {
  // content ריק פירושו שעוד לא נטען
  const [content, setContent] = useState(() => (API_ENABLED ? null : LEGAL_DEFAULTS))
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!API_ENABLED) return
    setError('')
    const response = await api.get('/legal')
    if (response.ok) setContent(normalizeLegal(response.data?.content))
    else setError(response.error)
  }, [])

  useEffect(() => { load() }, [load])

  // מחזירים { error } או {}
  async function save(next) {
    const checked = validateLegal(next)
    if (checked.error) return { error: checked.error }
    const response = await api.put('/admin/legal', checked.content)
    if (!response.ok) return { error: response.error }
    setContent(checked.content)
    return {}
  }

  async function reset() {
    const response = await api.delete('/admin/legal')
    if (!response.ok) return { error: response.error }
    setContent(LEGAL_DEFAULTS)
    return {}
  }

  return { content, error, reload: load, save, reset }
}
