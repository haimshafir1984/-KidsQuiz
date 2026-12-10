import { useT } from '../../context/TextsContext'

// קישור לדילוג על הסרגל העליון, נראה רק כשמגיעים אליו במקלדת.
// כפתור ולא href="#...", כי בגרסת הדסקטופ ה-hash הוא הניתוב
export default function SkipLink() {
  const t = useT()
  return (
    <button type="button" className="skip-link" onClick={() => document.getElementById('main-content')?.focus()}>
      {t('access.skip')}
    </button>
  )
}
