import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, KeyRound, TriangleAlert } from 'lucide-react'
import T from '../components/shared/T'
import PasswordInput from '../components/shared/PasswordInput'
import { useT } from '../context/TextsContext'
import { usePageMeta } from '../utils/usePageMeta'
import { api } from '../utils/api'

const MIN_PASSWORD = 6

// האסימון מגיע אחרי # בכתובת (לא נשלח לשרת האתר). קוראים אותו פעם אחת ומוחקים אותו מהכתובת
function readToken() {
  const token = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token') || ''
  if (token) window.history.replaceState(null, '', window.location.pathname)
  return token
}

// בחירת סיסמה חדשה מהקישור שנשלח במייל
export default function ResetPasswordPage() {
  usePageMeta({ title: 'בחירת סיסמה חדשה | טוב לדעת', index: false })
  const t = useT()
  const [token] = useState(readToken)
  const [state, setState] = useState(token ? 'checking' : 'invalid')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) return undefined
    let cancelled = false
    api.post('/auth/reset-password/check', { token }).then(response => {
      if (!cancelled) setState(response.ok ? 'form' : 'invalid')
    })
    return () => { cancelled = true }
  }, [token])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (password.length < MIN_PASSWORD) {
      setError(t('reset.new.errorShort'))
      return
    }
    if (password !== confirm) {
      setError(t('reset.new.errorMismatch'))
      return
    }
    setSubmitting(true)
    const response = await api.post('/auth/reset-password', { token, password })
    setSubmitting(false)
    if (response.ok) {
      setState('done')
      return
    }
    // קישור שנוצל או שפג בזמן ההקלדה
    if (response.status === 400 && /הקישור/.test(response.error || '')) setState('invalid')
    else setError(response.error)
  }

  if (state === 'checking') {
    return <p className="mt-10 text-center text-lg font-semibold text-slate-600" role="status"><T id="reset.new.checking" /></p>
  }

  if (state === 'invalid') {
    return (
      <section className="edu-card mx-auto mt-8 max-w-lg text-right">
        <TriangleAlert className="h-10 w-10 text-amber-600" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold text-slate-950"><T id="reset.new.invalid.title" /></h1>
        <p className="mt-3 text-lg leading-8 text-slate-700"><T id="reset.new.invalid.text" /></p>
        <Link to="/forgot-password" className="btn-primary mt-5"><T id="reset.new.invalid.action" /></Link>
      </section>
    )
  }

  if (state === 'done') {
    return (
      <section className="edu-card mx-auto mt-8 max-w-lg text-right" aria-live="polite">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold text-slate-950"><T id="reset.new.done.title" /></h1>
        <p className="mt-3 text-lg leading-8 text-slate-700"><T id="reset.new.done.text" /></p>
        <Link to="/auth" className="btn-primary mt-5"><T id="reset.new.done.action" /></Link>
      </section>
    )
  }

  return (
    <section className="edu-card mx-auto mt-8 max-w-lg text-right">
      <KeyRound className="h-10 w-10 text-blue-700" aria-hidden="true" />
      <h1 className="mt-3 text-2xl font-bold text-slate-950"><T id="reset.new.title" /></h1>
      <p className="mt-2 text-lg leading-8 text-slate-700"><T id="reset.new.subtitle" /></p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="reset-password" className="mb-2 block text-base font-semibold text-slate-900"><T id="reset.new.password" /></label>
          <PasswordInput id="reset-password" value={password} onChange={event => setPassword(event.target.value)} placeholder={t('auth.field.passwordNewPlaceholder')} autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="reset-confirm" className="mb-2 block text-base font-semibold text-slate-900"><T id="reset.new.confirm" /></label>
          <PasswordInput id="reset-confirm" value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="new-password" />
        </div>
        {error && <p role="alert" className="text-base font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? <T id="reset.new.saving" /> : <T id="reset.new.submit" />}
        </button>
      </form>
    </section>
  )
}
