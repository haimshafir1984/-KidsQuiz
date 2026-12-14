import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { isDesktopRuntime } from '../utils/runtime'
import T from '../components/shared/T'

// השאלה שאחרי ההרשמה או הכניסה: באתר (און-ליין) או בתוכנה במחשב (אוף-ליין)
const MODES = [
  { value: 'online', emoji: '🌐', tone: 'bg-sky-50 text-sky-600', hover: 'hover:border-sky-300 hover:bg-sky-50/70' },
  { value: 'offline', emoji: '💾', tone: 'bg-amber-50 text-amber-600', hover: 'hover:border-amber-300 hover:bg-amber-50/70' },
]

export default function ModePage() {
  const { user, setMode, subscriptionBlocked } = useApp()
  const navigate = useNavigate()
  const desktop = isDesktopRuntime()

  // מי שאין לה עדיין גישה משלמת קודם, ואז חוזרת לכאן
  if (subscriptionBlocked) return <Navigate to="/renew" replace />

  function handleMode(mode) {
    setMode(mode)

    if (mode === 'offline' && !desktop) {
      navigate('/offline-download')
      return
    }

    navigate('/age')
  }

  return (
    <div className="page-shell min-h-[72vh] justify-center">
      <section className="page-hero">
        <h1 className="section-title"><T id="mode.title" /></h1>
        {user?.username && (
          <p className="section-subtitle mt-3">
            <T id="mode.username" values={{ username: <strong>{user.username}</strong> }} />
          </p>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {MODES.map(mode => (
          <button
            key={mode.value}
            onClick={() => handleMode(mode.value)}
            className={`edu-card border-2 text-right transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${mode.hover}`}
          >
            <div aria-hidden="true" className={`mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-4xl ${mode.tone}`}>
              {mode.emoji}
            </div>
            <div className="mb-2 text-2xl font-bold text-slate-950"><T id={`mode.${mode.value}.title`} /></div>
            <p className="text-lg leading-8 text-slate-700"><T id={`mode.${mode.value}.text`} /></p>
          </button>
        ))}
      </section>
    </div>
  )
}
