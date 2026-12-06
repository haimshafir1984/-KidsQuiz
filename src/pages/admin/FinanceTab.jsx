import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { api } from '../../utils/api'
import { PAYMENT_METHOD_LABELS, formatAgorot } from '../../utils/money'
import PaymentReviews from './PaymentReviews'

const STATUS_OPTIONS = [
  ['paid', 'שולמו'],
  ['cancelled', 'בוטלו'],
  ['all', 'שולמו ובוטלו'],
  ['pending', 'נפתחו ולא הושלמו'],
]
const METHOD_OPTIONS = [
  ['all', 'כל האמצעים'],
  ['online', 'תשלום מקוון'],
  ['manual', 'רישום ידני (כל סוגיו)'],
  ['bank_transfer', 'העברה בנקאית'],
  ['cash', 'מזומן'],
  ['check', 'צ\'ק'],
  ['other', 'אחר'],
]
const STATUS_LABELS = { paid: 'שולם', cancelled: 'בוטל', pending: 'לא הושלם' }
const STATUS_TONES = { paid: 'text-emerald-700', cancelled: 'text-red-700', pending: 'text-slate-500' }
const EMPTY_FILTERS = { status: 'paid', method: 'all', from: '', to: '', search: '' }

const formatDate = value => (value ? new Date(value).toLocaleDateString('he-IL') : '')
const formatDateTime = value => (value
  ? new Date(value).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  : '')

function queryString(filters) {
  const params = new URLSearchParams()
  if (filters.status !== 'paid') params.set('status', filters.status)
  if (filters.method !== 'all') params.set('method', filters.method)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.search.trim()) params.set('q', filters.search.trim())
  const text = params.toString()
  return text ? `?${text}` : ''
}

function SummaryCard({ title, value, note }) {
  return (
    <div className="edu-card p-4 text-right">
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
      {note && <p className="mt-1 text-sm text-slate-600">{note}</p>}
    </div>
  )
}

