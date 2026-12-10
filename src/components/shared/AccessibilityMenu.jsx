import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Accessibility, Check, X } from 'lucide-react'
import { useT } from '../../context/TextsContext'
import { useDialogA11y } from './useDialogA11y'
import { DEFAULT_A11Y, TEXT_SIZES, applyA11y, loadA11y, saveA11y } from '../../utils/accessibility'

// תפריט נגישות צף, זמין בכל מסך: גודל טקסט, ניגודיות, גווני אפור, הדגשת קישורים, גופן קריא ועצירת אנימציות
export default function AccessibilityMenu() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(loadA11y)
  const panelRef = useDialogA11y(open, () => setOpen(false))

  useEffect(() => {
    applyA11y(settings)
    saveA11y(settings)
  }, [settings])

  const update = changes => setSettings(current => ({ ...current, ...changes }))
  const toggles = [
    ['contrast', t('access.contrast')],
    ['grayscale', t('access.grayscale')],
    ['links', t('access.links')],
    ['font', t('access.font')],
    ['motion', t('access.motion')],
  ]

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={t('access.open')}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={t('access.open')}
        className="fixed bottom-28 left-3 z-40 flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-blue-700 text-white shadow-float hover:bg-blue-800"
      >
        <Accessibility className="h-7 w-7" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="a11y-title"
          className="fixed bottom-3 left-3 z-50 max-h-[calc(100vh-1.5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border-2 border-slate-300 bg-white p-4 text-right shadow-modal"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="a11y-title" className="text-xl font-bold text-slate-950">{t('access.title')}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('access.close')} className="rounded-lg p-2 text-slate-700 hover:bg-slate-100">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <fieldset className="mt-3">
            <legend className="text-base font-bold text-slate-900">{t('access.textSize')}</legend>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {TEXT_SIZES.map(size => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={settings.textSize === size}
                  onClick={() => update({ textSize: size })}
                  className={`rounded-lg border-2 py-2 text-sm font-bold ${settings.textSize === size ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}`}
                >
                  {size}%
                </button>
              ))}
            </div>
          </fieldset>

          <div className="mt-3 space-y-1.5">
            {toggles.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={settings[key]}
                onClick={() => update({ [key]: !settings[key] })}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border-2 px-3 py-2.5 text-base font-semibold ${settings[key] ? 'border-blue-700 bg-blue-50 text-blue-900' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}`}
              >
                <span>{label}</span>
                {settings[key] && <Check className="h-5 w-5" aria-hidden="true" />}
              </button>
            ))}
          </div>

          <button type="button" onClick={() => setSettings({ ...DEFAULT_A11Y })} className="btn-secondary mt-3 w-full py-2.5">
            {t('access.reset')}
          </button>
          <Link to="/accessibility" onClick={() => setOpen(false)} className="mt-3 block text-center text-base font-semibold text-blue-800 underline">
            {t('access.statement')}
          </Link>
        </div>
      )}
    </>
  )
}
