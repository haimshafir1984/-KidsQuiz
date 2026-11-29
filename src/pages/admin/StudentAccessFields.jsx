import { useEffect, useState } from 'react'
import { parseDays } from './adminShared'

// ערך לתלמיד מסוים: הוספת מספר ימים כלשהו, או קביעת תאריך סיום מדויק
export default function StudentAccessFields({ defaultDays, onExtend, onSetEndDate }) {
  const [days, setDays] = useState(String(defaultDays))
  const [endDate, setEndDate] = useState('')

  useEffect(() => { setDays(String(defaultDays)) }, [defaultDays])

  const parsed = parseDays(days, 1)

  function handleEndDate() {
    const [year, month, day] = endDate.split('-').map(Number)
    // הגישה תקפה עד סוף היום שנבחר
    onSetEndDate(new Date(year, month - 1, day, 23, 59, 59).toISOString())
    setEndDate('')
  }

  return (
    <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 text-sm font-semibold text-slate-700">
          מספר ימים להוספה
          <input value={days} onChange={event => setDays(event.target.value)} inputMode="numeric" className="input-field mt-1" />
        </label>
        <button type="button" onClick={() => onExtend(parsed)} disabled={parsed === null} className="btn-secondary px-3 py-2 text-sm disabled:opacity-50">
          הוספת הימים
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 text-sm font-semibold text-slate-700">
          או תאריך סיום מדויק
          <input type="date" value={endDate} onChange={event => setEndDate(event.target.value)} className="input-field mt-1" />
        </label>
        <button type="button" onClick={handleEndDate} disabled={!endDate} className="btn-secondary px-3 py-2 text-sm disabled:opacity-50">
          קביעת תאריך
        </button>
      </div>
    </div>
  )
}
