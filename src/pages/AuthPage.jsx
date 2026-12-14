import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, KeyRound, LineChart, Lock, Mail, Phone, UserPlus2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { isDesktopRuntime } from '../utils/runtime'
import { API_ENABLED } from '../utils/api'
import Turnstile, { TURNSTILE_SITE_KEY } from '../components/shared/Turnstile'
import T from '../components/shared/T'
import PasswordInput from '../components/shared/PasswordInput'
import { AUTH_META } from '../data/seo'
import { usePageMeta } from '../utils/usePageMeta'
import { useT } from '../context/TextsContext'
import { TANAKH_NEW_SUBJECT } from '../data/tanakhNewQuestions'

const FEATURE_CARDS = [
  { icon: UserPlus2, id: 'auth.feature.1' },
  { icon: LineChart, id: 'auth.feature.2' },
  { icon: Lock, id: 'auth.feature.3' },
]

// קישורי הדגמה: /auth?tab=register&start=tanakh-new מעביר אחרי ההרשמה ישר לנושא "תנך חדש"
const START_TARGETS = {
  'tanakh-new': { grade: 'grade-8', subject: TANAKH_NEW_SUBJECT },
}

function buildUsername(firstName, lastName) {
  return `${firstName || ''} ${lastName || ''}`.trim().replace(/\s+/g, ' ')
}

