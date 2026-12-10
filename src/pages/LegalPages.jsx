import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { isDesktopRuntime } from '../utils/runtime'
import { usePageMeta } from '../utils/usePageMeta'
import { legalBlocks, LEGAL_PAGE_LABELS } from '../utils/legalContent'
import { useLegalContent } from '../utils/useLegalContent'
import { LEGAL_DEFAULTS } from '../data/legalDefaults'

// הנוסח מגיע מהניהול (לשונית "דפים משפטיים"), וברירת המחדל ב-data/legalDefaults.js.
// כל עוד הדפים מסומנים כטיוטה מוצג באנר, והם לא נכנסים לאינדקס של גוגל
function LegalPage({ pageKey }) {
  const { content, error } = useLegalContent()
  // אם הטעינה נכשלה מציגים את הנוסח שבקוד, ולא דף ריק
  const shown = content || (error ? LEGAL_DEFAULTS : null)
  const page = shown?.pages[pageKey]
  const title = page?.title || LEGAL_PAGE_LABELS[pageKey]
  usePageMeta({ title: `${title} | טוב לדעת`, index: Boolean(shown && !shown.draft) })
  // קישור מהתחתית לסעיף (למשל /terms#ביטול-הרשמה): גוללים אליו אחרי שהנוסח נטען
  const { hash } = useLocation()
  const loaded = Boolean(shown)
  useEffect(() => {
    if (hash && loaded) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView?.()
  }, [hash, loaded, pageKey])

  return (
    <article className="edu-card mx-auto my-6 max-w-3xl text-right">
      {shown?.draft && (
        <div role="note" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-800">
          טיוטה: הטקסט ממתין לאישור סופי.
        </div>
      )}
      <h1 className="text-3xl font-bold text-slate-950">{title}</h1>
      <div className="mt-4 space-y-4 text-lg leading-8 text-slate-700">
        {!shown && <p>טוען...</p>}
        {shown && legalBlocks(page.body, shown).map((block, index) => (block.heading
          ? <h2 key={index} id={block.text.replace(/\s+/g, '-')} className="pt-2 text-xl font-bold text-slate-950">{block.text}</h2>
          : <p key={index} className="whitespace-pre-line">{block.text}</p>))}
      </div>
      <div className="mt-6">
        <Link to="/welcome" className="btn-secondary">חזרה לעמוד הראשי</Link>
      </div>
    </article>
  )
}

export const PrivacyPage = () => <LegalPage pageKey="privacy" />
export const TermsPage = () => <LegalPage pageKey="terms" />
export const AccessibilityPage = () => <LegalPage pageKey="accessibility" />

const CREDIT_URL = 'https://studio.flowsbiz.com/'

// קרדיט לבונה האתר. בגרסת הדסקטופ קישורים חיצוניים חסומים (ואין בהכרח אינטרנט), ולכן שם מוצג טקסט בלבד
function SiteCredit() {
  const name = <bdi dir="ltr">flowsbiz</bdi>
  return (
    <p className="mt-3 text-sm text-slate-500">
      אתר זה נבנה ע״י{' '}
      {isDesktopRuntime() ? name : (
        <a href={CREDIT_URL} target="_blank" rel="noopener" className="font-semibold underline hover:text-slate-900">
          {name}
          <span className="sr-only"> (נפתח בלשונית חדשה)</span>
        </a>
      )}
    </p>
  )
}

export function LegalFooter() {
  return (
    <footer className="mx-auto mt-6 w-full max-w-5xl px-4 pb-8 text-center text-base text-slate-600 sm:px-6 lg:px-8">
      <nav aria-label="מידע משפטי" className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        <Link to="/terms" className="underline hover:text-slate-900">תנאי שימוש</Link>
        <Link to="/privacy" className="underline hover:text-slate-900">מדיניות פרטיות</Link>
        <Link to="/terms#ביטול-הרשמה" className="underline hover:text-slate-900">ביטול הרשמה</Link>
        <Link to="/terms#תמיכה-טכנית" className="underline hover:text-slate-900">תמיכה ויצירת קשר</Link>
        <Link to="/accessibility" className="underline hover:text-slate-900">הצהרת נגישות</Link>
      </nav>
      <SiteCredit />
    </footer>
  )
}
