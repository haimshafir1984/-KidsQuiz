import { useState } from 'react'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import { LEGAL_LIMITS, LEGAL_PAGE_LABELS } from '../../utils/legalContent'
import { useLegalContent } from '../../utils/useLegalContent'

// לשונית "דפים משפטיים": תנאי שימוש, מדיניות פרטיות והצהרת נגישות
export default function LegalTab({ pushToast }) {
  const { content, error, reload, save, reset } = useLegalContent()
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  if (!content) {
    return (
      <div className="edu-card p-6 text-right">
        <p className="text-base text-slate-700">{error || 'טוען...'}</p>
        {error && <button type="button" className="btn-primary mt-3" onClick={reload}>נסו שוב</button>}
      </div>
    )
  }

  const current = draft || content
  const change = patch => setDraft({ ...current, ...patch })
  const changePage = (key, patch) => change({ pages: { ...current.pages, [key]: { ...current.pages[key], ...patch } } })

  async function run(action, message) {
    setBusy(true)
    const result = await action()
    setBusy(false)
    if (result.error) {
      pushToast(result.error, 'error', 'שגיאת שמירה')
      return
    }
    setDraft(null)
    pushToast(message, 'success', 'שמירה בוצעה')
  }

  return (
    <div className="flex flex-col gap-5 text-right">
      <section className="edu-card flex flex-col gap-3 p-6">
        <h2 className="text-xl font-bold text-slate-950">הדפים המשפטיים</h2>
        <p className="text-base text-slate-700">
          שורה ריקה מפרידה בין פסקאות, ושורה שמתחילה ב-## היא כותרת. במקום {'{operator}'} יופיע שם הגוף המפעיל, ובמקום {'{contact}'} כתובת הפניות.
        </p>
        <label className="text-base font-semibold text-slate-700">
          שם הגוף המפעיל את האתר
          <input className="input-field mt-1" maxLength={LEGAL_LIMITS.operator} value={current.operator} onChange={event => change({ operator: event.target.value })} />
        </label>
        <label className="text-base font-semibold text-slate-700">
          כתובת לפניות (מייל או טלפון)
          <input className="input-field mt-1" maxLength={LEGAL_LIMITS.contact} value={current.contact} onChange={event => change({ contact: event.target.value })} />
        </label>
        <label className="flex items-center gap-3 text-lg font-semibold text-slate-900">
          <input type="checkbox" className="h-5 w-5" checked={!current.draft} onChange={event => change({ draft: !event.target.checked })} />
          הנוסח סופי ומאושר (מסיר את הסימון &quot;טיוטה&quot; ומאפשר לגוגל להציג את הדפים)
        </label>
      </section>

      {Object.entries(LEGAL_PAGE_LABELS).map(([key, label]) => (
        <details key={key} className="edu-card p-5">
          <summary className="cursor-pointer text-lg font-bold text-slate-950">{label}</summary>
          <div className="mt-4 flex flex-col gap-3">
            <label className="text-base font-semibold text-slate-700">
              כותרת הדף
              <input className="input-field mt-1" maxLength={LEGAL_LIMITS.title} value={current.pages[key].title} onChange={event => changePage(key, { title: event.target.value })} />
            </label>
            <label className="text-base font-semibold text-slate-700">
              תוכן הדף
              <textarea className="input-field mt-1 leading-7" rows={18} maxLength={LEGAL_LIMITS.body} value={current.pages[key].body} onChange={event => changePage(key, { body: event.target.value })} />
            </label>
          </div>
        </details>
      ))}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-float">
        <button type="button" className="btn-primary" disabled={!draft || busy} onClick={() => run(() => save(current), 'הדפים נשמרו.')}>שמירה</button>
        <button type="button" className="btn-secondary" disabled={!draft || busy} onClick={() => setDraft(null)}>ביטול השינויים</button>
        <button type="button" className="btn-muted" disabled={busy} onClick={() => setConfirmReset(true)}>החזרה לנוסח המקורי</button>
        {draft && <span className="text-base font-semibold text-amber-800">יש שינויים שלא נשמרו</span>}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="להחזיר את הנוסח המקורי?"
        message="כל השינויים שנשמרו בדפים המשפטיים יימחקו."
        confirmLabel="החזרה למקור"
        cancelLabel="ביטול"
        onConfirm={() => { setConfirmReset(false); run(reset, 'הנוסח המקורי הוחזר.') }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
