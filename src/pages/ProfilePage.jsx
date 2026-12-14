import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BarChart3, BookOpenCheck, Clock3, MapPin, Phone, Save, UserCircle2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { API_ENABLED } from '../utils/api'
import T from '../components/shared/T'
import { useT } from '../context/TextsContext'
import { getActivityLabel, getGradeConfig } from '../data/learningTracks'
import { displayLevel, displaySubject } from '../utils/topicDisplay'
import { isProfileComplete } from '../utils/userProfile'
import PrivacyControls from '../components/shared/PrivacyControls'
import ChangePassword from '../components/shared/ChangePassword'

function formatDate(dateValue) {
  if (!dateValue) return '-'
  return new Date(dateValue).toLocaleDateString('he-IL')
}

function getAverage(results) {
  if (results.length === 0) return 0
  return Math.round(results.reduce((sum, result) => sum + (result.percent || 0), 0) / results.length)
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-white/70 bg-white/88 p-5 shadow-sm ring-1 ring-slate-100 backdrop-blur-sm">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-100 via-white to-violet-100 text-blue-700">
        <Icon className="h-5 w-5" />
      </div>
      <div className="text-3xl font-bold text-slate-950">{value}</div>
      <div className="mt-2 text-sm font-semibold text-slate-600">{label}</div>
    </div>
  )
}

