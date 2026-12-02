import { useState } from 'react'
import { useTexts } from '../../context/TextsContext'
import { screenOf, TEXTS } from '../../data/siteTexts'
import { MAX_TEXT_LENGTH, placeholdersOf, validateTextOverride } from '../../utils/siteTexts'
import { useDialogA11y } from './useDialogA11y'

// חלון עריכה של טקסט אחד. כלי ניהול: הטקסטים בו קבועים ואינם ניתנים לעריכה
function EditorBody({ id }) {
  const { overrides, template, closeEditor, save, reset } = useTexts()
  const original = TEXTS[id]
  const isChanged = Object.hasOwn(overrides, id)
  const [draft, setDraft] = useState(template(id))
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialogRef = useDialogA11y(true, closeEditor)

  const checked = validateTextOverride(original, draft)
  const slots = placeholdersOf(original)

  async function run(action) {
    setBusy(true)
    setServerError('')
    const result = await action()
    setBusy(false)
    if (result.error) setServerError(result.error)
    else closeEditor()
  }

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/45 px-4 py-6" onClick={closeEditor} data-edit-ui>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="text-editor-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-right shadow-xl"
        onClick={event => event.stopPropagation()}
      >
        <h3 id="text-editor-title" className="text-xl font-bold text-slate-950">עריכת טקסט</h3>
        <p className="mt-1 text-sm text-slate-500">{screenOf(id)} · <span dir="ltr">{id}</span></p>

        <label htmlFor="text-editor-input" className="mt-4 block text-base font-semibold text-slate-800">הנוסח באתר</label>
        <textarea
          id="text-editor-input"
          rows={3}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          className="input-field mt-1 w-full"
        />
        <div className="mt-1 flex justify-between text-sm text-slate-500">
          <span dir="ltr">{draft.length} / {MAX_TEXT_LENGTH}</span>
          {slots.length > 0 && <span>משתנים שאפשר להשאיר: {slots.map(name => `{${name}}`).join(' ')}</span>}
        </div>
        {!checked.ok && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{checked.error}</p>}
        {serverError && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{serverError}</p>}

        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          <div className="font-semibold text-slate-700">הנוסח המקורי</div>
          <div className="mt-1">{original}</div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-start">
          <button
            type="button"
            className="btn-primary"
            disabled={!checked.ok || busy}
            onClick={() => run(() => save(id, draft))}
          >
            שמירה
          </button>
          {isChanged && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => reset(id))}>
              חזרה לנוסח המקורי
            </button>
          )}
          <button type="button" className="btn-muted" onClick={closeEditor}>ביטול</button>
        </div>
      </div>
    </div>
  )
}

export default function TextEditorDialog() {
  const { editing } = useTexts()
  if (!editing) return null
  return <EditorBody key={editing} id={editing} />
}
