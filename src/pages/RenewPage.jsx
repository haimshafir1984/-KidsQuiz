import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogOut, RefreshCw, UserRound } from 'lucide-react'
import { useApp } from '../context/AppContext'
import T from '../components/shared/T'
import { api } from '../utils/api'
import { formatAgorot } from '../utils/money'
import NedarimCheckout from '../components/shared/NedarimCheckout'
import CouponField from '../components/shared/CouponField'

// מסך חידוש מנוי (רק באתר המקוון): תלמיד שהמנוי שלו פג נשאר מחובר, בלי גישה לשאלות.
// כשהתשלום המקוון דולק בשרת (נדרים פלוס) אפשר לשלם כאן. אחרת פונים למנהל
export default function RenewPage() {
  const { user: currentUser, userDisplayName, logout, refreshUser } = useApp()
  // נרשם בלי ימי ניסיון שעוד לא נפתחה לו גישה: לא "המנוי הסתיים"
  const awaiting = Boolean(currentUser?.subscription?.awaitingAccess)
  const [billing, setBilling] = useState({ plans: [], payments: [], onlineEnabled: false, error: null })
  const [checking, setChecking] = useState(false)
  const [stillExpired, setStillExpired] = useState(false)
  const [freeBusy, setFreeBusy] = useState(false)
  const [freeError, setFreeError] = useState('')
  // קוד מחיר מוזל שהשרת אישר: { code, plan }
  const [discount, setDiscount] = useState(null)
  const paidPlans = billing.plans.filter(plan => plan.priceAgorot > 0)
  const freePlans = billing.plans.filter(plan => plan.priceAgorot === 0)
  // המסלול המוזל מוצג ראשון, כדי שיהיה מסומן בטופס התשלום
  const checkoutPlans = discount
    ? [{ ...discount.plan, couponCode: discount.code }, ...paidPlans.filter(plan => plan.id !== discount.plan.id)]
    : paidPlans

  useEffect(() => {
    let cancelled = false
    api.get('/billing').then(response => {
      if (cancelled) return
      if (response.ok) setBilling({ plans: response.data.plans, payments: response.data.payments, onlineEnabled: Boolean(response.data.onlineEnabled), error: null })
      else setBilling({ plans: [], payments: [], onlineEnabled: false, error: response.error })
    })
    return () => { cancelled = true }
  }, [])

  async function handleFreePlan(plan) {
    setFreeBusy(true)
    setFreeError('')
    const response = await api.post('/billing/free-plan', { planId: plan.id })
    if (!response.ok) {
      setFreeBusy(false)
      setFreeError(response.error)
      return
    }
    await refreshUser()
    setFreeBusy(false)
  }

  async function handleCheckAgain() {
    setChecking(true)
    setStillExpired(false)
    const user = await refreshUser()
    setChecking(false)
    if (user && !user.subscription?.valid) setStillExpired(true)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 text-right">
      <section className="edu-card">
        <h1 className="text-3xl font-bold text-slate-950"><T id={awaiting ? 'renew.title.awaiting' : 'renew.title.expired'} /></h1>
        <p className="mt-3 text-lg leading-8 text-slate-700">
          {userDisplayName ? `${userDisplayName}, ` : ''}
          <T id={awaiting ? 'renew.text.awaiting' : 'renew.text.expired'} />
        </p>
        <p className="mt-2 text-lg font-semibold text-slate-900">
          <T id={awaiting ? 'renew.how.awaiting' : 'renew.how.expired'} /> <T id={billing.onlineEnabled ? 'renew.how.online' : 'renew.how.admin'} />
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={handleCheckAgain} disabled={checking} className="btn-primary">
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
            <T id={checking ? 'renew.checking' : awaiting ? 'renew.check.awaiting' : 'renew.check.expired'} />
          </button>
          <Link to="/profile" className="btn-secondary">
            <UserRound className="h-5 w-5" aria-hidden="true" />
            <T id="renew.profile" />
          </Link>
          <button type="button" onClick={logout} className="btn-muted">
            <LogOut className="h-5 w-5" aria-hidden="true" />
            <T id="renew.logout" />
          </button>
        </div>
        {stillExpired && (
          <p role="status" className="mt-3 text-base font-semibold text-amber-800"><T id={awaiting ? 'renew.still.awaiting' : 'renew.still.expired'} /> <T id="renew.still.contact" /></p>
        )}
      </section>

      {billing.error && <p role="alert" className="text-base font-semibold text-red-700">{billing.error}</p>}

      <CouponField onlineEnabled={billing.onlineEnabled} onDiscount={setDiscount} onOpened={refreshUser} />

      {billing.onlineEnabled && checkoutPlans.length > 0 && <NedarimCheckout key={discount?.code || ''} plans={checkoutPlans} onPaid={refreshUser} />}

      {freePlans.length > 0 && (
        <section className="edu-card">
          <h2 className="text-2xl font-bold text-slate-950"><T id="renew.free.title" /></h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {freePlans.map(plan => (
              <button key={plan.id} type="button" onClick={() => handleFreePlan(plan)} disabled={freeBusy} className="btn-primary">
                {freeBusy ? <T id="renew.free.opening" /> : <T id="renew.free.button" values={{ name: plan.name, days: plan.durationDays }} />}
              </button>
            ))}
          </div>
          {freeError && <p role="alert" className="mt-3 text-base font-semibold text-red-700">{freeError}</p>}
        </section>
      )}

      {!billing.onlineEnabled && paidPlans.length > 0 && (
        <section className="edu-card">
          <h2 className="text-2xl font-bold text-slate-950"><T id="renew.plans.title" /></h2>
          <ul className="mt-4 space-y-3">
            {billing.plans.map(plan => (
              <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-lg font-bold text-slate-900">{plan.name}</span>
                <span className="text-base text-slate-700"><T id="renew.plan.price" values={{ price: formatAgorot(plan.priceAgorot), days: plan.durationDays }} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {billing.payments.length > 0 && (
        <section className="edu-card">
          <h2 className="text-2xl font-bold text-slate-950"><T id="renew.payments.title" /></h2>
          <ul className="mt-4 space-y-2">
            {billing.payments.filter(payment => payment.amountAgorot > 0).map(payment => (
              <li key={payment.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-2 text-base text-slate-700">
                <span>{new Date(payment.paidAt || payment.createdAt).toLocaleDateString('he-IL')}{payment.planName ? ` | ${payment.planName}` : ''}</span>
                <span>{formatAgorot(payment.amountAgorot)}{payment.status === 'cancelled' && <> <T id="renew.payments.cancelled" /></>}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
