import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import T from '../components/shared/T'
import { useT } from '../context/TextsContext'
import { GENERAL_EXAM_SUBJECT } from '../data/learningTracks'
import { displaySubject } from '../utils/topicDisplay'

export default function ExamIntroPage() {
  const t = useT()
  const navigate = useNavigate()
  const { quizQuestions, selectedGrade, selectedSubject, selectedLevel, beginExamSession } = useApp()

  if (!quizQuestions || quizQuestions.length === 0) {
    return <Navigate to="/track" replace />
  }

  const isGeneralExam = selectedSubject === GENERAL_EXAM_SUBJECT
  const timeLabel = t(isGeneralExam ? 'exam.time.general' : 'exam.time.short')

  function handleStartExam() {
    beginExamSession()
    navigate('/quiz')
  }

  return (
    <div className="page-shell">
      <section className="page-hero">
        <div className="mb-4 inline-flex rounded-full bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700 shadow-sm ring-1 ring-amber-100">
          <T id="exam.badge" />
        </div>
        <h1 className="section-title"><T id="exam.title" /></h1>
        <p className="section-subtitle mt-3">
          <T id={isGeneralExam ? 'exam.intro.general' : 'exam.intro.short'} />
        </p>
      </section>

      <section className="edu-card text-right">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm font-semibold text-slate-500"><T id="exam.subject" /></div>
            <div className="mt-2 text-xl font-bold text-slate-950">{displaySubject(selectedGrade, selectedSubject)}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm font-semibold text-slate-500"><T id="exam.level" /></div>
            <div className="mt-2 text-xl font-bold text-slate-950">{selectedLevel || <T id="exam.noLevel" />}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm font-semibold text-slate-500"><T id="exam.duration" /></div>
            <div className="mt-2 text-xl font-bold text-slate-950">{timeLabel}</div>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-amber-100 bg-amber-50 p-5 text-amber-800">
          <div className="text-lg font-bold"><T id="exam.before" /></div>
          <ul className="mt-2 space-y-2 text-sm leading-6">
            <li><T id={isGeneralExam ? 'exam.tip.pages' : 'exam.tip.pace'} /></li>
            {isGeneralExam && <li><T id="exam.tip.points" values={{ points: Math.round(100 / quizQuestions.length) }} /></li>}
            <li><T id="exam.tip.timeout" /></li>
            <li><T id="exam.tip.count" values={{ count: quizQuestions.length }} /></li>
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button onClick={() => navigate('/track')} className="btn-muted">
            <T id="exam.back" />
          </button>
          <button onClick={handleStartExam} className="btn-primary">
            <T id="exam.start" />
          </button>
        </div>
      </section>
    </div>
  )
}
