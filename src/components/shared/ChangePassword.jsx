import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { API_ENABLED, api } from '../../utils/api'
import T from './T'
import { useT } from '../../context/TextsContext'

// שינוי סיסמה עצמי (רק באתר המקוון). משאיר מחובר את המכשיר הנוכחי ומנתק את האחרים
export default function ChangePassword() {
  const t = useT()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  if (!API_ENABLED) return null

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage(null)
    if (next.length < 6) return setMessage({ ok: false, text: t('profile.password.short') })
    if (next !== repeat) return setMessage({ ok: false, text: t('profile.password.mismatch') })
    setBusy(true)
    const response = await api.post('/auth/change-password', { currentPassword: current, newPassword: next })
    setBusy(false)
    if (!response.ok) return setMessage({ ok: false, text: response.error || t('profile.password.failed') })
    setCurrent('')
    setNext('')
    setRepeat('')
    setMessage({ ok: true, text: t('profile.password.done') })
  }

  return (
    <section className="edu-card mt-6 text-right" aria-labelledby="change-password-title">
      <h2 id="change-password-title" className="text-2xl font-bold text-slate-950"><T id="profile.password.title" /></h2>
      <form onSubmit={handleSubmit} className="mt-3 grid gap-3 sm:max-w-md">
        <input type="password" value={current} onChange={event => setCurrent(event.target.value)} autoComplete="current-password" aria-label={t('profile.password.current')} placeholder={t('profile.password.current')} className="input-field" />
        <input type="password" value={next} onChange={event => setNext(event.target.value)} autoComplete="new-password" aria-label={t('profile.password.new')} placeholder={t('profile.password.newPlaceholder')} className="input-field" />
        <input type="password" value={repeat} onChange={event => setRepeat(event.target.value)} autoComplete="new-password" aria-label={t('profile.password.repeat')} placeholder={t('profile.password.repeat')} className="input-field" />
        <div>
          <button type="submit" disabled={busy || !current || !next || !repeat} className="btn-secondary disabled:opacity-50">
            <KeyRound className="h-5 w-5" />
            <T id="profile.password.submit" />
          </button>
        </div>
      </form>
      {message && <p role="alert" className={`mt-3 text-base font-semibold ${message.ok ? 'text-emerald-700' : 'text-red-700'}`}>{message.text}</p>}
    </section>
  )
}
