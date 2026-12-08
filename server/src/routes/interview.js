// שאלון ההכנה לריאיון: קריאה לתלמידה עם מנוי בתוקף, עריכה והחזרה למקור למנהל.
// נשמר ב-site_settings במפתח interview. רק השאלות נשמרות; תשובות התלמידות לא מגיעות לשרת
import { requireAdmin, requireUser } from '../guards.js'
import { withTransaction } from '../billing.js'
import { normalizeInterview, validateInterview } from '../../../src/utils/interviewContent.js'

const KEY = 'interview'

export async function userInterviewRoutes(app) {
  app.get('/interview', { preHandler: requireUser }, async () => {
    const { rows } = await app.pool.query('SELECT data FROM site_settings WHERE key = $1', [KEY])
    return { content: normalizeInterview(rows[0]?.data) }
  })
}

export async function adminInterviewRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)

  // content ריק (null) מחזיר לשאלון המקורי
  async function store(userId, content) {
    await withTransaction(pool, async client => {
      const before = await client.query('SELECT data FROM site_settings WHERE key = $1 FOR UPDATE', [KEY])
      if (content) {
        await client.query(
          `INSERT INTO site_settings (key, data, updated_by) VALUES ($1, $2, $3)
           ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now(), updated_by = EXCLUDED.updated_by`,
          [KEY, content, userId],
        )
      } else {
        await client.query('DELETE FROM site_settings WHERE key = $1', [KEY])
      }
      await client.query(
        'INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after) VALUES ($1, $2, \'settings\', $3, $4, $5)',
        [userId, 'update', KEY, before.rows[0]?.data ?? null, content],
      )
    })
  }

  app.put('/interview', async (request, reply) => {
    const { content, error } = validateInterview(request.body)
    if (error) return reply.code(400).send({ error })
    await store(request.user.id, content)
    return { success: true, content }
  })

  app.delete('/interview', async request => {
    await store(request.user.id, null)
    return { success: true, content: normalizeInterview(null) }
  })
}
