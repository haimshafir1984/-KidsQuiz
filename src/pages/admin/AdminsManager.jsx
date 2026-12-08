import { useCallback, useEffect, useState } from 'react'
import { api } from '../../utils/api'

const EMPTY = { firstName: '', lastName: '', email: '', password: '', currentPassword: '' }

function Field({ label, ...props }) {
  return (
    <label className="text-base font-semibold text-slate-700">
      {label}
      <input className="input-field mt-1" {...props} />
    </label>
  )
}

// "מנהלי האתר": מי יכול להיכנס לניהול, הוספת מנהל והסרת הרשאה (מצב שרת בלבד)
export default function AdminsManager() {
  const [admins, setAdmins] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)
  // כשהמייל שייך לחשבון קיים, מבקשים אישור להפוך אותו למנהל
  const [exists, setExists] = useState(false)

  const load = useCallback(async () => {
    const response = await api.get('/admin/admins')
    if (response.ok) setAdmins(response.data.admins)
    else setMessage({ type: 'error', text: response.error })
  }, [])

  useEffect(() => { load() }, [load])

  const set = key => event => {
    setForm(previous => ({ ...previous, [key]: event.target.value }))
    if (key === 'email') setExists(false)
  }

  async function submit(path, body, success) {
    setBusy(true)
    setMessage({ type: '', text: '' })
    const response = await api.post(path, body)
    setBusy(false)
    if (!response.ok) {
      setExists(Boolean(response.data?.exists))
      setMessage({ type: 'error', text: response.error })
      return
    }
    setExists(false)
    setForm(EMPTY)
    setMessage({ type: 'success', text: success })
    load()
  }

  const add = event => {
    event.preventDefault()
    submit('/admin/admins', form, 'המנהל נוסף. אפשר להיכנס עם כתובת המייל והסיסמה.')
  }

  function revoke(admin) {
    if (!form.currentPassword) {
      setMessage({ type: 'error', text: 'להסרת מנהל, כתבו קודם את הסיסמה שלכם בשדה "הסיסמה שלך".' })
      return
    }
    if (!window.confirm(`להסיר את הרשאת הניהול של ${admin.email}? החשבון עצמו לא יימחק.`)) return
    submit(`/admin/admins/${admin.id}/revoke`, { currentPassword: form.currentPassword }, 'הרשאת הניהול הוסרה.')
  }

  return (
    <details className="edu-card p-5 text-right">
      <summary className="cursor-pointer text-lg font-bold text-slate-950">מנהלי האתר{admins ? ` (${admins.length})` : ''}</summary>

      <ul className="mt-4 flex flex-col gap-2">
        {(admins || []).map(admin => (
          <li key={admin.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-3">
            <span className="min-w-0 text-base text-slate-800">
              <strong>{`${admin.first_name} ${admin.last_name}`.trim() || admin.username}</strong>
              {' '}<bdi dir="ltr" className="break-all text-slate-600">{admin.email}</bdi>
              {admin.self && <span className="mr-2 text-slate-500">(אתם)</span>}
            </span>
            {!admin.self && (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => revoke(admin)}>הסרת הרשאה</button>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="mt-5 flex flex-col gap-3">
        <h3 className="text-lg font-bold text-slate-950">הוספת מנהל</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="שם פרטי" value={form.firstName} onChange={set('firstName')} />
          <Field label="שם משפחה" value={form.lastName} onChange={set('lastName')} />
          <Field label="כתובת מייל" type="email" dir="ltr" value={form.email} onChange={set('email')} />
          <Field label="סיסמה למנהל החדש (10 תווים לפחות)" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
          <Field label="הסיסמה שלך (לאישור)" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
        </div>

        {message.text && (
          <p role={message.type === 'error' ? 'alert' : 'status'} className={`text-base font-semibold ${message.type === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn-primary" disabled={busy}>הוספת מנהל</button>
          {exists && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => submit('/admin/admins', { email: form.email, currentPassword: form.currentPassword, promote: true }, 'החשבון הקיים הוא עכשיו מנהל. הסיסמה שלו לא השתנתה.')}
            >
              להפוך את החשבון הקיים למנהל
            </button>
          )}
        </div>
      </form>
    </details>
  )
}
