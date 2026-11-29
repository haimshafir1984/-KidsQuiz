// ברירות המחדל למנוי, שהמנהל קובע במסך הניהול: ימי ניסיון בהרשמה ואורך מנוי רגיל.
// נשמרות בטבלת site_settings במפתח נפרד, ולא נשלחות בקריאה הציבורית של הגדרות האתר.
// כל עוד לא נשמרה הגדרה, ימי הניסיון נלקחים מ-TRIAL_DAYS.
import { config } from './config.js'

export const SUBSCRIPTION_SETTINGS_KEY = 'subscription'
export const DEFAULT_SUBSCRIPTION_DAYS = 30
const MAX_DAYS = 3660

const isDays = (value, min) => Number.isInteger(value) && value >= min && value <= MAX_DAYS

export const isValidSubscriptionSettings = settings => isDays(settings?.trialDays, 0) && isDays(settings?.subscriptionDays, 1)

export async function readSubscriptionSettings(db) {
  const { rows } = await db.query('SELECT data FROM site_settings WHERE key = $1', [SUBSCRIPTION_SETTINGS_KEY])
  const data = rows[0]?.data
  return {
    trialDays: isDays(data?.trialDays, 0) ? data.trialDays : config.trialDays,
    subscriptionDays: isDays(data?.subscriptionDays, 1) ? data.subscriptionDays : DEFAULT_SUBSCRIPTION_DAYS,
  }
}
