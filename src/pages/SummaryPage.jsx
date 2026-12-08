import { useMemo } from 'react'
import { ArrowLeft, RotateCcw, Star } from 'lucide-react'
import { phraseKey, summaryFeedback } from '../utils/feedback'
import { isolateLtr, splitPassage } from '../utils/questionText'
import { formatCorrectAnswer, formatUserAnswer } from '../utils/questionAnswers'
import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import T from '../components/shared/T'
import { useT } from '../context/TextsContext'
import { displaySubject, displayTitle, primarySubject, topicTiles } from '../utils/topicDisplay'
import { GENERAL_EXAM_SUBJECT, getActivityLabel, getGradeConfig } from '../data/learningTracks'

const CONFETTI_COLORS = ['bg-blue-500', 'bg-violet-500', 'bg-amber-400', 'bg-emerald-500', 'bg-rose-400']

// טבעת ציון: הקשת מתמלאת לפי האחוז
function ScoreRing({ percent, correct, total }) {
  const t = useT()
  const radius = 70
  const length = 2 * Math.PI * radius
  const color = percent >= 80 ? 'stroke-emerald-500' : percent >= 60 ? 'stroke-blue-600' : 'stroke-amber-500'

  return (
    <div className="relative mx-auto mt-4 h-48 w-48" role="img" aria-label={t('summary.ring.label', { correct, total, percent })}>
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="80" cy="80" r={radius} fill="none" strokeWidth="12" className="stroke-slate-100" />
        {percent > 0 && (
          <circle cx="80" cy="80" r={radius} fill="none" strokeWidth="12" strokeLinecap="round" className={color} strokeDasharray={length} strokeDashoffset={length * (1 - percent / 100)} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-study text-5xl font-bold text-slate-900">{percent}</span>
        <span className="text-base font-bold text-slate-500"><T id="summary.ring.outOf" /></span>
      </div>
    </div>
  )
}

function Stars({ count }) {
  const t = useT()
  return (
    <div className="mt-2 flex items-end justify-center gap-2" role="img" aria-label={t('summary.stars', { count })}>
      {[0, 1, 2].map(index => (
        <Star
          key={index}
          aria-hidden="true"
          style={{ animationDelay: `${index * 150}ms` }}
          className={`${index === 1 ? 'h-12 w-12' : 'h-9 w-9'} ${index < count ? 'animate-pop fill-amber-400 text-amber-500 motion-reduce:animate-none' : 'fill-slate-100 text-slate-300'}`}
        />
      ))}
    </div>
  )
}

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 18 }, (_, index) => ({
    id: index,
    left: Math.round(Math.random() * 96),
    delay: Math.round(Math.random() * 300),
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  })), [])

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden motion-reduce:hidden" aria-hidden="true">
      {pieces.map(piece => (
        <span
          key={piece.id}
          className={`absolute top-0 h-2 w-2 rounded-sm ${piece.color} animate-confetti-fall`}
          style={{ left: `${piece.left}%`, animationDelay: `${piece.delay}ms` }}
        />
      ))}
    </div>
  )
}

