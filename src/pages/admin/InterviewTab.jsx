import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import { INTERVIEW_LIMITS } from '../../utils/interviewContent'
import { useInterviewContent } from '../../utils/useInterviewContent'

const move = (items, index, step) => {
  const next = [...items]
  ;[next[index], next[index + step]] = [next[index + step], next[index]]
  return next
}

function IconButton({ label, icon: Icon, onClick, disabled }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="btn-secondary px-3 py-2 disabled:opacity-40">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

// לשונית "שאלון הריאיון": עריכת הכותרות, החלקים והשאלות. אין תשובות ואין ציון
export default function InterviewTab({ pushToast }) {
  const { content, error, reload, save, reset } = useInterviewContent()
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  // { type: 'section', index } או { type: 'reset' }
  const [confirm, setConfirm] = useState(null)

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
  const changeSections = sections => change({ sections })
  const changeSection = (index, patch) => changeSections(current.sections.map((section, i) => (i === index ? { ...section, ...patch } : section)))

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

  function handleConfirm() {
    const pending = confirm
    setConfirm(null)
    if (pending.type === 'reset') run(reset, 'השאלון המקורי הוחזר.')
    else changeSections(current.sections.filter((_, i) => i !== pending.index))
  }

  return (
    <div className="flex flex-col gap-5 text-right">
      <section className="edu-card flex flex-col gap-3 p-6">
        <h2 className="text-xl font-bold text-slate-950">שאלון ההכנה לריאיון</h2>
        <p className="text-base text-slate-700">אין לשאלון תשובות או ציון, ומה שהתלמידות כותבות לא נשמר.</p>
        <label className="flex items-center gap-3 text-lg font-semibold text-slate-900">
          <input type="checkbox" className="h-5 w-5" checked={current.visible} onChange={event => change({ visible: event.target.checked })} />
          להציג את הפרק לתלמידות
        </label>
        <label className="text-base font-semibold text-slate-700">
          כותרת הפרק
          <input className="input-field mt-1" maxLength={INTERVIEW_LIMITS.title} value={current.title} onChange={event => change({ title: event.target.value })} />
        </label>
        <label className="text-base font-semibold text-slate-700">
          כותרת משנה
          <textarea className="input-field mt-1" rows={3} maxLength={INTERVIEW_LIMITS.note} value={current.note} onChange={event => change({ note: event.target.value })} />
        </label>
      </section>

      {current.sections.map((section, index) => (
        <details key={index} className="edu-card p-5">
          <summary className="cursor-pointer text-lg font-bold text-slate-950">
            {section.title || 'חלק בלי שם'} ({section.questions.length} שאלות)
          </summary>
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-base font-semibold text-slate-700">
                שם החלק
                <input className="input-field mt-1" maxLength={INTERVIEW_LIMITS.sectionTitle} value={section.title} onChange={event => changeSection(index, { title: event.target.value })} />
              </label>
              <IconButton label="העברת החלק למעלה" icon={ArrowUp} disabled={index === 0} onClick={() => changeSections(move(current.sections, index, -1))} />
              <IconButton label="העברת החלק למטה" icon={ArrowDown} disabled={index === current.sections.length - 1} onClick={() => changeSections(move(current.sections, index, 1))} />
              <IconButton label="מחיקת החלק" icon={Trash2} onClick={() => setConfirm({ type: 'section', index })} />
            </div>

            <ol className="flex flex-col gap-2">
              {section.questions.map((question, i) => (
                <li key={i} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <textarea
                    aria-label={`שאלה ${i + 1}`}
                    className="input-field sm:flex-1"
                    rows={question.includes('\n') ? 4 : 1}
                    maxLength={INTERVIEW_LIMITS.question}
                    value={question}
                    onChange={event => changeSection(index, { questions: section.questions.map((item, j) => (j === i ? event.target.value : item)) })}
                  />
                  <div className="flex justify-end gap-2">
                    <IconButton label={`העברת שאלה ${i + 1} למעלה`} icon={ArrowUp} disabled={i === 0} onClick={() => changeSection(index, { questions: move(section.questions, i, -1) })} />
                    <IconButton label={`העברת שאלה ${i + 1} למטה`} icon={ArrowDown} disabled={i === section.questions.length - 1} onClick={() => changeSection(index, { questions: move(section.questions, i, 1) })} />
                    <IconButton label={`מחיקת שאלה ${i + 1}`} icon={Trash2} onClick={() => changeSection(index, { questions: section.questions.filter((_, j) => j !== i) })} />
                  </div>
                </li>
              ))}
            </ol>

            <button type="button" className="btn-secondary self-start" onClick={() => changeSection(index, { questions: [...section.questions, ''] })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              הוספת שאלה
            </button>
          </div>
        </details>
      ))}

      <button type="button" className="btn-secondary self-start" onClick={() => changeSections([...current.sections, { title: 'חלק חדש', questions: [''] }])}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        הוספת חלק
      </button>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-float">
        <button type="button" className="btn-primary" disabled={!draft || busy} onClick={() => run(() => save(current), 'השאלון נשמר.')}>שמירה</button>
        <button type="button" className="btn-secondary" disabled={!draft || busy} onClick={() => setDraft(null)}>ביטול השינויים</button>
        <button type="button" className="btn-muted" disabled={busy} onClick={() => setConfirm({ type: 'reset' })}>החזרה לשאלון המקורי</button>
        {draft && <span className="text-base font-semibold text-amber-800">יש שינויים שלא נשמרו</span>}
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === 'reset' ? 'להחזיר את השאלון המקורי?' : 'למחוק את החלק?'}
        message={confirm?.type === 'reset' ? 'כל השינויים שנשמרו בשאלון יימחקו.' : 'החלק וכל השאלות שבו יוסרו. המחיקה תיכנס לתוקף אחרי שמירה.'}
        confirmLabel={confirm?.type === 'reset' ? 'החזרה למקור' : 'מחיקה'}
        cancelLabel="ביטול"
        onConfirm={handleConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
