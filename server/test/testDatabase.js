// בחירת בסיס הנתונים לבדיקות השרת, ואיפוסו.
// הבדיקות מוחקות את סכמת public, ולכן מותר להן לעשות את זה רק בבסיס kidsquiz_test במחשב המקומי.
// לא קוראים את TEST_DATABASE_URL הכללי: משתמשים בו גם פרויקטים אחרים, ובעבר נמחק כך בסיס שלהם.

const TEST_DB_NAME = 'kidsquiz_test'
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

export const DEFAULT_TEST_DB = `postgres://postgres@localhost:5432/${TEST_DB_NAME}`

// ההודעות לא כוללות את כתובת החיבור, כדי שסיסמה לא תופיע בפלט
const refuse = reason => new Error(
  `בדיקות השרת לא הורצו: ${reason}. הבדיקות מוחקות את הנתונים, ולכן מותר להריץ אותן רק מול בסיס מקומי בשם ${TEST_DB_NAME} (KIDSQUIZ_TEST_DATABASE_URL).`,
)

export function resolveTestDatabase(env) {
  const value = env.KIDSQUIZ_TEST_DATABASE_URL || DEFAULT_TEST_DB
  let url
  try {
    url = new URL(value)
  } catch {
    throw refuse('כתובת החיבור לא תקינה')
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw refuse('זו לא כתובת PostgreSQL')
  if (!LOCAL_HOSTS.includes(url.hostname)) throw refuse('השרת אינו במחשב המקומי')
  // פרמטרים כמו ?host= משנים את היעד של החיבור
  if (url.search) throw refuse('כתובת החיבור כוללת פרמטרים')
  if (url.pathname !== `/${TEST_DB_NAME}`) throw refuse('שם הבסיס אחר')
  return value
}

// בדיקה נוספת מול השרת עצמו, רגע לפני המחיקה
export async function resetTestDatabase(pool) {
  const { rows } = await pool.query('SELECT current_database() AS name')
  if (rows[0]?.name !== TEST_DB_NAME) throw refuse('החיבור הגיע לבסיס אחר')
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
}
