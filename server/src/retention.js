// מדיניות הפרטיות: נתוני למידה והתקדמות נשמרים עד 90 יום מתום המנוי, ואז נמחקים.
// נמחקות רק תוצאות והתקדמות. החשבון, פרטי התלמידה והתשלומים נשארים.
// זהירות: המחיקה לא הפיכה. לכן נמחק רק מה שגם המנוי הסתיים וגם הנתון עצמו ישן מ-90 יום
// (כך שתאריך מנוי שהוזן בטעות בעבר לא מוחק תרגול מהזמן האחרון).
// לא נוגעים במנהלים, במנוי פעיל בלי תאריך סיום, ובמנוי שסומן "פג" בלי תאריך (לא ידוע מתי הסתיים).
import { config } from './config.js'

export const RETENTION_DAYS = 90

export async function purgeOldLearningData(db, now = Date.now()) {
  const cutoff = new Date(now - RETENTION_DAYS * 86400000)
  // פקודה אחת: או שהמחיקה והרישום ביומן קורים יחד, או ששום דבר לא קורה
  const { rows } = await db.query(
    `WITH due AS (
       SELECT id FROM users
        WHERE role = 'student'
          AND COALESCE(subscription_until,
                CASE WHEN subscription_status = 'trial' THEN subscription_date + make_interval(days => $2::int) END) < $1
     ), old_results AS (
       DELETE FROM results r USING due WHERE r.user_id = due.id AND r.created_at < $1 RETURNING r.user_id
     ), old_progress AS (
       DELETE FROM progress p USING due WHERE p.user_id = due.id AND p.updated_at < $1 RETURNING p.user_id
     ), removed AS (
       SELECT user_id, 1 AS result, 0 AS progress FROM old_results
       UNION ALL
       SELECT user_id, 0, 1 FROM old_progress
     )
     INSERT INTO audit_log (actor_id, action, entity, entity_id, after)
     SELECT NULL, 'retention', 'user', user_id::text, jsonb_build_object('results', sum(result), 'progress', sum(progress))
       FROM removed GROUP BY user_id
     RETURNING entity_id`,
    [cutoff, config.trialDays],
  )
  return rows.length
}
