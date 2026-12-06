import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useT } from '../../context/TextsContext'

// שדה סיסמה עם כפתור עין להצגה והסתרה. משמש את מסך הכניסה ואת מסכי שחזור הסיסמה
export default function PasswordInput({ value, onChange, placeholder, autoComplete, id }) {
  const [visible, setVisible] = useState(false)
  const t = useT()

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="input-field pl-14"
      />
      <button
        type="button"
        onClick={() => setVisible(current => !current)}
        className="absolute left-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        aria-label={visible ? t('auth.password.hide') : t('auth.password.show')}
        title={visible ? t('auth.password.hide') : t('auth.password.show')}
      >
        {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  )
}
