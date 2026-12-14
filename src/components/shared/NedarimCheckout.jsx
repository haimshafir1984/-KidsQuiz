import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../utils/api'
import { formatAgorot } from '../../utils/money'
import { useT } from '../../context/TextsContext'
import T from './T'

export const NEDARIM_ORIGIN = 'https://www.matara.pro'
const FRAME_URL = `${NEDARIM_ORIGIN}/nedarimplus/iframe/v3/?language=he`
const MIN_INSTALLMENT_AGOROT = 500
const POLL_MS = 3000
const POLL_TRIES = 20

export const installmentOptions = plan => {
  if (!plan) return [1]
  const max = Math.max(1, Math.min(plan.maxInstallments || 1, Math.floor(plan.priceAgorot / MIN_INSTALLMENT_AGOROT)))
  return Array.from({ length: max }, (_, index) => index + 1)
}

// תשלום באשראי בטופס של נדרים פלוס. פרטי הכרטיס מוקלדים אצלם בלבד.
// הדפדפן לא קובע אם שולם: אחרי התשלום שואלים את השרת שלנו, שמקבל את האישור ישירות מנדרים
export default function NedarimCheckout({ plans, onPaid }) {
  const t = useT()
  const [planId, setPlanId] = useState(plans[0]?.id || '')
  const [installments, setInstallments] = useState(1)
  const [order, setOrder] = useState(null)
  const [phase, setPhase] = useState('choose') // choose | pay | waiting | pending | done
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [consent, setConsent] = useState(false)
  const [height, setHeight] = useState(420)
  const frameRef = useRef(null)
  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid

  const plan = plans.find(item => item.id === planId) || plans[0]
  const options = installmentOptions(plan)

  const sendPayment = useCallback(() => {
    if (!order) return
    frameRef.current?.contentWindow?.postMessage({
      Name: 'StartPayment',
      Value: { TransactionId: order.transactionId, Key: order.key, Methods: 'Card', ButtonText: 'תשלום' },
    }, NEDARIM_ORIGIN)
  }, [order])

  // מאזין אחד לכל הזמנה, ומוסר בסיום. מקבלים הודעות רק מהטופס של נדרים
  useEffect(() => {
    if (!order) return undefined
    function handleMessage(event) {
      if (event.origin !== NEDARIM_ORIGIN || event.source !== frameRef.current?.contentWindow) return
      const { Name, Value } = event.data || {}
      if (Name === 'Ready') sendPayment()
      else if (Name === 'Height' && Number.parseInt(Value, 10) > 0) setHeight(Number.parseInt(Value, 10) + 15)
      else if (Name === 'Back') {
        setOrder(null)
        setPhase('choose')
      } else if (Name === 'TransactionResponse' && Value?.Status === 'OK') setPhase('waiting')
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [order, sendPayment])

  useEffect(() => {
    if (phase !== 'waiting' || !order) return undefined
    let cancelled = false
    let tries = 0
    let timer = null
    async function check() {
      tries += 1
      const response = await api.get(`/billing/orders/${order.paymentId}`)
      if (cancelled) return
      if (response.ok && response.data.status === 'paid') {
        setPhase('done')
        onPaidRef.current?.()
      } else if ((response.ok && response.data.review) || tries >= POLL_TRIES) setPhase('pending')
      else timer = setTimeout(check, POLL_MS)
    }
    check()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [phase, order])

  async function handleStart(event) {
    event.preventDefault()
    if (!plan || busy) return
    if (!consent) return setError(t('renew.pay.consentError'))
    setBusy(true)
    setError(null)
    const response = await api.post('/billing/orders', { planId: plan.id, installments, ...(plan.couponCode ? { couponCode: plan.couponCode } : {}) })
    setBusy(false)
    if (!response.ok) return setError(response.error)
    setOrder(response.data)
    setPhase('pay')
  }

  return (
    <section className="edu-card" aria-labelledby="checkout-title">
      <h2 id="checkout-title" className="text-2xl font-bold text-slate-950"><T id="renew.pay.title" /></h2>

      {phase === 'choose' && (
        <form onSubmit={handleStart} className="mt-4 space-y-4">
          <fieldset className="space-y-3">
            <legend className="mb-2 text-lg font-semibold text-slate-800"><T id="renew.pay.choose" /></legend>
            {plans.map(item => (
              <label key={item.id} className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-4 py-3 ${item.id === plan?.id ? 'border-blue-600 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                <span className="flex items-center gap-3">
                  <input type="radio" name="plan" checked={item.id === plan?.id} onChange={() => { setPlanId(item.id); setInstallments(1) }} className="h-5 w-5" />
                  <span className="text-lg font-bold text-slate-900">{item.name}</span>
                </span>
                <span className="text-base text-slate-700"><T id="renew.plan.price" values={{ price: formatAgorot(item.priceAgorot), days: item.durationDays }} /></span>
              </label>
            ))}
          </fieldset>

          {options.length > 1 && (
            <label className="block text-lg font-semibold text-slate-800">
              <T id="renew.pay.installments" />
              <select value={installments} onChange={event => setInstallments(Number(event.target.value))} className="input-field mt-1">
                {options.map(count => <option key={count} value={count}>{count === 1 ? t('renew.pay.single') : t('renew.pay.many', { count })}</option>)}
              </select>
            </label>
          )}

          <label className="flex items-start gap-3 text-base leading-7 text-slate-800">
            <input type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); setError(null) }} className="mt-1.5 h-5 w-5 shrink-0" />
            <span>
              <T
                id="renew.pay.consent"
                values={{ terms: <Link to="/terms" target="_blank" className="font-semibold text-blue-700 underline"><T id="auth.terms.link" /></Link> }}
              />
            </span>
          </label>

          <button type="submit" disabled={busy} className="btn-primary w-full py-3.5 text-lg disabled:opacity-50 sm:w-auto">
            <T id={busy ? 'renew.pay.opening' : 'renew.pay.continue'} />
          </button>
          {error && <p role="alert" className="text-base font-semibold text-red-700">{error}</p>}
        </form>
      )}

      {order && phase === 'pay' && (
        <div className="mt-4">
          <iframe
            ref={frameRef}
            title={t('renew.pay.frame')}
            src={FRAME_URL}
            onLoad={sendPayment}
            scrolling="no"
            style={{ width: '100%', border: 'none', height }}
          />
          <button type="button" onClick={() => { setOrder(null); setPhase('choose') }} className="btn-muted mt-2"><T id="renew.pay.back" /></button>
        </div>
      )}

      {phase === 'waiting' && <p role="status" className="mt-4 text-lg font-semibold text-slate-800"><T id="renew.pay.waiting" /></p>}
      {phase === 'pending' && (
        <p role="status" className="mt-4 text-lg font-semibold text-amber-800"><T id="renew.pay.pending" /></p>
      )}
      {phase === 'done' && <p role="status" className="mt-4 text-lg font-semibold text-emerald-700"><T id="renew.pay.done" /></p>}
    </section>
  )
}
