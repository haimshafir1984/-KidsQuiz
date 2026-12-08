import { LONG_QUESTION_LENGTH, isolateLtr, splitPassage } from '../../utils/questionText'

// נוסח השאלה. בהבנת הנקרא הקטע מוצג בנפרד, בגופן עדין, והשאלה מתחתיו
export default function QuestionText({ text, as: Tag = 'h1', className = '' }) {
  const { title, passage, question } = splitPassage(text)
  const compact = passage || question.length > LONG_QUESTION_LENGTH

  return (
    <>
      {passage && (
        <div className="study-passage">
          {title && <div className="mb-2 font-bold text-slate-900">{title}</div>}
          <p className="whitespace-pre-line">{passage}</p>
        </div>
      )}
      <Tag className={`whitespace-pre-line text-right ${compact ? 'study-question--compact' : 'study-question'} ${passage ? 'mt-4' : ''} ${className}`}>
        {isolateLtr(question)}
      </Tag>
    </>
  )
}
