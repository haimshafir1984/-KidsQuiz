// קודי קופון: נרמול קוד ובדיקה אם אפשר להשתמש בו.
export const COUPON_PROVIDER = 'coupon'
export const CODE_PATTERN = /^[A-Z0-9א-ת-]{3,30}$/

// רווחים ואותיות קטנות לא משנים: "tov 2000" ו-"TOV2000" הם אותו קוד
export const normalizeCode = value => (typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase().slice(0, 40) : '')

// קוד פעיל, בתוקף (לפי התאריך בישראל) ושנשארו בו שימושים. אחרת null, בלי לגלות למה
export async function findUsableCoupon(db, code, { lock = false } = {}) {
  const { rows } = await db.query(
    `SELECT * FROM coupons WHERE code = $1 AND active
       AND (expires_on IS NULL OR expires_on >= (now() AT TIME ZONE 'Asia/Jerusalem')::date)
     ${lock ? 'FOR UPDATE' : ''}`,
    [code],
  )
  const coupon = rows[0]
  if (!coupon) return null
  // נספר אחרי הנעילה, כדי ששתי בקשות במקביל לא יעברו את המכסה
  const used = await db.query('SELECT count(*)::int AS n FROM coupon_redemptions WHERE coupon_id = $1', [coupon.id])
  return used.rows[0].n < coupon.max_uses ? coupon : null
}

export async function hasRedeemed(db, couponId, userId) {
  const { rowCount } = await db.query('SELECT 1 FROM coupon_redemptions WHERE coupon_id = $1 AND user_id = $2', [couponId, userId])
  return rowCount > 0
}
