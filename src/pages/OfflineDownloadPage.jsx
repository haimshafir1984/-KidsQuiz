import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isDesktopRuntime } from '../utils/runtime'
import { useApp } from '../context/AppContext'
import { API_ENABLED } from '../utils/api'
import SmartScreenHelp from '../components/shared/SmartScreenHelp'

const DEFAULT_FILE_NAME = 'KidsQuizOfflineSetup.exe'
const DOWNLOAD_URL = import.meta.env.VITE_OFFLINE_DOWNLOAD_URL || ''

function getDownloadFileName(url) {
  if (!url) return DEFAULT_FILE_NAME

  try {
    const normalizedUrl = new URL(url, window.location.href)
    const pathnameParts = normalizedUrl.pathname.split('/').filter(Boolean)
    return pathnameParts[pathnameParts.length - 1] || DEFAULT_FILE_NAME
  } catch {
    return DEFAULT_FILE_NAME
  }
}

// באתר המקוון קובץ אחד מהשרת, עם הרישיון של המשתמש בתוכו
const INSTALLER_URL = API_ENABLED ? '/api/offline-installer' : DOWNLOAD_URL

function downloadInstaller(fileName) {
  const link = document.createElement('a')
  link.href = INSTALLER_URL
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export default function OfflineDownloadPage() {
  const navigate = useNavigate()
  const { setMode } = useApp()
  const [downloadStarted, setDownloadStarted] = useState(false)
  const desktop = isDesktopRuntime()
  const downloadFileName = useMemo(() => getDownloadFileName(DOWNLOAD_URL), [])

  useEffect(() => {
    if (desktop || !INSTALLER_URL || downloadStarted) return

    const timer = window.setTimeout(() => {
      setDownloadStarted(true)
      downloadInstaller(downloadFileName)
    }, 250)

    return () => window.clearTimeout(timer)
  }, [desktop, downloadFileName, downloadStarted])

  function handleContinueOnline() {
    setMode('online')
    navigate('/age')
  }

  function handleDownloadAgain() {
    if (!INSTALLER_URL) return
    setDownloadStarted(true)
    downloadInstaller(downloadFileName)
  }

  return (
    <div className="page-shell">
      <section className="page-hero">
        <div className="mb-4 inline-flex rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-amber-700 shadow-sm ring-1 ring-slate-100">
          מצב עבודה אופליין ל-Windows 💾
        </div>
        <h1 className="section-title">גרסת Desktop להורדה והתקנה</h1>
        <p className="section-subtitle mt-3">
          לחיצה על מצב אופליין תוריד את תוכנת Windows למחשב. אחרי סיום ההורדה יש לפתוח את קובץ ההתקנה,
          להשלים התקנה קצרה, ואז לעבוד מקומית גם ללא חיבור לרשת.
        </p>
      </section>

      {!desktop && INSTALLER_URL && <SmartScreenHelp />}

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="edu-card space-y-5 text-right">
          <h2 className="text-2xl font-bold text-slate-950">אותה מערכת, רק מקומית</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              'אותו UI של המערכת הקיימת',
              'עבודה מלאה ללא חיבור לרשת',
              'שמירת נתונים מקומית על המחשב',
              'הרישיון נקלט אוטומטית',
            ].map(item => (
              <div key={item} className="rounded-2xl border-2 border-slate-100 bg-slate-50 p-4 text-sm font-semibold text-slate-700">
                {item}
              </div>
            ))}
          </div>

          {desktop ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-lg font-bold text-emerald-700">האפליקציה כבר רצה מקומית</div>
              <p className="mt-2 text-sm leading-6 text-emerald-700">
                זוהתה סביבת Desktop. אפשר להמשיך ישירות לעבודה אופליין מתוך האפליקציה המקומית.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <button onClick={() => navigate('/age')} className="btn-primary">
                  המשך באפליקציה המקומית
                </button>
                <button onClick={handleContinueOnline} className="btn-muted">
                  חזרה למצב אונליין בדפדפן
                </button>
              </div>
            </div>
          ) : INSTALLER_URL ? (
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
              <div className="text-lg font-bold text-blue-700">ההורדה התחילה</div>
              <p className="mt-2 text-sm leading-6 text-blue-700">
                קובץ ההתקנה יורד למחשב שלך. אחרי שההורדה מסתיימת, פותחים אותו מתיקיית ההורדות ומתקינים.
                הרישיון כבר בתוך הקובץ.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <button onClick={handleDownloadAgain} className="btn-primary">
                  הורדה מחדש של תוכנת Windows
                </button>
                <button onClick={handleContinueOnline} className="btn-muted">
                  להמשיך כרגע באונליין
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-red-100 bg-red-50 p-4">
              <div className="text-lg font-bold text-red-700">קישור ההורדה לא הוגדר</div>
              <p className="mt-2 text-sm leading-6 text-red-700">
                כדי להפעיל הורדת אופליין, יש להגדיר בהגדרות הפריסה (Dokploy, כ-Build Arg) את המשתנה VITE_OFFLINE_DOWNLOAD_URL לקובץ בשם {DEFAULT_FILE_NAME}.
              </p>
              <div className="mt-4">
                <button onClick={handleContinueOnline} className="btn-muted">
                  להמשיך כרגע באונליין
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="edu-card text-right">
          <h2 className="text-2xl font-bold text-slate-950">מה המשתמש צריך לעשות?</h2>
          <ol className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
            <li>1. ללחוץ על כפתור האופליין.</li>
            <li>2. להמתין שהקובץ ירד לתיקיית ההורדות במחשב.</li>
            <li>3. לפתוח את `{downloadFileName}` ולהתקין.</li>
            <li>4. להפעיל את התוכנה מהמחשב ולעבוד גם ללא חיבור לרשת.</li>
            <li>למחשב אחר: מעתיקים אליו את קובץ ההתקנה ומתקינים.</li>
          </ol>
        </aside>
      </section>
    </div>
  )
}