export default function AuthPage() {
  const [params] = useSearchParams()
  usePageMeta(AUTH_META)
  const t = useT()
  const desktop = isDesktopRuntime()
  const [authTab, setAuthTab] = useState(desktop ? 'login' : params.get('tab') === 'register' ? 'register' : 'login')
  const [loginIdentifier, setLoginIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [showExpired, setShowExpired] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)
  // המייל כבר רשום: מציעים לפתוח חשבון נוסף (תאומות, אחיות)
  const [emailExists, setEmailExists] = useState(false)
  const handleTurnstileToken = useCallback(token => setTurnstileToken(token), [])
  const [registerForm, setRegisterForm] = useState({
    firstName: '',
    lastName: '',
    city: '',
    username: '',
    password: '',
    phone: '',
    email: '',
  })

  const { login, register, setMode, chooseGrade, chooseSubject } = useApp()
  const startTarget = START_TARGETS[params.get('start')] || null
  const navigate = useNavigate()

  const generatedUsername = useMemo(() => {
    return buildUsername(registerForm.firstName, registerForm.lastName)
  }, [registerForm.firstName, registerForm.lastName])

  useEffect(() => {
    setRegisterForm((current) => ({
      ...current,
      username: generatedUsername,
    }))
  }, [generatedUsername])

  function resetForm() {
    setError('')
    setEmailExists(false)
    setShowExpired(false)
    setLoginIdentifier('')
    setPassword('')
    setRegisterForm({
      firstName: '',
      lastName: '',
      city: '',
        username: '',
      password: '',
        phone: '',
      email: '',
    })
  }

  function handleTabChange(tab) {
    if (desktop && tab === 'register') return
    setAuthTab(tab)
    resetForm()
  }

  function updateRegisterField(field, value) {
    if (field === 'email') setEmailExists(false)
    setRegisterForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  // באתר שואלים באיזו דרך להשתמש במערכת. בתוכנה המקומית, ובקישורי ההדגמה, ממשיכים ישר
  function goToLearning() {
    if (startTarget) {
      setMode(desktop ? 'offline' : 'online')
      chooseGrade(startTarget.grade)
      chooseSubject(startTarget.subject)
      navigate('/track')
      return
    }

    if (desktop) {
      setMode('offline')
      navigate('/age')
      return
    }

    navigate('/mode')
  }

  async function handleSubmit(event, anotherAccount = false) {
    event.preventDefault()
    setEmailExists(false)
    setError('')
    setShowExpired(false)

    if (authTab === 'login') {
      if (!loginIdentifier.trim() || !password.trim()) {
        setError(t('auth.error.loginMissing'))
        return
      }

      setSubmitting(true)
      const result = await login(loginIdentifier, password)
      setSubmitting(false)

      if (result.error) {
        if (result.expired) setShowExpired(true)
        else setError(result.error)
        return
      }

      const loggedUser = result.user
      if (loggedUser?.role === 'admin') {
        setMode(desktop ? 'offline' : 'online')
        navigate('/admin')
        return
      }

      goToLearning()
      return
    }

    if (desktop) {
      setError(t('auth.error.desktopRegister'))
      return
    }

    const requiredFields = [
      registerForm.firstName,
      registerForm.lastName,
      registerForm.password,
      registerForm.email,
    ]

    if (requiredFields.some((value) => !value.trim())) {
      setError(t('auth.error.requiredMissing'))
      return
    }

    if (!registerForm.username.trim()) {
      setError(t('auth.error.usernameAuto'))
      return
    }

    if (API_ENABLED && !termsAccepted) {
      setError(t('auth.error.terms'))
      return
    }

    if (API_ENABLED && TURNSTILE_SITE_KEY && !turnstileToken) {
      setError(t('auth.error.turnstile'))
      return
    }

    if (registerForm.password.trim().length < 6) {
      setError(t('auth.error.passwordShort'))
      return
    }

    setSubmitting(true)
    const result = await register({
      firstName: registerForm.firstName,
      lastName: registerForm.lastName,
      city: registerForm.city,
      username: registerForm.username,
      password: registerForm.password,
      phone: registerForm.phone,
      email: registerForm.email,
      acceptTerms: termsAccepted,
      turnstileToken,
      anotherAccount,
    })

    setSubmitting(false)

    if (result.error) {
      if (result.emailExists) setEmailExists(true)
      else setError(result.error)
      // אסימון Turnstile תקף לשימוש אחד בלבד
      setTurnstileToken('')
      setTurnstileReset(previous => previous + 1)
      return
    }

    goToLearning()
  }

  if (showExpired) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center">
        <section className="edu-card w-full max-w-lg text-right">
          <div className="mb-5 inline-flex rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-700">
            <T id="auth.expired.badge" />
          </div>
          <h1 className="text-3xl font-bold text-slate-950"><T id="auth.expired.title" /></h1>
          <p className="mt-3 leading-7 text-slate-600">
            <T id="auth.expired.text" />
          </p>
          <div className="mt-6">
            <button onClick={() => setShowExpired(false)} className="btn-secondary">
              <T id="auth.expired.back" />
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="page-shell justify-center lg:min-h-[78vh]">
      <section className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        {/* עמודת השיווק מוצגת רק במסך רחב; בטלפון הטופס הוא הדבר הראשון שרואים */}
        <section className="hidden space-y-6 text-right lg:block">
          <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-sky-50 to-violet-50 px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm ring-1 ring-sky-100">
            <CheckCircle2 className="h-4 w-4" />
            <T id="auth.badge" />
          </div>

          <div className="space-y-4">
            <h2 className="text-3xl font-bold leading-tight text-slate-950 sm:text-4xl">
              <T id={desktop ? 'auth.side.title.desktop' : authTab === 'login' ? 'auth.side.title.login' : 'auth.side.title.register'} />
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURE_CARDS.map((card) => {
              const Icon = card.icon

              return (
                <div key={card.id} className="rounded-2xl border border-white/70 bg-white/85 p-5 shadow-sm ring-1 ring-slate-100 backdrop-blur-sm">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-100 via-white to-violet-100 text-blue-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold text-slate-900"><T id={`${card.id}.title`} /></h3>
                  <p className="text-base leading-6 text-slate-700"><T id={`${card.id}.description`} /></p>
                </div>
              )
            })}
          </div>

          <div className="rounded-2xl border border-sky-100 bg-gradient-to-l from-white to-sky-50/60 p-5 text-right shadow-sm">
            <div className="mb-2 text-sm font-semibold text-slate-600"><T id="auth.side.after.label" /></div>
            <p className="text-base leading-7 text-slate-700">
              <T id={desktop ? 'auth.side.after.desktop' : authTab === 'login' ? 'auth.side.after.login' : 'auth.side.after.register'} />
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-2xl rounded-card-lg border border-white/80 bg-white/92 p-5 shadow-[0_18px_50px_-24px_rgba(37,99,235,0.28)] ring-1 ring-slate-100 backdrop-blur-sm sm:p-8">
          <div className="mb-5 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-violet-100 text-blue-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="text-right">
              <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">
                <T id={desktop ? 'auth.title.desktop' : authTab === 'login' ? 'auth.title.login' : 'auth.title.register'} />
              </h1>
              <p className="mt-2 text-base leading-7 text-slate-700">
                <T id={desktop ? 'auth.subtitle.desktop' : authTab === 'login' ? 'auth.subtitle.login' : 'auth.subtitle.register'} />
              </p>
            </div>
          </div>

          {!desktop ? (
            <div className="mb-6 flex rounded-xl border border-slate-200 bg-slate-50/80 p-1">
              {['login', 'register'].map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleTabChange(tab)}
                  aria-pressed={authTab === tab}
                  className={`flex-1 rounded-lg px-4 py-3.5 text-lg font-semibold transition-all ${
                    authTab === tab
                      ? 'bg-white text-blue-700 shadow-sm ring-1 ring-sky-100'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <T id={`auth.tab.${tab}`} />
                </button>
              ))}
            </div>
          ) : null}

          {desktop ? (
            <div className="mb-6 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-right text-base font-semibold text-amber-800">
              <T id="auth.desktopNotice" />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-5">
            {authTab === 'login' ? (
              <>
                <div>
                  <label htmlFor="auth-identifier" className="mb-2 block text-base font-semibold text-slate-900"><T id="auth.field.identifier" /></label>
                  <input id="auth-identifier"
                    type="text"
                    value={loginIdentifier}
                    onChange={(event) => setLoginIdentifier(event.target.value)}
                    placeholder={t('auth.field.identifierPlaceholder')}
                    autoComplete="username"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="mb-2 block text-base font-semibold text-slate-900"><T id="auth.field.password" /></label>
                  <PasswordInput id="auth-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={t('auth.field.passwordPlaceholder')}
                    autoComplete="current-password"
                  />
                </div>
                {API_ENABLED && !desktop && (
                  <p className="-mt-2 text-base">
                    <Link to="/forgot-password" className="font-semibold text-blue-700 underline underline-offset-2"><T id="auth.forgot.link" /></Link>
                  </p>
                )}
              </>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-firstName" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.firstName" /> <span className="text-red-700">*</span>
                  </label>
                  <input id="auth-firstName"
                    type="text"
                    value={registerForm.firstName}
                    onChange={(event) => updateRegisterField('firstName', event.target.value)}
                    autoComplete="given-name"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="auth-lastName" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.lastName" /> <span className="text-red-700">*</span>
                  </label>
                  <input id="auth-lastName"
                    type="text"
                    value={registerForm.lastName}
                    onChange={(event) => updateRegisterField('lastName', event.target.value)}
                    autoComplete="family-name"
                    className="input-field"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="auth-city" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.city" /> <span className="font-normal text-slate-600"><T id="auth.field.phoneOptional" /></span>
                  </label>
                  <input id="auth-city"
                    type="text"
                    value={registerForm.city}
                    onChange={(event) => updateRegisterField('city', event.target.value)}
                    autoComplete="address-level2"
                    className="input-field"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="auth-password-2" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.password" /> <span className="text-red-700">*</span>
                  </label>
                  <PasswordInput id="auth-password-2"
                    value={registerForm.password}
                    onChange={(event) => updateRegisterField('password', event.target.value)}
                    placeholder={t('auth.field.passwordNewPlaceholder')}
                    autoComplete="new-password"
                  />
                  <p className="mt-2 text-sm font-semibold text-slate-600">
                    <T id="auth.field.passwordHint" />
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="auth-email" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.email" /> <span className="text-red-700">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input id="auth-email"
                      type="email"
                      value={registerForm.email}
                      onChange={(event) => updateRegisterField('email', event.target.value)}
                      autoComplete="email"
                      className="input-field pr-11"
                      dir="ltr"
                      style={{ textAlign: 'right' }}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="auth-phone" className="mb-2 block text-base font-semibold text-slate-900">
                    <T id="auth.field.phone" /> <span className="font-normal text-slate-500"><T id="auth.field.phoneOptional" /></span>
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input id="auth-phone"
                      type="tel"
                      value={registerForm.phone}
                      onChange={(event) => updateRegisterField('phone', event.target.value)}
                      autoComplete="tel"
                      className="input-field pr-11"
                    />
                  </div>
                </div>

                {registerForm.username ? (
                  <div className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-base leading-7 text-slate-800 sm:col-span-2">
                    <T id="auth.username.preview" values={{ username: <strong>{registerForm.username}</strong> }} />
                    <div className="text-sm text-slate-600"><T id="auth.username.hint" /></div>
                  </div>
                ) : null}

                {API_ENABLED && (
                  <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base leading-7 text-slate-800 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={event => setTermsAccepted(event.target.checked)}
                      className="mt-1.5 h-5 w-5 shrink-0"
                    />
                    <span>
                      <T
                        id="auth.terms"
                        values={{
                          terms: <Link to="/terms" target="_blank" className="font-semibold text-blue-700 underline"><T id="auth.terms.link" /></Link>,
                          privacy: <Link to="/privacy" target="_blank" className="font-semibold text-blue-700 underline"><T id="auth.privacy.link" /></Link>,
                        }}
                      />
                    </span>
                  </label>
                )}

                {API_ENABLED && <Turnstile onToken={handleTurnstileToken} resetKey={turnstileReset} />}
              </div>
            )}

            {error ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-right text-base font-semibold text-red-700">
                {error}
              </div>
            ) : null}

            {emailExists ? (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-right text-base leading-7 text-amber-900">
                <p className="font-semibold"><T id="auth.shared.text" /></p>
                <button
                  type="button"
                  onClick={event => handleSubmit(event, true)}
                  disabled={submitting || Boolean(API_ENABLED && TURNSTILE_SITE_KEY && !turnstileToken)}
                  className="btn-secondary mt-3 w-full disabled:opacity-60"
                >
                  <T id="auth.shared.button" />
                </button>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 pt-2">
              <button type="submit" disabled={submitting} className="btn-primary w-full py-4 text-lg shadow-[0_16px_30px_-16px_rgba(37,99,235,0.55)] disabled:opacity-60">
                <T id={authTab === 'register' && !desktop ? 'auth.submit.register' : 'auth.submit.login'} />
                <ArrowLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/welcome')}
                className="btn-muted py-3 text-base"
              >
                <T id="auth.back" />
              </button>
            </div>
          </form>
        </section>
      </section>
    </div>
  )
}
