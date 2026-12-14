import { Fragment } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import T from '../components/shared/T'
import { useT } from '../context/TextsContext'
import { useApp } from '../context/AppContext'
import { GENERAL_EXAM_QUESTION_COUNT } from '../context/appHelpers'
import { GENERAL_EXAM_SUBJECT, getGradeConfig, SUBJECT_TONES } from '../data/learningTracks'
import { HOLLAND_QUESTIONS } from '../data/hollandQuestionnaire'
import { groupSubjectTracks, topicTiles } from '../utils/topicDisplay'
import { useInterviewContent } from '../utils/useInterviewContent'

export default function SubjectSelectPage() {
  const navigate = useNavigate()
  const { selectedGrade, chooseSubject, placedQuestions, trackCatalog, prepareQuiz, getSavedQuizProgress } = useApp()
  const t = useT()
  const { content: interview } = useInterviewContent()

  if (!selectedGrade) {
    return <Navigate to="/age" replace />
  }

  const grade = getGradeConfig(selectedGrade)
  const tracks = trackCatalog[selectedGrade] || []

  function handleSubjectSelect(track) {
    chooseSubject(track.subject)

    if (track.subject === GENERAL_EXAM_SUBJECT) {
      const prepared = prepareQuiz({
        grade: selectedGrade,
        subject: track.subject,
        level: null,
        activityType: 'exam',
      })

      if (prepared.length === 0) {
        window.alert(t('subject.alert.noExam'))
        return
      }

      navigate('/exam-intro')
      return
    }

    const hasLevels = track.levels.length > 0
    const hasOnlyPractice = track.activities.length === 1 && track.activities[0] === 'practice'

    if (track.subject !== 'שאלון הולנד' && !hasLevels && hasOnlyPractice) {
      const prepared = prepareQuiz({
        grade: selectedGrade,
        subject: track.subject,
        level: null,
        activityType: 'practice',
      })

      if (prepared.length === 0) {
        window.alert(t('subject.alert.noQuestions'))
        return
      }

      navigate('/quiz')
      return
    }

    navigate('/track')
  }

  function countForTrack(subject) {
    if (subject === GENERAL_EXAM_SUBJECT) {
      return GENERAL_EXAM_QUESTION_COUNT
    }

    if (subject === 'שאלון הולנד') {
      return HOLLAND_QUESTIONS.length
    }

    // שאלה שמופיעה בכמה תתי-נושאים של אותו נושא נספרת פעם אחת
    return new Set(placedQuestions.filter(question => question.grade === selectedGrade && question.subject === subject).map(question => question.id)).size
  }

  const groupedTracks = groupSubjectTracks(tracks)

  function renderCard({ track, title }) {
    // נושא מאוחד: המשבצות כוללות גם את שאלות הנושא הישן
    const tiles = topicTiles({ grade: selectedGrade, subject: track.subject, tracks, questions: placedQuestions })
    const styling = SUBJECT_TONES[track.subject] || {
      tone: 'bg-slate-100 text-slate-700',
      hover: 'hover:border-slate-300',
      emoji: '📚',
    }
    const isExam = track.subject === GENERAL_EXAM_SUBJECT
    const total = countForTrack(track.subject)
    const subtitle = isExam
      ? <T id="subject.card.exam" values={{ count: GENERAL_EXAM_QUESTION_COUNT }} />
      : tiles.length > 0
        ? <T id={track.levelsKind === 'subtopic' ? 'subject.card.subtopics' : 'subject.card.levels'} values={{ count: tiles.length }} />
        : <T id="subject.card.questions" values={{ count: total }} />
    const savedPractice = track.subject !== 'שאלון הולנד' && !isExam
      && [{ subject: track.subject, level: null }, ...tiles].some(tile => getSavedQuizProgress({
        grade: selectedGrade,
        subject: tile.subject,
        level: tile.level,
        activityType: 'practice',
      }))

    return (
      <button
        key={track.subject}
        onClick={() => handleSubjectSelect(track)}
        className={`edu-card border-2 p-4 text-right transition-all duration-200 hover:-translate-y-1 hover:shadow-xl sm:p-5 ${
          isExam ? 'border-amber-300 bg-amber-50/60 hover:border-amber-400' : styling.hover
        }`}
      >
        <div className="flex items-center gap-4">
          <div className={`flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl text-3xl ${styling.tone}`}>
            {isExam ? '📝' : styling.emoji}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-bold text-slate-950">{title}</h3>
            <p className="mt-1 text-base text-slate-700">{subtitle}</p>
          </div>
          {savedPractice && (
            <span className="flex-shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">
              <T id="subject.continue" />
            </span>
          )}
        </div>
      </button>
    )
  }

  // פרק הריאיון: רק בהכנה לסמינר, אחרי קבוצת האינטליגנציה הכללית ולפני "נושאים נוספים"
  const interviewAfter = selectedGrade === 'grade-8' && interview?.visible
    ? groupedTracks.filter(group => group.key !== 'more' && group.key !== 'exam').at(-1)?.key
    : null

  const interviewSection = (
    <section aria-labelledby="group-interview">
      <h2 id="group-interview" className="mb-3 text-2xl font-bold text-slate-900">{interview?.title}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <button
          type="button"
          onClick={() => navigate('/interview')}
          className="edu-card border-2 p-4 text-right transition-all duration-200 hover:-translate-y-1 hover:border-rose-300 hover:shadow-xl sm:p-5"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-3xl text-rose-600">💬</div>
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-bold text-slate-950"><T id="subject.interview.card" /></h3>
              <p className="mt-1 text-base text-slate-700"><T id="subject.interview.text" /></p>
            </div>
          </div>
        </button>
      </div>
    </section>
  )

  return (
    <div className="page-shell">
      <section className="page-hero">
        <div className="mb-4 inline-flex rounded-full bg-white/80 px-4 py-2 text-base font-semibold text-violet-700 shadow-sm ring-1 ring-slate-100">
          {grade && <T id={`grade.${grade.value}.label`} />}
        </div>
        <h1 className="section-title"><T id="subject.title" /></h1>
        <p className="section-subtitle mt-3"><T id="subject.subtitle" /></p>
      </section>

      {groupedTracks.map(group => (
        <Fragment key={group.key}>
        <section aria-labelledby={`group-${group.key}`}>
          <h2 id={`group-${group.key}`} className="mb-3 text-2xl font-bold text-slate-900"><T id={`subject.group.${group.key}`} /></h2>
          <div className="space-y-4">
            {group.sections.map(section => (
              <div key={section.key}>
                {section.title && <h3 className="mb-2 text-lg font-bold text-slate-700"><T id={`subject.section.${section.key}`} /></h3>}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                  {section.items.map(renderCard)}
                </div>
              </div>
            ))}
          </div>
        </section>
        {group.key === interviewAfter && interviewSection}
        </Fragment>
      ))}

      <div className="flex justify-center">
        <button onClick={() => navigate('/age')} className="btn-muted">
          <T id="subject.back" />
        </button>
      </div>
    </div>
  )
}
