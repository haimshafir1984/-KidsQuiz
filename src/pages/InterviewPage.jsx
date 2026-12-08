import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import T from '../components/shared/T'
import { useInterviewContent } from '../utils/useInterviewContent'

// שאלון להכנה לריאיון (נערך בניהול). התשובות נשארות בזיכרון של העמוד בלבד:
// הן כוללות פרטים אישיים (מספרי זהות, כתובת), ולכן לא נשמרות בדפדפן ולא נשלחות לשרת.
export default function InterviewPage() {
  const navigate = useNavigate()
  const [answers, setAnswers] = useState({})
  const { content, error, reload } = useInterviewContent()

  if (!content) {
    return (
      <div className="page-shell items-center">
        <p className="text-lg font-semibold text-slate-700">{error || 'טוענים...'}</p>
        {error && <button type="button" className="btn-primary" onClick={reload}>נסו שוב</button>}
      </div>
    )
  }

  if (!content.visible) return <Navigate to="/subject" replace />

  return (
    <div className="page-shell">
      <section className="page-hero">
        <h1 className="section-title">{content.title}</h1>
        <p className="section-subtitle mt-3 whitespace-pre-line">{content.note}</p>
      </section>

      <p role="note" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-base font-semibold text-blue-900">
        <T id="interview.note" />
      </p>

      {content.sections.map((section, sectionIndex) => (
        <details key={sectionIndex} open={sectionIndex === 0} className="edu-card p-4 sm:p-5">
          <summary className="cursor-pointer text-xl font-bold text-slate-950">{section.title}</summary>
          <ol className="mt-4 space-y-4">
            {section.questions.map((question, index) => {
              const id = `interview-${sectionIndex}-${index}`
              return (
                <li key={id}>
                  <label htmlFor={id} className="block whitespace-pre-line font-study text-lg leading-8 text-slate-900">{question}</label>
                  <textarea
                    id={id}
                    rows={2}
                    autoComplete="off"
                    className="input-field mt-1"
                    value={answers[id] || ''}
                    onChange={event => setAnswers(previous => ({ ...previous, [id]: event.target.value }))}
                  />
                </li>
              )
            })}
          </ol>
        </details>
      ))}

      <div className="flex justify-center">
        <button type="button" onClick={() => navigate('/subject')} className="btn-secondary"><T id="interview.back" /></button>
      </div>
    </div>
  )
}
