import { Fragment } from 'react'
import { useTexts } from '../../context/TextsContext'
import { splitTemplate } from '../../utils/siteTexts'

// טקסט שהמנהל יכול לערוך. לתלמיד זה טקסט רגיל בלי שום עטיפה;
// במצב עריכה הוא עטוף ב-span שאפשר ללחוץ עליו. ערך במשתנה יכול להיות גם אלמנט (למשל קישור)
export default function T({ id, values = {} }) {
  const { template, editMode, overrides } = useTexts()
  const parts = splitTemplate(template(id)).map((part, index) => {
    if (part.type === 'text') return <Fragment key={index}>{part.value}</Fragment>
    const value = Object.hasOwn(values, part.name) && values[part.name] != null ? values[part.name] : `{${part.name}}`
    return <Fragment key={index}>{value}</Fragment>
  })
  if (!editMode) return <>{parts}</>
  const changed = Object.hasOwn(overrides, id)
  return (
    <span data-text-id={id} className={changed ? 'editable-text is-changed' : 'editable-text'}>
      {parts}
    </span>
  )
}
