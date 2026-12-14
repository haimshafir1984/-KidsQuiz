import { useState } from 'react'
import { api } from '../../utils/api'
import { formatAgorot } from '../../utils/money'
import T from './T'

// שדה "יש לך קוד?" במסך פתיחת הגישה. קוד חינם פותח גישה מיד; קוד מחיר מעדכן את המחיר לתשלום
export default function CouponField({ onlineEnabled, onDiscount, onOpened }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [price, setPrice] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!code.trim() || busy) return
    setBusy(true)
    setError('')
    setPrice(null)
    onDiscount(null)
    const response = await api.post('/billing/coupon', { code: code.trim() })
    setBusy(false)
    if (!response.ok) return setError(response.error)
    if (response.data.kind === 'free') return onOpened()
    setPrice(response.data.plan)
    onDiscount({ code: response.data.code, plan: response.data.plan })
  }

  return (
    <section className="edu-card">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <label className="flex-1 text-lg font-semibold text-slate-800">
          <T id="renew.code.label" />
          <input value={code} onChange={event => setCode(event.target.value)} maxLength={40} dir="ltr" autoComplete="off" autoCapitalize="off" className="input-field mt-1" />
        </label>
        <button type="submit" disabled={busy} className="btn-primary">
          <T id={busy ? 'renew.code.checking' : 'renew.code.submit'} />
        </button>
      </form>
      {error && <p role="alert" className="mt-3 text-base font-semibold text-red-700">{error}</p>}
      {price && (
        <p role="status" className="mt-3 text-lg font-semibold text-emerald-700">
          <T id="renew.code.price" values={{ name: price.name, price: formatAgorot(price.priceAgorot), original: formatAgorot(price.originalPriceAgorot) }} />{' '}
          <T id={onlineEnabled ? 'renew.code.payHere' : 'renew.code.payAdmin'} />
        </p>
      )}
    </section>
  )
}
