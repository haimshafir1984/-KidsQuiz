// דוח כספים למנהל: סיכומים, טבלת תשלומים עם סינון, ומנויים שעומדים לפוג.
// הכול נקרא מטבלת payments ולא משנה דבר. תאריכים נקבעים לפי שעון ישראל.
const TIMEZONE = 'Asia/Jerusalem'
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const STATUSES = ['paid', 'cancelled', 'pending', 'all']
const METHODS = ['all', 'online', 'manual', 'bank_transfer', 'cash', 'check', 'other']
const TABLE_LIMIT = 500
const EXPORT_LIMIT = 20000
const EXPIRING_DAYS = 14

const isRealDate = text => DATE_PATTERN.test(text) && !Number.isNaN(new Date(`${text}T00:00:00Z`).getTime())

// מחזיר { filters } או { error }
export function parseFinanceFilters(query = {}) {
  const status = STATUSES.includes(query.status) ? query.status : 'paid'
  const method = METHODS.includes(query.method) ? query.method : 'all'
  const from = isRealDate(query.from) ? query.from : null
  const to = isRealDate(query.to) ? query.to : null
  if (query.from && !from) return { error: 'תאריך ההתחלה אינו תקין' }
  if (query.to && !to) return { error: 'תאריך הסיום אינו תקין' }
  if (from && to && from > to) return { error: 'תאריך ההתחלה מאוחר מתאריך הסיום' }
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 60) : ''
  return { filters: { status, method, from, to, search } }
}

// תנאי השאילתה לפי המסננים. "all" לא כולל תשלומים שנפתחו ולא הושלמו
function buildWhere(filters) {
  const values = []
  const conditions = []
  const add = (sql, value) => { values.push(value); conditions.push(sql.replace('?', `$${values.length}`)) }

  if (filters.status === 'all') conditions.push(`p.status IN ('paid', 'cancelled')`)
  else add('p.status = ?', filters.status)
  if (filters.method === 'manual') conditions.push(`p.method <> 'online'`)
  else if (filters.method !== 'all') add('p.method = ?', filters.method)
  const day = `(COALESCE(p.paid_at, p.created_at) AT TIME ZONE '${TIMEZONE}')::date`
  if (filters.from) add(`${day} >= ?::date`, filters.from)
  if (filters.to) add(`${day} <= ?::date`, filters.to)
  if (filters.search) {
    values.push(`%${filters.search.replace(/[\\%_]/g, match => `\\${match}`)}%`)
    const slot = `$${values.length}`
    conditions.push(`(p.payer_name ILIKE ${slot} OR u.first_name ILIKE ${slot} OR u.last_name ILIKE ${slot}
      OR u.email ILIKE ${slot} OR u.phone ILIKE ${slot} OR p.provider_transaction_id ILIKE ${slot} OR p.note ILIKE ${slot})`)
  }
  return { where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '', values }
}

const FROM_CLAUSE = 'FROM payments p LEFT JOIN users u ON u.id = p.user_id'
const toNumber = value => Number(value || 0)

