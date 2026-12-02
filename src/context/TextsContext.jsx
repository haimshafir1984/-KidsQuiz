// טקסטים שהמנהל יכול לערוך במסכים. הקשר נפרד מ-AppContext (כדי לא לשבור בדיקות שמדמות אותו).
// בלי ספק כל הטקסטים הם ברירות המחדל שבקוד (גרסת הדסקטופ, בדיקות). עריכה: מנהל, ורק במצב שרת
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { TEXTS } from '../data/siteTexts'
import { api, API_ENABLED } from '../utils/api'
import { fillText, normalizeTextOverrides } from '../utils/siteTexts'

const CACHE_KEY = 'kq_site_texts'

function readCache() {
  try {
    return normalizeTextOverrides(JSON.parse(localStorage.getItem(CACHE_KEY)), TEXTS)
  } catch {
    return {}
  }
}

function writeCache(overrides) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(overrides))
  } catch {
    // אחסון חסום או מלא: המסך עובד גם בלי מטמון
  }
}

// מזהה לא מוכר מוצג כמות שהוא, כדי שהטעות תהיה נראית ולא תקרוס
export function templateOf(overrides, id) {
  return overrides[id] ?? TEXTS[id] ?? id
}

const DEFAULTS = {
  overrides: {},
  editMode: false,
  canEdit: false,
  setEditMode: () => {},
  editing: null,
  openEditor: () => {},
  closeEditor: () => {},
  save: async () => ({ error: 'עריכת טקסטים אינה זמינה' }),
  reset: async () => ({ error: 'עריכת טקסטים אינה זמינה' }),
  template: id => templateOf({}, id),
  t: (id, values) => fillText(templateOf({}, id), values),
}

const TextsContext = createContext(DEFAULTS)

export function TextsProvider({ user, children }) {
  const [overrides, setOverrides] = useState(readCache)
  const [wantsEdit, setWantsEdit] = useState(false)
  const [editing, setEditing] = useState(null)

  const canEdit = API_ENABLED && user?.role === 'admin'
  const editMode = canEdit && wantsEdit

  useEffect(() => {
    if (!API_ENABLED) return undefined
    let cancelled = false
    api.get('/texts').then(result => {
      if (cancelled || !result.ok) return
      const next = normalizeTextOverrides(result.data?.texts, TEXTS)
      setOverrides(next)
      writeCache(next)
    })
    return () => { cancelled = true }
  }, [])

  const setEditMode = useCallback(on => {
    setWantsEdit(Boolean(on))
    if (!on) setEditing(null)
  }, [])
  const openEditor = useCallback(id => setEditing(id), [])
  const closeEditor = useCallback(() => setEditing(null), [])

  const apply = useCallback((id, text) => {
    setOverrides(current => {
      const next = { ...current }
      if (text === null) delete next[id]
      else next[id] = text
      writeCache(next)
      return next
    })
  }, [])

  const save = useCallback(async (id, text) => {
    const result = await api.put(`/admin/texts/${id}`, { text })
    if (!result.ok) return { error: result.error }
    apply(id, result.data?.changed === false ? null : (result.data?.text ?? text))
    return { ok: true }
  }, [apply])

  const reset = useCallback(async id => {
    const result = await api.delete(`/admin/texts/${id}`)
    if (!result.ok) return { error: result.error }
    apply(id, null)
    return { ok: true }
  }, [apply])

  // לחיצה על טקסט (או על כפתור שיש בו טקסט אחד) פותחת את העורך במקום להפעיל אותו.
  // Ctrl/Alt/Meta + לחיצה פועלות כרגיל, כדי שאפשר יהיה להשתמש באתר גם במצב עריכה
  useEffect(() => {
    if (!editMode) return undefined
    function intercept(event) {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const target = event.target
      if (!(target instanceof Element) || target.closest('[data-edit-ui]')) return
      let span = target.closest('[data-text-id]')
      if (!span) {
        const control = target.closest('button, a, [role="button"]')
        const spans = control ? control.querySelectorAll('[data-text-id]') : []
        if (spans.length === 1) span = spans[0]
      }
      if (!span) return
      event.preventDefault()
      event.stopPropagation()
      setEditing(span.dataset.textId)
    }
    document.addEventListener('click', intercept, true)
    return () => document.removeEventListener('click', intercept, true)
  }, [editMode])

  const value = useMemo(() => ({
    overrides,
    editMode,
    canEdit,
    setEditMode,
    editing: editMode ? editing : null,
    openEditor,
    closeEditor,
    save,
    reset,
    template: id => templateOf(overrides, id),
    t: (id, values) => fillText(templateOf(overrides, id), values),
  }), [overrides, editMode, canEdit, setEditMode, editing, openEditor, closeEditor, save, reset])

  return <TextsContext.Provider value={value}>{children}</TextsContext.Provider>
}

export function useTexts() {
  return useContext(TextsContext)
}

// לתוויות נגישות, placeholder והודעות: מחרוזת מלאה (אפשר לערוך אותה דרך "כל הטקסטים")
export function useT() {
  return useContext(TextsContext).t
}
