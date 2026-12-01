import { useCallback, useEffect, useState } from 'react'
import ConfirmDialog from '../../components/shared/ConfirmDialog'
import { api } from '../../utils/api'
import { formatAgorot } from '../../utils/money'

const REASONS = {
  unknown_ip: 'העדכון הגיע מכתובת שאינה ברשימת הכתובות של נדרים',
  missing_amount: 'בעדכון לא צוין סכום',
  amount_mismatch: 'הסכום בעדכון שונה מהסכום שנדרש',
  temporary: 'אין מספר אישור, ייתכן שהעסקה עוד לא חויבה',
  order_mismatch: 'מזהה העסקה לא תואם להזמנה',
  missing_id: 'בעדכון חסר מזהה עסקה',
  currency: 'העסקה לא בשקלים',
  not_pending: 'ההזמנה כבר לא ממתינה לתשלום',
  transaction_used: 'מזהה העסקה כבר שימש לתשלום אחר',
}

// תשלומים מקוונים שלא אושרו אוטומטית. מוצג רק כשיש כאלה
export default function PaymentReviews() {
  const [events, setEvents] = useState([])
  const [message, setMessage] = useState(null)
  const [confirming, setConfirming] = useState(null)

  const load = useCallback(async () => {
    const response = await api.get('/admin/payment-events')
    if (response.ok) setEvents(response.data.events || [])
  }, [])

  useEffect(() => { load() }, [load])

  async function decide(event, decision) {
    setConfirming(null)
    const response = await api.post(`/admin/payment-events/${event.id}/${decision}`, {})
    setMessage(response.ok
      ? { ok: true, text: decision === 'approve' ? 'התשלום אושר והמנוי עודכן.' : 'הרשומה נסגרה בלי לאשר.' }
      : { ok: false, text: response.error })
    load()
  }

  if (events.length === 0 && !message) return null

  return (
    <section className="edu-card border-2 border-amber-300 p-5 text-right" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-lg font-bold text-slate-950">תשלומים שממתינים לבדיקה ({events.length})</h2>
      <p className="mt-1 text-sm text-slate-600">לפני אישור, בודקים בממשק נדרים פלוס שהכסף באמת התקבל, ושהסכום והשם מתאימים.</p>
      <ul className="mt-3 space-y-3">
        {events.map(event => (
          <li key={event.id} className="border-t border-slate-200 pt-3 text-base text-slate-800">
            <p className="font-bold">{event.payerName} | {event.planName} | {formatAgorot(event.amountAgorot)}</p>
            <p className="text-sm text-amber-800">{REASONS[event.reason] || event.reason}</p>
            <p className="text-sm text-slate-600">
              {new Date(event.createdAt).toLocaleString('he-IL')}
              {event.data.ID ? ` | מזהה בנדרים: ${event.data.ID}` : ''}
              {event.data.Confirmation ? ` | אישור: ${event.data.Confirmation}` : ''}
              {event.data.Amount ? ` | סכום בעדכון: ${event.data.Amount}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {event.paymentStatus === 'pending' && <button type="button" onClick={() => setConfirming(event)} className="btn-secondary px-3 py-1 text-sm">אישור התשלום</button>}
              <button type="button" onClick={() => decide(event, 'dismiss')} className="btn-muted px-3 py-1 text-sm">סגירה בלי אישור</button>
            </div>
          </li>
        ))}
      </ul>
      {message && <p role="status" className={`mt-2 text-sm font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>}
      <ConfirmDialog
        open={Boolean(confirming)}
        title="לאשר את התשלום?"
        message={confirming ? `לאשר רק אחרי שבדקתם בנדרים פלוס ש-${formatAgorot(confirming.amountAgorot)} התקבלו מ-${confirming.payerName}. המנוי יוארך.` : ''}
        confirmLabel="בדקתי, לאשר"
        tone="primary"
        onConfirm={() => decide(confirming, 'approve')}
        onCancel={() => setConfirming(null)}
      />
    </section>
  )
}
