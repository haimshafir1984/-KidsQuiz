// ייצוא נתוני תלמיד לקובץ Excel (.xlsx): כותרות בעברית, כיוון מימין לשמאל, גיליון לכל סוג נתונים.
// לא כולל סיסמאות, hash, אסימונים או מזהים טכניים.
import ExcelJS from 'exceljs'

const GRADE_LABELS = {
  'grade-8': 'הכנה למבחני כניסה לסמינר',
  'grade-12': 'הכנה למבחני תי"ל',
  'thinking-challenge': 'אתגר מחשבתי',
}
const ACTIVITY_LABELS = { practice: 'תרגול', exam: 'מבחן', assessment: 'שאלון' }
const STATUS_LABELS = { trial: 'תקופת ניסיון', active: 'מנוי פעיל', expired: 'המנוי הסתיים' }

const METHOD_LABELS = { online: 'תשלום מקוון', bank_transfer: 'העברה בנקאית', cash: 'מזומן', check: 'צ\'ק', other: 'אחר' }
const PAYMENT_STATUS_LABELS = { pending: 'ממתין', paid: 'שולם', cancelled: 'בוטל' }

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }
const BORDER = { style: 'thin', color: { argb: 'FFCBD5E1' } }

const asDate = value => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
const asNumber = value => (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null)
const label = (map, value) => (value ? (map[value] || String(value)) : '')

// שם קובץ בטוח: שם התלמיד + תאריך הייצוא
export function exportFileName(profile, now = new Date()) {
  const name = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || profile.username || 'תלמיד'
  // eslint-disable-next-line no-control-regex
  const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, '_').slice(0, 60) || 'תלמיד'
  return `${safe}_${now.toISOString().slice(0, 10)}.xlsx`
}

function addSheet(workbook, title, columns, rows) {
  const sheet = workbook.addWorksheet(title, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] })
  sheet.columns = columns.map(column => ({ header: column.header, key: column.key, width: column.width, style: column.style || {} }))
  for (const row of rows) sheet.addRow(row)
  if (rows.length === 0) sheet.addRow({ [columns[0].key]: 'אין נתונים' })

  sheet.eachRow(row => {
    row.eachCell({ includeEmpty: true }, cell => {
      cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true, readingOrder: 'rtl' }
      cell.border = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER }
    })
  })
  sheet.getRow(1).eachCell({ includeEmpty: true }, cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
    cell.fill = HEADER_FILL
  })
  sheet.getRow(1).height = 24
  return sheet
}