// לשונית כספים: מי שילם ואיזה סכום, עם סינון וייצוא ל-Excel. לקריאה בלבד: רישום וביטול תשלום נעשים בפאנל התלמיד
export default function FinanceTab() {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  // החיפוש בטקסט נשלח אחרי שהקלדה נעצרת, כדי לא לפנות לשרת בכל אות
  const [applied, setApplied] = useState(EMPTY_FILTERS)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), filters.search === applied.search ? 0 : 400)
    return () => clearTimeout(timer)
  }, [filters, applied.search])

  const load = useCallback(async () => {
    setLoading(true)
    const response = await api.get(`/admin/finance${queryString(applied)}`)
    setLoading(false)
    if (response.ok) {
      setReport(response.data)
      setError('')
    } else {
      setError(response.error)
    }
  }, [applied])

  useEffect(() => { load() }, [load])

  const update = (key, value) => setFilters(previous => ({ ...previous, [key]: value }))
  const dateOrderBroken = Boolean(filters.from && filters.to && filters.from > filters.to)

  async function exportExcel() {
    setMessage(null)
    const response = await api.download(`/admin/finance/export${queryString(applied)}`)
    if (!response.ok) {
      setMessage({ ok: false, text: response.error })
      return
    }
    const url = URL.createObjectURL(response.blob)
    const link = document.createElement('a')
    link.href = url
    link.download = response.fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setMessage({ ok: true, text: 'קובץ Excel הורד.' })
  }

  const totals = report?.totals
  const filtered = report?.filtered

  return (
    <div className="flex flex-col gap-5 text-right">
      <PaymentReviews />

      {error && <p role="alert" className="text-base font-semibold text-red-700">{error}</p>}

      {totals && (
        <section aria-label="סיכום הכנסות" className="grid gap-3 sm:grid-cols-3">
          <SummaryCard title="החודש" value={formatAgorot(totals.monthAgorot)} note={`${totals.monthCount} תשלומים`} />
          <SummaryCard title="מתחילת השנה" value={formatAgorot(totals.yearAgorot)} note={`${totals.yearCount} תשלומים`} />
          <SummaryCard title="סך הכול" value={formatAgorot(totals.allAgorot)} note={`${totals.allCount} תשלומים`} />
        </section>
      )}

      <section className="edu-card p-5" aria-labelledby="finance-filters">
        <h2 id="finance-filters" className="text-lg font-bold text-slate-950">תשלומים</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-semibold text-slate-700">
            מתאריך
            <input type="date" className="input-field mt-1" value={filters.from} onChange={event => update('from', event.target.value)} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            עד תאריך
            <input type="date" className="input-field mt-1" value={filters.to} onChange={event => update('to', event.target.value)} />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            סטטוס
            <select className="input-field mt-1" value={filters.status} onChange={event => update('status', event.target.value)}>
              {STATUS_OPTIONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            אמצעי תשלום
            <select className="input-field mt-1" value={filters.method} onChange={event => update('method', event.target.value)}>
              {METHOD_OPTIONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            חיפוש
            <input type="search" className="input-field mt-1" placeholder="שם, מייל, טלפון או מספר עסקה" value={filters.search} onChange={event => update('search', event.target.value)} />
          </label>
        </div>
        {dateOrderBroken && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">תאריך ההתחלה מאוחר מתאריך הסיום.</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => setFilters(EMPTY_FILTERS)}>ניקוי הסינון</button>
          <button type="button" className="btn-primary" onClick={exportExcel} disabled={dateOrderBroken}>
            <Download className="h-4 w-4" aria-hidden="true" />
            ייצוא ל-Excel
          </button>
          {message && <p role="status" className={`text-sm font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-700'}`}>{message.text}</p>}
        </div>

        {filtered && (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-base text-slate-800" aria-live="polite">
            <strong>{filtered.count}</strong> תשלומים, סך הכול <strong>{formatAgorot(filtered.totalAgorot)}</strong>
            {filtered.count > 0 && ` (ממוצע ${formatAgorot(filtered.averageAgorot)}). `}
            {filtered.count > 0 && `מקוון: ${formatAgorot(filtered.onlineAgorot)} (${filtered.onlineCount}). ידני: ${formatAgorot(filtered.manualAgorot)} (${filtered.manualCount}).`}
          </p>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-right text-base">
            <thead>
              <tr className="border-b border-slate-200 text-sm text-slate-600">
                <th className="px-3 py-2">תאריך</th>
                <th className="px-3 py-2">שם</th>
                <th className="px-3 py-2">פרטי קשר</th>
                <th className="px-3 py-2">מסלול</th>
                <th className="px-3 py-2">סכום</th>
                <th className="px-3 py-2">אמצעי תשלום</th>
                <th className="px-3 py-2">סטטוס</th>
                <th className="px-3 py-2">הערה</th>
              </tr>
            </thead>
            <tbody>
              {(report?.payments || []).map(payment => (
                <tr key={payment.id} className="border-b border-slate-100 align-top">
                  <td className="whitespace-nowrap px-3 py-2">{formatDateTime(payment.at)}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{payment.name}</td>
                  <td className="px-3 py-2 text-sm text-slate-700">
                    <span className="block" dir="ltr">{payment.email}</span>
                    <span className="block" dir="ltr">{payment.phone}</span>
                  </td>
                  <td className="px-3 py-2">{payment.planName}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-semibold">
                    {formatAgorot(payment.amountAgorot)}
                    {payment.installments > 1 && <span className="block text-sm font-normal text-slate-600">{payment.installments} תשלומים</span>}
                  </td>
                  <td className="px-3 py-2">
                    {PAYMENT_METHOD_LABELS[payment.method] || payment.method}
                    {payment.transactionId && <span className="block text-sm text-slate-600" dir="ltr">{payment.transactionId}</span>}
                  </td>
                  <td className={`px-3 py-2 font-semibold ${STATUS_TONES[payment.status] || ''}`}>{STATUS_LABELS[payment.status] || payment.status}</td>
                  <td className="px-3 py-2 text-sm text-slate-700">{payment.note}</td>
                </tr>
              ))}
              {report && report.payments.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-600">{loading ? 'טוען...' : 'לא נמצאו תשלומים לפי הסינון.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {report?.truncated && <p className="mt-3 text-sm font-semibold text-amber-800">מוצגים 500 התשלומים האחרונים. כדי לראות את כולם, צמצמו את התאריכים או ייצאו ל-Excel.</p>}
      </section>

      {report && (
        <section className="edu-card p-5" aria-labelledby="expiring-title">
          <h2 id="expiring-title" className="text-lg font-bold text-slate-950">מנויים שמסתיימים בשבועיים הקרובים ({report.expiring.length})</h2>
          {report.expiring.length === 0 ? (
            <p className="mt-2 text-base text-slate-600">אין מנויים שמסתיימים בקרוב.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {report.expiring.map(student => (
                <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-base">
                  <span className="font-semibold text-slate-900">{student.name}</span>
                  <span className="text-sm text-slate-600" dir="ltr">{student.phone || student.email}</span>
                  <span className="text-sm text-slate-700">{student.status === 'trial' ? 'ניסיון' : 'מנוי'} עד {formatDate(student.until)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
