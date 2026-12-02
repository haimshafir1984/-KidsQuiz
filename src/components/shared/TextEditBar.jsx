import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, X } from 'lucide-react'
import { useTexts } from '../../context/TextsContext'
import { SCREEN_LABELS, screenOf, TEXTS } from '../../data/siteTexts'
import { useDialogA11y } from './useDialogA11y'

// רשימת כל הטקסטים הניתנים לעריכה, לפי מסך, עם חיפוש. כך אפשר לערוך גם טקסט שלא נראה על המסך
function AllTexts({ onClose }) {
  const { overrides, template, openEditor } = useTexts()
  const [query, setQuery] = useState('')
  const dialogRef = useDialogA11y(true, onClose)

  const groups = useMemo(() => {
    const needle = query.trim()
    const result = new Map()
    for (const id of Object.keys(TEXTS)) {
      const text = template(id)
      if (needle && !text.includes(needle) && !id.includes(needle)) continue
      const label = screenOf(id)
      if (!result.has(label)) result.set(label, [])
      result.get(label).push({ id, text })
    }
    const order = Object.values(SCREEN_LABELS)
    return [...result.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
  }, [query, template])

  function choose(id) {
    onClose()
    openEditor(id)
  }

  return (
    <div className="fixed inset-0 z-[125] flex items-end justify-center bg-slate-950/45 sm:items-center sm:px-4 sm:py-6" onClick={onClose} data-edit-ui>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-texts-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-t-2xl border border-slate-200 bg-white p-5 text-right shadow-xl sm:rounded-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 id="all-texts-title" className="text-xl font-bold text-slate-950">כל הטקסטים</h3>
          <button type="button" className="btn-muted px-3 py-2" onClick={onClose} aria-label="סגירה"><X className="h-5 w-5" /></button>
        </div>
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="חיפוש לפי מילה"
          aria-label="חיפוש טקסט"
          className="input-field mt-3 w-full"
        />
        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pb-2">
          {groups.length === 0 && <p className="text-slate-600">לא נמצא טקסט מתאים.</p>}
          {groups.map(([label, items]) => (
            <section key={label}>
              <h4 className="text-sm font-bold text-slate-500">{label}</h4>
              <ul className="mt-1 space-y-1">
                {items.map(item => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => choose(item.id)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-right text-base hover:bg-slate-50"
                    >
                      {Object.hasOwn(overrides, item.id) && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs font-bold text-amber-800">שונה</span>}
                      {item.text}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function TextEditBar() {
  const { editMode, setEditMode } = useTexts()
  const [listOpen, setListOpen] = useState(false)
  const navigate = useNavigate()
  if (!editMode) return null

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-[110] border-t border-amber-300 bg-amber-50 px-4 py-3 shadow-float" data-edit-ui role="region" aria-label="מצב עריכת טקסטים">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-base font-semibold text-amber-900">
            <Pencil className="h-5 w-5" />
            מצב עריכה: לחצו על טקסט כדי לשנות אותו
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary px-4 py-2 text-base" onClick={() => navigate('/welcome')}>עמוד הפתיחה</button>
            <button type="button" className="btn-secondary px-4 py-2 text-base" onClick={() => navigate('/auth')}>כניסה והרשמה</button>
            <button type="button" className="btn-secondary px-4 py-2 text-base" onClick={() => setListOpen(true)}>כל הטקסטים</button>
            <button type="button" className="btn-primary px-4 py-2 text-base" onClick={() => setEditMode(false)}>יציאה ממצב עריכה</button>
          </div>
        </div>
      </div>
      {listOpen && <AllTexts onClose={() => setListOpen(false)} />}
    </>
  )
}