export function publicFinanceRow(row) {
  const name = `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.payer_name || row.username || ''
  return {
    id: row.id,
    userId: row.user_id,
    at: row.at,
    name,
    email: row.email || '',
    phone: row.phone || '',
    planName: row.plan_name,
    amountAgorot: row.amount_agorot,
    installments: row.installments,
    method: row.method,
    status: row.status,
    // מספר עסקה רלוונטי רק לתשלום מקוון; ברישום ידני זה מזהה פנימי
    transactionId: row.method === 'online' ? row.provider_transaction_id || '' : '',
    note: row.note || '',
    subscriptionUntil: row.subscription_until_after,
  }
}

async function selectRows(pool, filters, limit) {
  const { where, values } = buildWhere(filters)
  const { rows } = await pool.query(
    `SELECT p.id, p.user_id, p.payer_name, p.plan_name, p.amount_agorot, p.installments, p.method, p.status,
            p.provider_transaction_id, p.note, p.subscription_until_after, COALESCE(p.paid_at, p.created_at) AS at,
            u.first_name, u.last_name, u.email, u.phone, u.username
     ${FROM_CLAUSE} ${where}
     ORDER BY at DESC, p.id LIMIT ${limit}`,
    values,
  )
  return rows
}

// סיכום של מה שמוצג בטבלה (אחרי הסינון)
async function summarizeFiltered(pool, filters) {
  const { where, values } = buildWhere(filters)
  const { rows } = await pool.query(
    `SELECT COUNT(*) AS count, COALESCE(SUM(p.amount_agorot), 0) AS total,
            COUNT(*) FILTER (WHERE p.method = 'online') AS online_count,
            COALESCE(SUM(p.amount_agorot) FILTER (WHERE p.method = 'online'), 0) AS online_total,
            COUNT(*) FILTER (WHERE p.method <> 'online') AS manual_count,
            COALESCE(SUM(p.amount_agorot) FILTER (WHERE p.method <> 'online'), 0) AS manual_total
     ${FROM_CLAUSE} ${where}`,
    values,
  )
  const row = rows[0]
  const count = toNumber(row.count)
  const total = toNumber(row.total)
  return {
    count,
    totalAgorot: total,
    averageAgorot: count > 0 ? Math.round(total / count) : 0,
    onlineCount: toNumber(row.online_count),
    onlineAgorot: toNumber(row.online_total),
    manualCount: toNumber(row.manual_count),
    manualAgorot: toNumber(row.manual_total),
  }
}

// סיכומי הכנסות קבועים (לא תלויים בסינון): החודש, מתחילת השנה, וסך הכול. רק תשלומים ששולמו
async function summarizeTotals(pool) {
  const local = `(paid_at AT TIME ZONE '${TIMEZONE}')`
  const nowLocal = `(now() AT TIME ZONE '${TIMEZONE}')`
  const { rows } = await pool.query(
    `SELECT
       COALESCE(SUM(amount_agorot) FILTER (WHERE ${local} >= date_trunc('month', ${nowLocal})), 0) AS month_total,
       COUNT(*) FILTER (WHERE ${local} >= date_trunc('month', ${nowLocal})) AS month_count,
       COALESCE(SUM(amount_agorot) FILTER (WHERE ${local} >= date_trunc('year', ${nowLocal})), 0) AS year_total,
       COUNT(*) FILTER (WHERE ${local} >= date_trunc('year', ${nowLocal})) AS year_count,
       COALESCE(SUM(amount_agorot), 0) AS all_total,
       COUNT(*) AS all_count
     FROM payments WHERE status = 'paid' AND paid_at IS NOT NULL`,
  )
  const row = rows[0]
  return {
    monthAgorot: toNumber(row.month_total), monthCount: toNumber(row.month_count),
    yearAgorot: toNumber(row.year_total), yearCount: toNumber(row.year_count),
    allAgorot: toNumber(row.all_total), allCount: toNumber(row.all_count),
  }
}

// תלמידים שהמנוי שלהם מסתיים בשבועיים הקרובים (חשבונות פעילים בלבד)
async function listExpiring(pool) {
  const { rows } = await pool.query(
    `SELECT id, username, first_name, last_name, email, phone, subscription_status, subscription_until
     FROM users
     WHERE role <> 'admin' AND NOT disabled AND subscription_status <> 'expired'
       AND subscription_until BETWEEN now() AND now() + make_interval(days => $1)
     ORDER BY subscription_until LIMIT 50`,
    [EXPIRING_DAYS],
  )
  return rows.map(row => ({
    id: row.id,
    name: `${row.first_name || ''} ${row.last_name || ''}`.trim() || row.username,
    email: row.email || '',
    phone: row.phone || '',
    status: row.subscription_status,
    until: row.subscription_until,
  }))
}

export async function buildFinanceReport(pool, filters) {
  const [rows, filtered, totals, expiring, reviews] = await Promise.all([
    selectRows(pool, filters, TABLE_LIMIT + 1),
    summarizeFiltered(pool, filters),
    summarizeTotals(pool),
    listExpiring(pool),
    pool.query(`SELECT COUNT(DISTINCT payment_id) AS n FROM payment_events WHERE kind = 'review' AND resolved_at IS NULL`),
  ])
  return {
    totals,
    filtered,
    expiring,
    expiringDays: EXPIRING_DAYS,
    pendingReviews: toNumber(reviews.rows[0].n),
    truncated: rows.length > TABLE_LIMIT,
    payments: rows.slice(0, TABLE_LIMIT).map(publicFinanceRow),
  }
}

export async function loadFinanceExport(pool, filters) {
  const [rows, summary] = await Promise.all([selectRows(pool, filters, EXPORT_LIMIT), summarizeFiltered(pool, filters)])
  return { payments: rows.map(publicFinanceRow), summary }
}
