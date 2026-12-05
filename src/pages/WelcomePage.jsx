import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Dot, GraduationCap, LineChart, Rocket } from 'lucide-react'
import DemoPresentation from '../components/shared/DemoPresentation'
import T from '../components/shared/T'
import { HOME_META } from '../data/seo'
import { usePageMeta } from '../utils/usePageMeta'
import { isDesktopRuntime } from '../utils/runtime'

const FEATURE_CARDS = [
  {
    icon: GraduationCap,
    id: 'welcome.feature.1',
  },
  {
    icon: Rocket,
    id: 'welcome.feature.2',
  },
  {
    icon: LineChart,
    id: 'welcome.feature.3',
  },
]

// עמודי הנחיתה הם קבצים סטטיים (ר' data/landingPages.js), ולכן קישור רגיל ולא ניווט של React
const LANDING_LINKS = [
  { href: '/hachana-leseminar', id: 'welcome.about.link.seminar' },
  { href: '/dinim-leseminar', id: 'welcome.about.link.dinim' },
  { href: '/tanach-leseminar', id: 'welcome.about.link.tanach' },
]

export default function WelcomePage() {
  const navigate = useNavigate()
  usePageMeta(HOME_META)

  return (
    <div className="page-shell justify-center lg:min-h-[78vh]">
      <section className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
        <div className="space-y-6 text-right">
          <div className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm ring-1 ring-slate-100">
            <Dot className="h-5 w-5 text-blue-600" />
            <T id="welcome.badge" />
          </div>

          <div className="space-y-4">
            <h1 className="text-3xl font-bold leading-tight text-slate-950 sm:text-5xl">
              <T id="welcome.title" />
            </h1>
            <p className="max-w-2xl text-lg leading-relaxed text-slate-700">
              <T id="welcome.subtitle" />
            </p>
          </div>

          {/* הכפתורים מיד אחרי הכותרת, כדי שבטלפון לא צריך לגלול כדי להתחיל */}
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-start">
            <button onClick={() => navigate('/auth?tab=register')} className="btn-primary w-full py-4 text-lg sm:w-auto">
              <ArrowLeft className="h-5 w-5" />
              <T id="welcome.cta.register" />
            </button>
            <button onClick={() => navigate('/auth')} className="btn-secondary w-full py-4 text-lg sm:w-auto">
              <T id="welcome.cta.login" />
            </button>
          </div>

          <div className="hidden rounded-3xl border border-blue-100 bg-gradient-to-l from-blue-50/70 via-white to-violet-50/70 p-5 shadow-sm lg:block">
            <div className="mb-2 text-sm font-semibold text-blue-700"><T id="welcome.demo.title" /></div>
            <p className="text-base leading-7 text-slate-700">
              <T id="welcome.demo.text" />
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURE_CARDS.map(card => {
              const Icon = card.icon

              return (
                <div key={card.id} className="edu-card p-5">
                  <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mb-2 text-lg font-semibold text-slate-900"><T id={`${card.id}.title`} /></h2>
                  <p className="text-base leading-6 text-slate-700"><T id={`${card.id}.description`} /></p>
                </div>
              )
            })}
          </div>
        </div>

        <DemoPresentation />
      </section>

      <section className="edu-card mt-8 text-right">
        <h2 className="text-2xl font-bold text-slate-950"><T id="welcome.about.title" /></h2>
        <p className="mt-2 text-lg leading-8 text-slate-700"><T id="welcome.about.text" /></p>
        {!isDesktopRuntime() && (
          <ul className="mt-3 space-y-2">
            {LANDING_LINKS.map(link => (
              <li key={link.href}>
                <a href={link.href} className="font-semibold text-blue-700 underline"><T id={link.id} /></a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