function AnswerSection({ title, tone, items }) {
  return (
    <section className="edu-card">
      <div className="mb-5 text-right">
        <h2 className="text-2xl font-bold text-slate-950">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          <T id="summary.answers.hint" />
        </p>
      </div>

      <div className="space-y-3">
        {items.map((result, index) => {
          const answer = formatCorrectAnswer(result.question)

          return (
            <article key={`${result.question.id}-${index}`} className={`rounded-xl border p-4 text-right ${tone}`}>
              {result.question.groupTitle && (
                <div className="mb-2 text-xs font-bold text-slate-500">{result.question.groupTitle}</div>
              )}
              <h3 className="whitespace-pre-line font-bold text-slate-900">{isolateLtr(splitPassage(result.question.text).question)}</h3>
              {splitPassage(result.question.text).passage && (
                <details className="mt-2 text-sm text-slate-700">
                  <summary className="cursor-pointer font-semibold"><T id="summary.answers.passage" /></summary>
                  <p className="mt-2 whitespace-pre-line leading-7">{splitPassage(result.question.text).passage}</p>
                </details>
              )}
              {result.question.image && (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <img
                    src={result.question.image}
                    alt={result.question.text}
                    className="mx-auto h-auto max-h-56 max-w-full rounded-xl object-contain"
                  />
                </div>
              )}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
                  <span className="font-semibold"><T id="summary.answers.chosen" /></span> {formatUserAnswer(result.question, result.userAnswer) || <T id="summary.answers.empty" />}
                </div>
                <div className="rounded-xl bg-white px-3 py-2 text-sm text-emerald-700 shadow-sm">
                  <span className="font-semibold"><T id="summary.answers.correct" /></span> {answer}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default function SummaryPage() {
  const t = useT()
  const {
    quizResults,
    selectedSubject,
    selectedGrade,
    selectedLevel,
    selectedActivity,
    prepareQuiz,
    startMistakesPractice,
    mistakesPractice,
    trackCatalog,
    userResults,
    placedQuestions,
  } = useApp()
  const navigate = useNavigate()

  if (!quizResults) {
    return <Navigate to="/age" replace />
  }

  const total = quizResults.totalQuestions
  const answered = quizResults.answeredQuestions
  const correct = quizResults.correctAnswers
  const incorrect = quizResults.incorrectAnswers
  const percent = quizResults.percent
  const mistakes = quizResults.items.filter(result => !result.correct)
  const successes = quizResults.items.filter(result => result.correct)
  const isGeneralExam = quizResults.subject === GENERAL_EXAM_SUBJECT
  const isExam = quizResults.activityType === 'exam'
  const offerAnotherExam = isGeneralExam && !mistakesPractice
  // המשפט נקבע לפי זמן הסיום: מתחלף בין תרגולים ולא משתנה ברענון המסך
  const feedback = summaryFeedback(percent, { isReview: mistakesPractice, index: Math.floor(new Date(quizResults.completedAt).getTime() / 1000) || 0 })
  const gradeConfig = getGradeConfig(selectedGrade)

  // השוואה לפעם הקודמת בנושא/רמה/סוג פעילות זהים
  const completedAtMs = new Date(quizResults.completedAt).getTime()
  const previousPercent = (() => {
    if (mistakesPractice) return null
    const sameSelection = (userResults || []).filter(result => {
      const resultGrade = result.age || result.grade
      return result.subject === quizResults.subject
        && (result.level || null) === (quizResults.level || null)
        && result.activityType === quizResults.activityType
        && (!resultGrade || resultGrade === quizResults.grade)
        && new Date(result.date).getTime() < completedAtMs - 2000
    })
    if (sameSelection.length === 0) return null
    const latest = sameSelection.reduce((best, item) => (new Date(item.date) > new Date(best.date) ? item : best))
    return Number.isFinite(Number(latest.percent)) ? Number(latest.percent) : null
  })()
  const percentDelta = previousPercent === null ? null : percent - previousPercent

  // התקדמות בנושא: כמה תתי-נושאים/רמות כבר תורגלו
  const gradeTracks = trackCatalog?.[selectedGrade] || []
  const shownSubject = primarySubject(selectedGrade, quizResults.subject, gradeTracks)
  const track = gradeTracks.find(item => item.subject === shownSubject)
  const tiles = topicTiles({ grade: selectedGrade, subject: shownSubject, tracks: gradeTracks, questions: placedQuestions || [] })
  const levelUnit = t(track?.levelsKind === 'subtopic' ? 'summary.unit.subtopics' : 'summary.unit.levels')
  const sameTile = (tile, result) => result.subject === tile.subject && (result.level || null) === tile.level
  const currentTileIndex = tiles.findIndex(tile => sameTile(tile, quizResults))
  const isTileDone = (tile, index) => (index === currentTileIndex && !mistakesPractice)
    || (userResults || []).some(result => result.activityType !== 'exam' && sameTile(tile, result))
  const doneCount = tiles.filter(isTileDone).length
  const nextTile = !isGeneralExam && currentTileIndex >= 0 ? tiles[currentTileIndex + 1] || null : null
  const mistakeQuestions = mistakes.map(item => item.question)

  const subjectBreakdown = isGeneralExam
    ? Object.values(
        quizResults.items.reduce((accumulator, item) => {
          const subject = displaySubject(quizResults.grade, item.question.subject) || 'ללא נושא'
          if (!accumulator[subject]) accumulator[subject] = { subject, correct: 0, total: 0 }
          accumulator[subject].total += 1
          if (item.correct) accumulator[subject].correct += 1
          return accumulator
        }, {}),
      )
        .map(entry => ({ ...entry, percent: Math.round((entry.correct / entry.total) * 100) }))
        .sort((first, second) => first.subject.localeCompare(second.subject, 'he'))
    : []

  function handleMistakesPractice() {
    const list = startMistakesPractice(mistakeQuestions)
    if (list.length > 0) navigate('/quiz')
  }

  function handleNextLevel() {
    const quiz = prepareQuiz({
      grade: selectedGrade,
      subject: nextTile.subject,
      level: nextTile.level,
      activityType: 'practice',
    })
    navigate(quiz.length > 0 ? '/quiz' : '/track')
  }

  // מבחן כללי נוסף: מגרילים שאלות אחרות מאלה שהיו עכשיו
  function handleAnotherExam() {
    const quiz = prepareQuiz({
      grade: selectedGrade,
      subject: GENERAL_EXAM_SUBJECT,
      level: null,
      activityType: 'exam',
      restart: true,
      excludeIds: quizResults.items.map(item => item.question.id),
    })
    navigate(quiz.length > 0 ? '/exam-intro' : '/subject')
  }

  function handleRetry() {
    const quiz = prepareQuiz({
      grade: selectedGrade,
      subject: selectedSubject,
      level: selectedLevel,
      activityType: selectedActivity,
      restart: true,
    })

    if (quiz.length === 0) {
      navigate('/track')
      return
    }

    if (selectedActivity === 'exam') {
      navigate('/exam-intro')
      return
    }

    navigate('/quiz')
  }

  const statCards = [
    { label: 'summary.stat.correct', value: correct, tone: 'bg-emerald-50 text-emerald-800' },
    { label: 'summary.stat.practice', value: incorrect, tone: 'bg-amber-50 text-amber-900' },
    { label: 'summary.stat.empty', value: total - answered, tone: 'bg-slate-100 text-slate-700' },
  ].filter(card => card.label !== 'summary.stat.empty' || card.value > 0)

  return (
    <div className="page-shell">
      <section className="study-page text-center">
        {percent >= 80 && <Confetti />}
        <div className="study-qnum">
          <T id="summary.heading" values={{ activity: mistakesPractice ? <T id="summary.heading.mistakes" /> : getActivityLabel(quizResults.activityType) }} />
          {quizResults.timedOut && <> · <T id="summary.heading.timedOut" /></>}
        </div>
        {/* בציון נמוך לא מציגים כוכבים ריקים, כדי לא לרפות ידיים */}
        {feedback.stars > 0 && <Stars count={feedback.stars} />}
        <h1 className="mt-2 font-study text-4xl font-bold text-slate-900">{t(`summary.phrase.${phraseKey(feedback.title)}`)}</h1>
        <ScoreRing percent={percent} correct={correct} total={total} />
        <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-slate-700">{t(`summary.phrase.${phraseKey(feedback.message)}`)}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {statCards.map(card => (
            <div key={card.label} className={`min-w-[7.5rem] rounded-2xl px-4 py-3 ${card.tone}`}>
              <div className="text-3xl font-bold">{card.value}</div>
              <div className="text-sm font-semibold"><T id={card.label} /></div>
            </div>
          ))}
        </div>

        {percentDelta !== null && (
          <p className={`mt-3 inline-flex rounded-full px-4 py-1.5 text-base font-bold ${
            percentDelta > 0 ? 'bg-emerald-50 text-emerald-700' : percentDelta < 0 ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'
          }`}>
            <T
              id={percentDelta > 0 ? 'summary.delta.up' : percentDelta < 0 ? 'summary.delta.down' : 'summary.delta.same'}
              values={{ delta: percentDelta, previous: previousPercent }}
            />
          </p>
        )}

        <p className="mt-3 text-base text-slate-600">
          {displayTitle(selectedGrade, selectedSubject, quizResults.level)}{gradeConfig ? ` | ${gradeConfig.label}` : ''}
        </p>

        {tiles.length > 1 && !mistakesPractice && (
          <div className="mx-auto mt-4 max-w-xl text-right">
            <div className="mb-2 text-base font-bold text-slate-700">
              <T id="summary.progress" values={{ done: doneCount, total: tiles.length, unit: levelUnit, subject: displaySubject(selectedGrade, shownSubject) }} />
            </div>
            <div className="flex flex-wrap gap-1.5" role="img" aria-label={t('summary.progress.label', { done: doneCount, total: tiles.length, unit: levelUnit })}>
              {tiles.map((tile, index) => (
                <i key={tile.key} title={tile.label} className={`study-dot ${isTileDone(tile, index) ? 'study-dot--done' : ''} ${index === currentTileIndex ? 'ring-4 ring-violet-100' : ''}`} />
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {offerAnotherExam && (
            <button onClick={handleAnotherExam} className="btn-primary px-6 py-3 text-lg"><T id="summary.anotherExam" /></button>
          )}
          {mistakes.length > 0 && (
            <button onClick={handleMistakesPractice} className={`${offerAnotherExam ? 'btn-secondary' : 'btn-primary'} px-6 py-3 text-lg`}>
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <T id="summary.mistakes.button" values={{ count: mistakes.length }} />
            </button>
          )}
          {nextTile && (
            <button onClick={handleNextLevel} className={`${mistakes.length > 0 ? 'btn-secondary' : 'btn-primary'} px-6 py-3 text-lg`}>
              <T id={track?.levelsKind === 'subtopic' ? 'summary.next.subtopic' : 'summary.next.level'} />: {nextTile.label}
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          {mistakes.length === 0 && !nextTile && !offerAnotherExam && (
            <button onClick={() => navigate('/subject')} className="btn-primary px-6 py-3 text-lg"><T id="summary.newSubject" /></button>
          )}
        </div>
      </section>

      {isGeneralExam && subjectBreakdown.length > 0 && (
        <section className="edu-card">
          <div className="mb-5 text-right">
            <h2 className="text-2xl font-bold text-slate-950"><T id="summary.breakdown.title" /></h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              <T id="summary.breakdown.text" />
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {subjectBreakdown.map(entry => (
              <div key={entry.subject} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-right">
                <div className="text-sm font-semibold text-slate-700">{entry.subject}</div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className={`text-lg font-bold ${
                    entry.percent >= 80 ? 'text-emerald-700' : entry.percent >= 60 ? 'text-blue-700' : 'text-red-600'
                  }`}>
                    {entry.percent}%
                  </span>
                  <span className="text-xs font-semibold text-slate-500"><T id="summary.breakdown.count" values={{ correct: entry.correct, total: entry.total }} /></span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {isGeneralExam ? (
        <>
          {successes.length > 0 && (
            <AnswerSection
              title={t('summary.stat.correct')}
              tone="border-emerald-100 bg-emerald-50"
              items={successes}
            />
          )}

          {mistakes.length > 0 && (
            <AnswerSection
              title={t('summary.section.wrong')}
              tone="border-red-100 bg-red-50"
              items={mistakes}
            />
          )}
        </>
      ) : (
        mistakes.length > 0 && (
          <AnswerSection
            title={t('summary.section.practice')}
            tone="border-red-100 bg-red-50"
            items={mistakes}
          />
        )
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button onClick={() => navigate('/track')} className={isExam ? 'btn-primary' : 'btn-secondary'}>
          <T id="summary.backToTrack" />
        </button>
        <button onClick={offerAnotherExam ? handleAnotherExam : handleRetry} className={isExam ? 'btn-secondary' : 'btn-primary'}>
          <T id={offerAnotherExam ? 'summary.anotherExam' : 'summary.restart'} />
        </button>
        <button onClick={() => navigate('/subject')} className="btn-muted">
          <T id="summary.otherSubject" />
        </button>
      </div>
    </div>
  )
}
