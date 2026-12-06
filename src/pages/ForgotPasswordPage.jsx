import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Mail } from 'lucide-react'
import T from '../components/shared/T'
import { useT } from '../context/TextsContext'
import { usePageMeta } from '../utils/usePageMeta'
import { api } from '../utils/api'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// "שכחתי סיסמה": שולחים למייל קישור לבחירת סיסמה חדשה. התשובה זהה בין אם המייל רשום ובין אם לא
export default function ForgotPasswordPage() {
  usePageMeta({ title: 'שכחתי סיסמה | טוב לדעת', index: false })
  const t = useT()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const address = email.trim()
    if (!EMAIL_PATTERN.test(address)) {
      setError(t('reset.forgot.errorEmail'))
      return
    }
    setSubmitting(true)
    const response = await api.post('/auth/forgot-password', { email: address })
    setSubmitting(false)
    if (!response.ok) {
      setError(response.error)
      return
    }
    setSentTo(address)
  }

  if (sentTo) {
    return (
      <section className="edu-card mx-auto mt-8 max-w-lg text-right" aria-live="polite">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-bold text-slate-950"><T id="reset.forgot.sent.title" /></h1>
        <p className="mt-3 text-lg leading-8 text-slate-700"><T id="reset.forgot.sent.text" values={{ email: <span dir="ltr" className="font-bold">{sentTo}</span> }} /></p>
        <Link to="/auth" className="btn-primary mt-5"><T id="reset.forgot.back" /></Link>
      </section>
    )
  }

  return (
    <section className="edu-card mx-auto mt-8 max-w-lg text-right">
      <Mail className="h-10 w-10 text-blue-700" aria-hidden="true" />
      <h1 className="mt-3 text-2xl font-bold text-slate-950"><T id="reset.forgot.title" /></h1>
      <p className="mt-2 text-lg leading-8 text-slate-700"><T id="reset.forgot.subtitle" /></p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="forgot-email" className="mb-2 block text-base font-semibold text-slate-900"><T id="reset.forgot.email" /></label>
          <input
            id="forgot-email"
            type="email"
            dir="ltr"
            value={email}
            onChange={event => setEmail(event.target.value)}
            autoComplete="email"
            className="input-field text-left"
          />
        </div>
        {error && <p role="alert" className="text-base font-semibold text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? <T id="reset.forgot.sending" /> : <T id="reset.forgot.submit" />}
          </button>
          <Link to="/auth" className="btn-muted"><T id="reset.forgot.back" /></Link>
        </div>
      </form>
    </section>
  )
}
