import { useEffect, useState } from 'react'
import { api } from '../../utils/api'
import { parseDays } from './adminShared'

// ברירות המחדל למנוי: ימי ניסיון בהרשמה ואורך מנוי רגיל. ערך לתלמיד מסוים נקבע בפאנל התלמיד
export default function SubscriptionDefaults({ settings, onSaved }) {
  const [trialDays, setTrialDays] = useState('')
  const [subscriptionDays, setSubscriptionDays] = useState('')
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!settings) return
    setTrialDays(String(settings.trialDays))
    setSubscriptionDays(String(settings.subscriptionDays))
  }, [settings])

  if (!settings) return null

  async function handleSave(event) {
    event.preventDefault()
    setMessage(null)
    const trial = parseDays(trialDays, 0)
    const subscription = parseDays(subscriptionDays, 1)
    if (trial === null || subscription === null) return setMessage({ ok: false, text: 'יש להזין מספר ימים תקין' })
    setBusy(true)
    const response = await api.put('/admin/subscription-settings', { trialDays: trial, subscriptionDays: subscription })
    setBusy(false)
    if (!response.ok) return setMessage({ ok: false, text: response.error })
    setMessage({ ok: true, text: 'ההגדרות נשמרו.' })
    onSaved(response.data.settings)
  }

  return (
    <details className="edu-card p-5 text-right">
      <summary className="cursor-pointer text-lg font-bold text-slate-950">
        ימי ניסיון ואורך מנוי (ניסיון: {settings.trialDays} ימים, מנוי: {settings.subscriptionDays} ימים)
      </summary>

      <form onSubmit={handleSave} noValidate className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">
          ימי ניסיון חינם בהרשמה
          <input value={trialDays} onChange={event => setTrialDays(event.target.value)} inputMode="numeric" className="input-field mt-1" />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          אורך מנוי רגיל (בימים)
          <input value={subscriptionDays} onChange={event => setSubscriptionDays(event.target.value)} inputMode="numeric" className="input-field mt-1" />
        </label>
        <div className="text-sm text-slate-600 sm:col-span-2">
          <p>ימי הניסיון חלים רק על מי שנרשם אחרי השמירה. מי שכבר רשום לא מושפע.</p>
          <p>אורך המנוי ממולא מראש כשפותחים גישה לתלמיד, ואפשר לשנות אותו לכל תלמיד.</p>
          {parseDays(trialDays, 0) === 0 && (
            <p className="mt-2 font-semibold text-amber-800">
              בלי ימי ניסיון, מי שנרשם לא יקבל גישה לשאלות עד שתפתחו לו אותה (בפאנל התלמיד).
            </p>
          )}
        </div>
        <div>
          <button type="submit" disabled={busy} className="btn-secondary disabled:opacity-50">{busy ? 'שומרים...' : 'שמירה'}</button>
        </div>
      </form>
      {message && <p role="status" className={`mt-2 text-sm font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>}
    </details>
  )
}