// data: תוצאת exportUserData; extra: { disabled }
export async function buildStudentWorkbook(data, extra = {}) {
  const { profile } = data
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'KidsQuiz'
  workbook.created = new Date()

  addSheet(workbook, 'פרטים אישיים', [
    { header: 'שם פרטי', key: 'first', width: 18 },
    { header: 'שם משפחה', key: 'last', width: 18 },
    { header: 'שם משתמש', key: 'username', width: 22 },
    { header: 'מייל', key: 'email', width: 30 },
    { header: 'טלפון', key: 'phone', width: 16 },
    { header: 'עיר', key: 'city', width: 18 },
    { header: 'תאריך לידה', key: 'birth', width: 16 },
  ], [{
    first: profile.first_name || '', last: profile.last_name || '', username: profile.username || '',
    email: profile.email || '', phone: profile.phone || '', city: profile.city || '', birth: profile.birth_date || '',
  }])

  const dateStyle = { numFmt: 'dd/mm/yyyy' }
  const dateTimeStyle = { numFmt: 'dd/mm/yyyy hh:mm' }
  addSheet(workbook, 'מנוי וחשבון', [
    { header: 'סטטוס מנוי', key: 'status', width: 18 },
    { header: 'תאריך הרשמה', key: 'joined', width: 18, style: dateStyle },
    { header: 'תוקף עד', key: 'until', width: 18, style: dateStyle },
    { header: 'מצב החשבון', key: 'account', width: 16 },
    { header: 'כניסה אחרונה', key: 'lastLogin', width: 20, style: dateTimeStyle },
    { header: 'אישור תנאי שימוש', key: 'terms', width: 20, style: dateStyle },
  ], [{
    status: label(STATUS_LABELS, profile.subscription_status),
    joined: asDate(profile.subscription_date || profile.created_at),
    until: asDate(profile.subscription_until),
    account: extra.disabled ? 'חסום' : 'פעיל',
    lastLogin: asDate(profile.last_login_at),
    terms: asDate(profile.terms_accepted_at),
  }])

  const progressRows = (data.progress || []).map(row => {
    const entry = row.data || {}
    const results = Array.isArray(entry.results) ? entry.results : []
    return {
      grade: label(GRADE_LABELS, entry.grade), subject: entry.subject || '', level: entry.level || '',
      activity: label(ACTIVITY_LABELS, entry.activityType),
      answered: results.length, correct: results.filter(item => item?.correct).length,
      total: asNumber(entry.questionCount), updated: asDate(entry.updatedAt || row.updated_at),
    }
  })
  addSheet(workbook, 'התקדמות בלמידה', [
    { header: 'קטגוריה', key: 'grade', width: 28 },
    { header: 'נושא', key: 'subject', width: 24 },
    { header: 'רמה / תת-נושא', key: 'level', width: 24 },
    { header: 'סוג פעילות', key: 'activity', width: 14 },
    { header: 'נענו', key: 'answered', width: 10 },
    { header: 'נכונות', key: 'correct', width: 10 },
    { header: 'סך שאלות', key: 'total', width: 12 },
    { header: 'עודכן', key: 'updated', width: 20, style: dateTimeStyle },
  ], progressRows)

  const resultRows = (data.results || []).map(item => ({
    date: asDate(item.date), grade: label(GRADE_LABELS, item.age || item.grade), subject: item.subject || '',
    level: item.level || '', activity: label(ACTIVITY_LABELS, item.activityType),
    score: asNumber(item.score), total: asNumber(item.total), percent: asNumber(item.percent),
  }))
  addSheet(workbook, 'תוצאות חידונים', [
    { header: 'תאריך', key: 'date', width: 20, style: dateTimeStyle },
    { header: 'קטגוריה', key: 'grade', width: 28 },
    { header: 'נושא', key: 'subject', width: 24 },
    { header: 'רמה / תת-נושא', key: 'level', width: 24 },
    { header: 'סוג פעילות', key: 'activity', width: 14 },
    { header: 'תשובות נכונות', key: 'score', width: 16 },
    { header: 'מתוך', key: 'total', width: 10 },
    { header: 'אחוז הצלחה', key: 'percent', width: 14, style: { numFmt: '0"%"' } },
  ], resultRows)

  const paymentRows = (data.payments || []).map(item => ({
    date: asDate(item.paid_at || item.created_at), plan: item.plan_name || '',
    amount: asNumber(item.amount_agorot) === null ? null : item.amount_agorot / 100,
    days: asNumber(item.duration_days),
    method: label(METHOD_LABELS, item.method), status: label(PAYMENT_STATUS_LABELS, item.status),
  }))
  addSheet(workbook, 'תשלומים', [
    { header: 'תאריך', key: 'date', width: 20, style: dateTimeStyle },
    { header: 'מסלול', key: 'plan', width: 24 },
    { header: 'סכום (₪)', key: 'amount', width: 14, style: { numFmt: '#,##0.00' } },
    { header: 'ימים', key: 'days', width: 10 },
    { header: 'אמצעי תשלום', key: 'method', width: 18 },
    { header: 'מצב', key: 'status', width: 12 },
  ], paymentRows)

  return workbook
}

// דוח כספים למנהל: גיליון תשלומים (לפי המסננים) וגיליון סיכום. payments ו-summary מ-loadFinanceExport
export async function buildPaymentsWorkbook({ payments, summary }, filters = {}) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'KidsQuiz'
  workbook.created = new Date()
  const money = agorot => agorot / 100

  addSheet(workbook, 'תשלומים', [
    { header: 'תאריך', key: 'date', width: 20, style: { numFmt: 'dd/mm/yyyy hh:mm' } },
    { header: 'שם', key: 'name', width: 22 },
    { header: 'מייל', key: 'email', width: 30 },
    { header: 'טלפון', key: 'phone', width: 16 },
    { header: 'מסלול', key: 'plan', width: 22 },
    { header: 'סכום (₪)', key: 'amount', width: 14, style: { numFmt: '#,##0.00' } },
    { header: 'תשלומים', key: 'installments', width: 10 },
    { header: 'אמצעי תשלום', key: 'method', width: 16 },
    { header: 'סטטוס', key: 'status', width: 12 },
    { header: 'מספר עסקה', key: 'transaction', width: 18 },
    { header: 'הערה', key: 'note', width: 30 },
  ], payments.map(item => ({
    date: asDate(item.at), name: item.name, email: item.email, phone: item.phone, plan: item.planName,
    amount: money(item.amountAgorot), installments: item.installments,
    method: label(METHOD_LABELS, item.method), status: label(PAYMENT_STATUS_LABELS, item.status),
    transaction: item.transactionId, note: item.note,
  })))

  const range = filters.from || filters.to ? `${filters.from || 'ההתחלה'} עד ${filters.to || 'היום'}` : 'כל התקופה'
  addSheet(workbook, 'סיכום', [
    { header: 'נושא', key: 'topic', width: 28 },
    { header: 'מספר תשלומים', key: 'count', width: 16 },
    { header: 'סכום (₪)', key: 'amount', width: 16, style: { numFmt: '#,##0.00' } },
  ], [
    { topic: `סך הכול (${range})`, count: summary.count, amount: money(summary.totalAgorot) },
    { topic: 'מזה: תשלום מקוון', count: summary.onlineCount, amount: money(summary.onlineAgorot) },
    { topic: 'מזה: רישום ידני', count: summary.manualCount, amount: money(summary.manualAgorot) },
    { topic: 'ממוצע לתשלום', count: null, amount: money(summary.averageAgorot) },
  ])
  return workbook
}
