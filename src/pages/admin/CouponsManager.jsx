import { useCallback, useEffect, useState } from 'react'
import { api } from '../../utils/api'
import { formatAgorot, parseShekels } from '../../utils/money'

const EMPTY = { code: '', kind: 'free', days: '', planId: '', price: '', maxUses: '', expiresOn: '' }
const isCount = (value, max) => Number.isInteger(value) && value >= 1 && value <= max
const hebrewDate = value => new Date(value).toLocaleDateString('he-IL')

function Field({ label, children }) {
  return (
    <label className="text-base font-semibold text-slate-700">
      {label}
      {children}
    </label>
  )
}

// קודי קופון: קוד שהמנהלת נותנת למי שהיא רוצה, לכניסה חינם או למחיר מוזל (מצב שרת בלבד)
export default function CouponsManager() {
  const [coupons, setCoupons] = useState([])
  const [plans, setPlans] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const paidPlans = plans.filter(plan => plan.active && plan.priceAgorot > 0)

  const load = useCallback(async () => {
    const [list, planList] = await Promise.all([api.get('/admin/coupons'), api.get('/admin/plans')])
    if (planList.ok) setPlans(planList.data.plans)
    if (list.ok) setCoupons(list.data.coupons)
    else setMessage({ ok: false, text: list.error })
  }, [])

  useEffect(() => { load() }, [load])

  const set = key => event => setForm(previous => ({ ...previous, [key]: event.target.value }))

  async function handleCreate(event) {
    event.preventDefault()
    setMessage(null)
    const free = form.kind === 'free'
    const maxUses = Number(form.maxUses)
    const durationDays = Number(form.days)
    const priceAgorot = parseShekels(form.price)
    if (form.code.trim().length < 3 || !isCount(maxUses, 10000)
      || (free ? !isCount(durationDays, 3660) : !form.planId || priceAgorot === null)) {
      return setMessage({ ok: false, text: 'יש למלא קוד (לפחות 3 תווים), את מה שהוא נותן וכמה תלמידות יוכלו להשתמש' })
    }
    setBusy(true)
    const response = await api.post('/admin/coupons', {
      code: form.code.trim(), kind: form.kind,
      ...(free ? { durationDays } : { planId: form.planId, priceAgorot }),
      maxUses, expiresOn: form.expiresOn || null,
    })
    setBusy(false)
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setForm(EMPTY)
    setMessage({ ok: true, text: 'הקוד נוצר. אפשר למסור אותו.' })
    load()
  }

  async function toggle(coupon) {
    const response = await api.patch(`/admin/coupons/${coupon.id}`, { active: !coupon.active })
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    load()
  }

  const gives = coupon => coupon.kind === 'free'
    ? `כניסה חינם ל-${coupon.durationDays} ימים`
    : `מחיר ${formatAgorot(coupon.priceAgorot)} במסלול ${coupon.planName}`

  return (
    <details className="edu-card p-5 text-right">
      <summary className="cursor-pointer text-lg font-bold text-slate-950">קודי קופון ({coupons.filter(coupon => coupon.active).length} פעילים)</summary>
      <p className="mt-2 text-sm text-slate-600">
        התלמידה מקישה את הקוד במסך פתיחת הגישה או חידוש המנוי. כל תלמידה יכולה להשתמש בכל קוד פעם אחת.
        קוד מחיר מוזל עובד רק בתשלום באשראי באתר. תשלום במזומן רושמים בכרטיס התלמידה.
      </p>

      <ul className="mt-3 space-y-2">
        {coupons.length === 0 && <li className="text-sm text-slate-500">עדיין לא נוצרו קודים.</li>}
        {coupons.map(coupon => (
          <li key={coupon.id} className="border-t border-slate-200 pt-2 text-base text-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={coupon.active ? '' : 'text-slate-400'}>
                <strong dir="ltr">{coupon.code}</strong>
                {` | ${gives(coupon)} | נוצל ${coupon.uses} מתוך ${coupon.maxUses}`}
                {coupon.expiresOn ? ` | עד ${hebrewDate(coupon.expiresOn)}` : ''}
                {coupon.active ? '' : ' | לא פעיל'}
              </span>
              <button type="button" onClick={() => toggle(coupon)} className="btn-muted px-3 py-1 text-sm">
                {coupon.active ? 'השבתה' : 'הפעלה'}
              </button>
            </div>
            {coupon.redemptions.length > 0 && (
              <ul className="mr-4 mt-1 text-sm text-slate-600">
                {coupon.redemptions.map((item, index) => (
                  <li key={index}>{item.name} {item.email} ({hebrewDate(item.at)})</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={handleCreate} className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="הקוד">
          <input value={form.code} onChange={set('code')} maxLength={30} dir="ltr" autoComplete="off" className="input-field mt-1" />
        </Field>
        <Field label="מה הקוד נותן">
          <select value={form.kind} onChange={set('kind')} className="input-field mt-1">
            <option value="free">כניסה חינם</option>
            <option value="price">מחיר מוזל</option>
          </select>
        </Field>
        {form.kind === 'free' ? (
          <Field label="מספר ימי גישה">
            <input value={form.days} onChange={set('days')} inputMode="numeric" className="input-field mt-1" />
          </Field>
        ) : (
          <>
            <Field label="לאיזה מסלול">
              <select value={form.planId} onChange={set('planId')} className="input-field mt-1">
                <option value="">בחרו מסלול</option>
                {paidPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} ({formatAgorot(plan.priceAgorot)})</option>)}
              </select>
            </Field>
            <Field label="המחיר עם הקוד (בשקלים)">
              <input value={form.price} onChange={set('price')} inputMode="decimal" className="input-field mt-1" />
            </Field>
          </>
        )}
        <Field label="כמה תלמידות יוכלו להשתמש">
          <input value={form.maxUses} onChange={set('maxUses')} inputMode="numeric" className="input-field mt-1" />
        </Field>
        <Field label="תקף עד (לא חובה)">
          <input type="date" value={form.expiresOn} onChange={set('expiresOn')} className="input-field mt-1" />
        </Field>
        <button type="submit" disabled={busy} className="btn-secondary self-end disabled:opacity-50">יצירת קוד</button>
      </form>
      {message && <p role="status" className={`mt-2 text-sm font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>}
    </details>
  )
}
