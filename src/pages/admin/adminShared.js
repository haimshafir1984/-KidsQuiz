export const PAGE_SIZE = 25

// מספר ימים שהוקלד: מחזיר null לערך ריק או לא תקין (שדה ריק אינו אפס)
export function parseDays(value, min) {
  const text = String(value).trim()
  if (!/^\d+$/.test(text)) return null
  const days = Number(text)
  return days >= min && days <= 3660 ? days : null
}

export function createToast(message, type = 'info', title = '') {
  return {
    id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message,
    type,
    title,
    duration: 3200,
  }
}
