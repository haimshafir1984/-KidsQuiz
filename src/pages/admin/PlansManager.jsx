import { useCallback, useEffect, useState } from 'react'
import { api } from '../../utils/api'
import { formatAgorot, parseShekels } from '../../utils/money'
import ConfirmDialog from '../../components/shared/ConfirmDialog'

const INSTALLMENT_CHOICES = Array.from({ length: 12 }, (_, index) => index + 1)
const isDays = value => Number.isInteger(value) && value >= 1 && value <= 3660

// מסלולי מנוי: שם, מחיר ותקופה. אפשר לערוך ולמחוק: כל תשלום שומר את הפרטים שלו, ולכן ההיסטוריה לא משתנה.
// את מספר התשלומים המרבי (בתשלום באשראי באתר) אפשר לשנות בכל זמן
export default function PlansManager() {
  const [plans, setPlans] = useState([])
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [days, setDays] = useState('')
  const [installments, setInstallments] = useState('1')
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  // המסלול שנמצא בעריכה { id, name, price, days }, והמסלול שממתין לאישור מחיקה
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    const response = await api.get('/admin/plans')
    if (response.ok) setPlans(response.data.plans)
    else setMessage({ ok: false, text: response.error })
  }, [])

  useEffect(() => { load() }, [load])

  async function handleCreate(event) {
    event.preventDefault()
    setMessage(null)
    const priceAgorot = parseShekels(price, { allowZero: true })
    const durationDays = Number(days)
    if (!name.trim() || priceAgorot === null || !isDays(durationDays)) {
      return setMessage({ ok: false, text: 'יש למלא שם, מחיר בשקלים ומספר ימים' })
    }
    setBusy(true)
    const response = await api.post('/admin/plans', { name, priceAgorot, durationDays, maxInstallments: Number(installments) })
    setBusy(false)
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setName('')
    setPrice('')
    setDays('')
    setInstallments('1')
    setMessage({ ok: true, text: 'המסלול נוסף.' })
    load()
  }

  function startEdit(plan) {
    setMessage(null)
    setEditing({ id: plan.id, name: plan.name, price: String(plan.priceAgorot / 100), days: String(plan.durationDays) })
  }

  const setEdit = key => event => setEditing(previous => ({ ...previous, [key]: event.target.value }))

  async function handleSave(event) {
    event.preventDefault()
    setMessage(null)
    const priceAgorot = parseShekels(editing.price, { allowZero: true })
    const durationDays = Number(editing.days)
    if (!editing.name.trim() || priceAgorot === null || !isDays(durationDays)) {
      return setMessage({ ok: false, text: 'יש למלא שם, מחיר בשקלים ומספר ימים' })
    }
    const response = await api.patch(`/admin/plans/${editing.id}`, { name: editing.name.trim(), priceAgorot, durationDays })
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setEditing(null)
    setMessage({ ok: true, text: 'המסלול עודכן.' })
    load()
  }

  async function handleDelete() {
    const plan = deleting
    setDeleting(null)
    setMessage(null)
    const response = await api.delete(`/admin/plans/${plan.id}`)
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setMessage({ ok: true, text: 'המסלול נמחק.' })
    load()
  }

  async function changeInstallments(plan, value) {
    const response = await api.patch(`/admin/plans/${plan.id}`, { maxInstallments: Number(value) })
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setMessage({ ok: true, text: 'מספר התשלומים עודכן.' })
    load()
  }

  async function toggle(plan) {
    const response = await api.patch(`/admin/plans/${plan.id}`, { active: !plan.active })
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    load()
  }

  return (
    <details className="edu-card p-5 text-right">
      <summary className="cursor-pointer text-lg font-bold text-slate-950">מסלולי מנוי ({plans.filter(plan => plan.active).length} פעילים)</summary>
      <p className="mt-2 text-sm text-slate-600">מסלולים פעילים מוצגים לתלמידים במסך חידוש המנוי. למנוי של חודשיים: 60 ימים.</p>

      <ul className="mt-3 space-y-2">
        {plans.length === 0 && <li className="text-sm text-slate-500">עדיין לא הוגדרו מסלולים.</li>}
        {plans.map(plan => editing?.id === plan.id ? (
          <li key={plan.id} className="border-t border-slate-200 pt-2">
            <form onSubmit={handleSave} className="grid gap-2 sm:grid-cols-5">
              <input value={editing.name} onChange={setEdit('name')} aria-label="שם המסלול בעריכה" maxLength={100} className="input-field sm:col-span-2" />
              <input value={editing.price} onChange={setEdit('price')} aria-label="מחיר בעריכה" inputMode="decimal" className="input-field" />
              <input value={editing.days} onChange={setEdit('days')} aria-label="מספר ימים בעריכה" inputMode="numeric" className="input-field" />
              <span className="flex gap-2">
                <button type="submit" className="btn-secondary px-3 py-1 text-sm">שמירה</button>
                <button type="button" onClick={() => setEditing(null)} className="btn-muted px-3 py-1 text-sm">ביטול</button>
              </span>
            </form>
          </li>
        ) : (
          <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-base text-slate-800">
            <span className={plan.active ? '' : 'text-slate-400'}>
              {plan.name} | {plan.priceAgorot === 0 ? 'ללא תשלום' : formatAgorot(plan.priceAgorot)} | {plan.durationDays} ימים{plan.active ? '' : ' | לא פעיל'}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-sm text-slate-600">
                עד
                <select value={plan.maxInstallments || 1} onChange={event => changeInstallments(plan, event.target.value)} aria-label={`מספר תשלומים מרבי במסלול ${plan.name}`} className="rounded-lg border border-slate-300 bg-white px-2 py-1">
                  {INSTALLMENT_CHOICES.map(count => <option key={count} value={count}>{count}</option>)}
                </select>
                תשלומים
              </label>
              <button type="button" onClick={() => toggle(plan)} className="btn-muted px-3 py-1 text-sm">
                {plan.active ? 'השבתה' : 'הפעלה'}
              </button>
              <button type="button" onClick={() => startEdit(plan)} className="btn-muted px-3 py-1 text-sm">עריכה</button>
              <button type="button" onClick={() => setDeleting(plan)} className="btn-muted px-3 py-1 text-sm text-red-700">מחיקה</button>
            </span>
          </li>
        ))}
      </ul>

      <form onSubmit={handleCreate} className="mt-4 grid gap-2 sm:grid-cols-5">
        <input value={name} onChange={event => setName(event.target.value)} aria-label="שם המסלול" placeholder="שם המסלול" maxLength={100} className="input-field" />
        <input value={price} onChange={event => setPrice(event.target.value)} aria-label="מחיר בשקלים" placeholder="מחיר בשקלים (0 = ללא תשלום)" inputMode="decimal" className="input-field" />
        <input value={days} onChange={event => setDays(event.target.value)} aria-label="מספר ימים" placeholder="מספר ימים" inputMode="numeric" className="input-field" />
        <select value={installments} onChange={event => setInstallments(event.target.value)} aria-label="מספר תשלומים מרבי" className="input-field">
          {INSTALLMENT_CHOICES.map(count => <option key={count} value={count}>{count === 1 ? 'תשלום אחד' : `עד ${count} תשלומים`}</option>)}
        </select>
        <button type="submit" disabled={busy} className="btn-secondary disabled:opacity-50">הוספת מסלול</button>
      </form>
      {message && <p role="status" className={`mt-2 text-sm font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="למחוק את המסלול?"
        message={deleting ? `"${deleting.name}" יימחק, וגם קודי הנחה שנוצרו עבורו ועוד לא נוצלו. תשלומים שכבר נרשמו נשארים.` : ''}
        confirmLabel="מחיקת המסלול"
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </details>
  )
}