export default function ProfilePage() {
  const t = useT()
  const navigate = useNavigate()
  const {
    user,
    mode,
    setMode,
    userDisplayName,
    userResults,
    savedQuizProgress,
    updateUserProfile,
    clearQuizProgress,
    prepareQuiz,
  } = useApp()

  const [form, setForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    city: user?.city || '',
    birthDate: user?.birthDate || '',
    phone: user?.phone || '',
  })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const profileComplete = isProfileComplete(user)
  const stats = useMemo(() => {
    const latest = userResults[0] || null
    const best = userResults.reduce((currentBest, result) => {
      if (!currentBest || (result.percent || 0) > (currentBest.percent || 0)) return result
      return currentBest
    }, null)

    return {
      testsCount: userResults.length,
      average: getAverage(userResults),
      latest,
      best,
    }
  }, [userResults])

  function handleChange(field, value) {
    setForm(previous => ({ ...previous, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const wasIncomplete = !profileComplete

    const result = await updateUserProfile(form)
    if (result.error) {
      setError(result.error)
      return
    }

    setMessage(t('profile.saved'))
    if (wasIncomplete) {
      if (!mode && !API_ENABLED) setMode('online')
      navigate('/age')
    }
  }

  function handleResume(progress) {
    prepareQuiz({
      grade: progress.grade,
      subject: progress.subject,
      level: progress.level || null,
      activityType: progress.activityType,
    })

    if (progress.activityType === 'exam' && !progress.quizSession?.startedAt) {
      navigate('/exam-intro')
      return
    }

    navigate('/quiz')
  }

  function handleRestart(progress) {
    clearQuizProgress({
      grade: progress.grade,
      subject: progress.subject,
      level: progress.level || null,
      activityType: progress.activityType,
    })

    const prepared = prepareQuiz({
      grade: progress.grade,
      subject: progress.subject,
      level: progress.level || null,
      activityType: progress.activityType,
      restart: true,
    })

    if (prepared.length === 0) {
      navigate('/subject')
      return
    }

    if (progress.activityType === 'exam') {
      navigate('/exam-intro')
      return
    }

    navigate('/quiz')
  }

  const statCards = [
    { label: 'profile.stat.tests', value: stats.testsCount, icon: BookOpenCheck },
    { label: 'profile.stat.average', value: `${stats.average}%`, icon: BarChart3 },
    { label: 'profile.stat.open', value: savedQuizProgress.length, icon: Clock3 },
  ]

  return (
    <div className="page-shell min-h-[78vh] justify-center">
      {savedQuizProgress.length > 0 && (
        <section className="rounded-card-lg border border-white/80 bg-white/92 p-6 shadow-[0_18px_50px_-24px_rgba(14,165,233,0.2)] ring-1 ring-slate-100 backdrop-blur-sm">
            <div className="mb-5 text-right">
              <div className="mb-3 inline-flex rounded-full bg-gradient-to-l from-sky-50 to-violet-50 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-sky-100">
                <T id="profile.resume.badge" />
              </div>
              <h2 className="text-2xl font-bold text-slate-950"><T id="profile.resume.title" /></h2>
              <p className="mt-2 text-base leading-7 text-slate-700">
                <T id="profile.resume.text" />
              </p>
            </div>

            {(
              <div className="space-y-3">
                {savedQuizProgress.map(progress => {
                  const gradeLabel = getGradeConfig(progress.grade)?.label || progress.grade
                  const answeredCount = progress.results?.length || 0

                  return (
                    <article key={progress.key} className="rounded-2xl border border-slate-200 bg-gradient-to-l from-white to-sky-50/50 p-4 text-right shadow-sm">
                      <h3 className="text-lg font-bold text-slate-950">{displaySubject(progress.grade, progress.subject)}</h3>
                      <div className="mt-1 text-base text-slate-700">
                        {gradeLabel}
                        {displayLevel(progress.grade, progress.subject, progress.level) ? ` | ${displayLevel(progress.grade, progress.subject, progress.level)}` : ''}
                        {' | '}
                        {getActivityLabel(progress.activityType)}
                      </div>
                      <div className="mt-2 text-base text-slate-600">
                        <T id="profile.resume.progress" values={{ done: answeredCount, total: progress.questionCount, date: formatDate(progress.updatedAt) }} />
                      </div>
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <button onClick={() => handleResume(progress)} className="btn-primary">
                          <T id="profile.resume.continue" />
                        </button>
                        <button onClick={() => handleRestart(progress)} className="btn-secondary">
                          <T id="profile.resume.restart" />
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
        </section>
      )}

      <section className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <section className="space-y-6 text-right">
          <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-sky-50 to-violet-50 px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm ring-1 ring-sky-100">
            <UserCircle2 className="h-4 w-4" />
            <T id="profile.badge" />
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl font-bold leading-tight text-slate-950 sm:text-5xl">
              {userDisplayName || t('profile.titleFallback')}
            </h1>
          </div>

          {!profileComplete && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-right text-sm font-semibold text-amber-800">
              <T id="profile.incomplete" />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {statCards.map(card => (
              <StatCard key={card.label} icon={card.icon} label={<T id={card.label} />} value={card.value} />
            ))}
          </div>

          <section className="rounded-card-lg border border-white/80 bg-white/92 p-6 shadow-[0_18px_50px_-24px_rgba(37,99,235,0.24)] ring-1 ring-slate-100 backdrop-blur-sm">
            <div className="mb-5 text-right">
              <div className="mb-3 inline-flex rounded-full bg-gradient-to-l from-sky-50 to-violet-50 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-sky-100">
                <T id="profile.history.badge" />
              </div>
              <h2 className="text-2xl font-bold text-slate-950"><T id="profile.history.title" /></h2>
              <p className="mt-2 text-base leading-7 text-slate-700">
                <T id="profile.history.text" />
              </p>
            </div>

            {stats.latest && (
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right">
                  <div className="text-sm font-semibold text-slate-500"><T id="profile.history.latest" /></div>
                  <div className="mt-1 text-lg font-bold text-slate-950">{displaySubject(stats.latest.age || stats.latest.grade, stats.latest.subject)}</div>
                  <div className="mt-1 text-sm text-slate-600">{stats.latest.percent}% | {formatDate(stats.latest.date)}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right">
                  <div className="text-sm font-semibold text-slate-500"><T id="profile.history.best" /></div>
                  <div className="mt-1 text-lg font-bold text-slate-950">{displaySubject(stats.best?.age || stats.best?.grade, stats.best?.subject) || '-'}</div>
                  <div className="mt-1 text-sm text-slate-600">{stats.best?.percent ?? 0}%</div>
                </div>
              </div>
            )}

            {userResults.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-right text-sm text-slate-600">
                <T id="profile.history.empty" />
              </div>
            ) : (
              <div className="space-y-3">
                {userResults.map(result => {
                  const gradeLabel = getGradeConfig(result.age)?.label || result.age
                  return (
                    <article key={result.id} className="rounded-2xl border border-slate-200 bg-gradient-to-l from-white to-slate-50/70 p-4 text-right shadow-sm">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-950">{displaySubject(result.age || result.grade, result.subject)}</h3>
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${result.source === 'offline' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>
                              <T id={result.source === 'offline' ? 'profile.history.offline' : 'profile.history.online'} />
                            </span>
                          </div>
                          <div className="mt-1 text-sm text-slate-600">
                            {gradeLabel}
                            {displayLevel(result.age || result.grade, result.subject, result.level) ? ` | ${displayLevel(result.age || result.grade, result.subject, result.level)}` : ''}
                            {' | '}
                            {result.activityType === 'assessment' ? <T id="profile.history.assessment" /> : getActivityLabel(result.activityType)}
                          </div>
                          <div className="mt-2 text-sm text-slate-500">
                            <T id="profile.history.answered" values={{ done: result.answered, total: result.total }} /> | {formatDate(result.date)}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-center shadow-sm">
                          <div className="text-sm font-semibold text-slate-500"><T id="profile.history.score" /></div>
                          <div className="mt-1 text-2xl font-bold text-slate-950">{result.percent}%</div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </section>

        <section className="space-y-6">
          <section className="rounded-card-lg border border-white/80 bg-white/92 p-6 shadow-[0_18px_50px_-24px_rgba(124,58,237,0.22)] ring-1 ring-slate-100 backdrop-blur-sm sm:p-8">
            <div className="mb-6 flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-violet-100 text-blue-700">
                <UserCircle2 className="h-5 w-5" />
              </div>
              <div className="text-right">
                <div className="inline-flex rounded-full bg-gradient-to-l from-sky-50 to-violet-50 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-sky-100">
                  <T id="profile.form.badge" />
                </div>
                <h2 className="mt-3 text-2xl font-bold text-slate-950"><T id="profile.form.title" /></h2>
                <p className="mt-2 text-base leading-7 text-slate-700">
                  <T id="profile.form.text" />
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-firstName" className="mb-2 block text-base font-semibold text-slate-900"><T id="profile.form.firstName" /></label>
                  <input id="profile-firstName" value={form.firstName} onChange={event => handleChange('firstName', event.target.value)} className="input-field" />
                </div>
                <div>
                  <label htmlFor="profile-lastName" className="mb-2 block text-base font-semibold text-slate-900"><T id="profile.form.lastName" /></label>
                  <input id="profile-lastName" value={form.lastName} onChange={event => handleChange('lastName', event.target.value)} className="input-field" />
                </div>
              </div>

              <div>
                <label htmlFor="profile-city" className="mb-2 block text-base font-semibold text-slate-900"><T id="profile.form.city" /></label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="profile-city" value={form.city} onChange={event => handleChange('city', event.target.value)} className="input-field pr-10" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-birthDate" className="mb-2 block text-base font-semibold text-slate-900"><T id="profile.form.birthDate" /></label>
                  <input id="profile-birthDate" type="date" value={form.birthDate} onChange={event => handleChange('birthDate', event.target.value)} className="input-field" />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="mb-2 block text-base font-semibold text-slate-900"><T id="profile.form.phone" /></label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input id="profile-phone" value={form.phone} onChange={event => handleChange('phone', event.target.value)} className="input-field pr-10" />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-gradient-to-l from-white to-slate-50 px-4 py-3 text-right text-sm text-slate-600">
                <T id="profile.form.username" /> <span className="font-semibold text-slate-900">{user?.username}</span>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-right text-sm font-semibold text-red-700">
                  {error}
                </div>
              )}

              {message && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-right text-sm font-semibold text-emerald-700">
                  {message}
                </div>
              )}

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
                <button type="submit" className="btn-primary shadow-[0_16px_30px_-16px_rgba(37,99,235,0.55)]">
                  <Save className="h-4 w-4" />
                  <T id="profile.form.save" />
                </button>
              </div>
            </form>
          </section>
        </section>
      </section>
      <ChangePassword />
      <PrivacyControls />
    </div>
  )
}
