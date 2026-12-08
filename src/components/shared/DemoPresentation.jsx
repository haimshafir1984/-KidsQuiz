import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import DemoTryout from './DemoTryout'
import T from './T'
import { useT } from '../../context/TextsContext'

const SLIDES = [
  {
    id: 'intro',
    eyebrow: 'demo.intro.eyebrow',
    title: 'demo.intro.title',
    description: 'demo.intro.description',
    tone: 'from-slate-700 via-blue-700 to-sky-700',
    icon: Sparkles,
    render: IntroSlide,
  },
  {
    id: 'question-multiple',
    eyebrow: 'demo.multiple.eyebrow',
    title: 'demo.multiple.title',
    description: 'demo.multiple.description',
    tone: 'from-slate-700 via-blue-700 to-teal-700',
    icon: Target,
    render: MultipleChoiceSlide,
  },
  {
    id: 'question-open',
    eyebrow: 'demo.open.eyebrow',
    title: 'demo.open.title',
    description: 'demo.open.description',
    tone: 'from-slate-700 via-indigo-700 to-blue-700',
    icon: BookOpenCheck,
    render: OpenQuestionSlide,
  },
  {
    id: 'profile',
    eyebrow: 'demo.profile.eyebrow',
    title: 'demo.profile.title',
    description: 'demo.profile.description',
    tone: 'from-slate-800 via-slate-700 to-blue-800',
    icon: LayoutDashboard,
    render: ProfileSlide,
  },
]

function IntroSlide() {
  const { contentStats } = useApp()

  return (
    <div className="demo-device demo-device--soft">
      <div className="demo-strip">
        <span className="demo-pill demo-pill--blue"><T id="demo.intro.pill1" /></span>
        <span className="demo-pill demo-pill--mint"><T id="demo.intro.pill2" /></span>
      </div>

      <div className="demo-kpi-grid">
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--blue">
            <Target className="h-4 w-4" />
          </div>
          <strong>{contentStats?.questions ?? '—'}</strong>
          <span><T id="demo.intro.questions" /></span>
        </article>
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--violet">
            <BarChart3 className="h-4 w-4" />
          </div>
          <strong>{contentStats?.topics ?? '—'}</strong>
          <span><T id="demo.intro.topics" /></span>
        </article>
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--amber">
            <Trophy className="h-4 w-4" />
          </div>
          <strong>5</strong>
          <span><T id="demo.intro.types" /></span>
        </article>
      </div>

      <div className="demo-feature-list">
        <div className="demo-feature-row">
          <span className="demo-feature-dot demo-feature-dot--blue" />
          <T id="demo.intro.row1" />
        </div>
        <div className="demo-feature-row">
          <span className="demo-feature-dot demo-feature-dot--mint" />
          <T id="demo.intro.row2" />
        </div>
        <div className="demo-feature-row">
          <span className="demo-feature-dot demo-feature-dot--amber" />
          <T id="demo.intro.row3" />
        </div>
      </div>
    </div>
  )
}

function MultipleChoiceSlide() {
  return (
    <div className="demo-device">
      <div className="demo-question-top">
        <span className="demo-pill demo-pill--blue"><T id="demo.multiple.pill" /></span>
        <span className="demo-pill demo-pill--muted"><T id="demo.multiple.number" /></span>
      </div>

      <div className="demo-progress">
        <span style={{ width: '58%' }} />
      </div>

      <div className="demo-question-card">
        <div className="demo-question-card__eyebrow"><T id="demo.multiple.group" /></div>
        <h3><T id="demo.multiple.question" /></h3>
      </div>

      <div className="demo-answer-grid">
        <div className="demo-answer demo-answer--active">
          <span>א</span>
          <T id="demo.multiple.answer1" />
        </div>
        <div className="demo-answer">
          <span>ב</span>
          <T id="demo.multiple.answer2" />
        </div>
        <div className="demo-answer">
          <span>ג</span>
          <T id="demo.multiple.answer3" />
        </div>
        <div className="demo-answer">
          <span>ד</span>
          <T id="demo.multiple.answer4" />
        </div>
      </div>

      <div className="demo-feedback">
        <CheckCircle2 className="h-4 w-4" />
        <T id="demo.multiple.feedback" />
      </div>
    </div>
  )
}

function OpenQuestionSlide() {
  return (
    <div className="demo-device">
      <div className="demo-question-top">
        <span className="demo-pill demo-pill--rose"><T id="demo.open.pill" /></span>
        <span className="demo-pill demo-pill--muted"><T id="demo.open.number" /></span>
      </div>

      <div className="demo-progress">
        <span style={{ width: '31%' }} />
      </div>

      <div className="demo-question-card">
        <div className="demo-question-card__eyebrow"><T id="demo.open.group" /></div>
        <h3><T id="demo.open.question" /></h3>
      </div>

      <div className="demo-open-box">
        <div className="demo-open-box__label"><T id="demo.open.label" /></div>
        <div className="demo-open-box__value"><T id="demo.open.value" /></div>
      </div>

      <div className="demo-feedback demo-feedback--soft">
        <BookOpenCheck className="h-4 w-4" />
        <T id="demo.open.feedback" />
      </div>
    </div>
  )
}

function ProfileSlide() {
  return (
    <div className="demo-device">
      <div className="demo-profile-head">
        <div>
          <div className="demo-question-card__eyebrow"><T id="demo.profile.eyebrow" /></div>
          <h3 className="demo-profile-title"><T id="demo.profile.name" /></h3>
          <p className="demo-profile-subtitle"><T id="demo.profile.meta" /></p>
        </div>
        <div className="demo-avatar">נ</div>
      </div>

      <div className="demo-kpi-grid">
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--blue">
            <BarChart3 className="h-4 w-4" />
          </div>
          <strong>89%</strong>
          <span><T id="demo.profile.average" /></span>
        </article>
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--mint">
            <BookOpenCheck className="h-4 w-4" />
          </div>
          <strong>18</strong>
          <span><T id="demo.profile.activities" /></span>
        </article>
        <article className="demo-kpi">
          <div className="demo-kpi__icon demo-kpi__icon--amber">
            <Clock3 className="h-4 w-4" />
          </div>
          <strong>2</strong>
          <span><T id="demo.profile.saves" /></span>
        </article>
      </div>

      <div className="demo-history-card">
        <div className="demo-history-row">
          <div>
            <strong><T id="demo.profile.row1" /></strong>
            <span><T id="demo.profile.row1text" /></span>
          </div>
          <button><T id="demo.profile.continue" /></button>
        </div>
        <div className="demo-history-row">
          <div>
            <strong><T id="demo.profile.row2" /></strong>
            <span><T id="demo.profile.row2text" /></span>
          </div>
          <button><T id="demo.profile.view" /></button>
        </div>
      </div>
    </div>
  )
}

export default function DemoPresentation() {
  const t = useT()
  const [activeIndex, setActiveIndex] = useState(0)
  const [isTryModalOpen, setIsTryModalOpen] = useState(false)
  const { demoQuestions } = useApp()

  const activeSlide = SLIDES[activeIndex]
  const ActiveSlideComponent = activeSlide.render
  const ActiveIcon = activeSlide.icon

  function goToNext() {
    setActiveIndex((previous) => (previous + 1) % SLIDES.length)
  }

  function goToPrevious() {
    setActiveIndex((previous) => (previous - 1 + SLIDES.length) % SLIDES.length)
  }

  return (
    <>
      <aside className="demo-presentation">
        <div className={`demo-presentation__hero bg-gradient-to-br ${activeSlide.tone}`}>
          <div className="demo-presentation__icon">
            <ActiveIcon className="h-6 w-6" />
          </div>
          <div>
            <div className="demo-presentation__eyebrow"><T id={activeSlide.eyebrow} /></div>
            <h2><T id={activeSlide.title} /></h2>
            <p><T id={activeSlide.description} /></p>
          </div>
        </div>

        <div className="demo-presentation__canvas">
          <ActiveSlideComponent />
        </div>

        <div className="demo-presentation__footer">
          <div className="demo-presentation__nav">
            <button type="button" onClick={goToPrevious} className="demo-nav-btn" aria-label={t('demo.nav.previous')}>
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="demo-presentation__dots">
              {SLIDES.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className={`demo-dot ${index === activeIndex ? 'demo-dot--active' : ''}`}
                  aria-label={t('demo.nav.slide', { number: index + 1 })}
                />
              ))}
            </div>

            <button type="button" onClick={goToNext} className="demo-nav-btn" aria-label={t('demo.nav.next')}>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="demo-presentation__actions">
            <span className="demo-presentation__caption">
              <T id="demo.nav.caption" values={{ number: activeIndex + 1, total: SLIDES.length }} />
            </span>
            {demoQuestions.length > 0 && (
              <button type="button" className="demo-presentation__cta" onClick={() => setIsTryModalOpen(true)}>
                <T id="demo.nav.try" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {isTryModalOpen && <DemoTryout questions={demoQuestions} onClose={() => setIsTryModalOpen(false)} />}
    </>
  )
}
