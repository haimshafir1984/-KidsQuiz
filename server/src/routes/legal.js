// דפי התנאים, הפרטיות והנגישות: קריאה ציבורית, עריכה והחזרה למקור למנהל.
// נשמר ב-site_settings במפתח legal, וכל שינוי נרשם ביומן עם הנוסח הקודם
import { requireAdmin } from '../guards.js'
import { withTransaction } from '../billing.js'
import { normalizeLegal, validateLegal } from '../../../src/utils/legalContent.js'

const KEY = 'legal'

export async function publicLegalRoutes(app) {
  app.get('/legal', async () => {
    const { rows } = await app.pool.query('SELECT data FROM site_settings WHERE key = $1', [KEY])
    return { content: normalizeLegal(rows[0]?.data) }
  })
}

export async function adminLegalRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)

  // content ריק (null) מחזיר לנוסח שבקוד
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

  app.put('/legal', async (request, reply) => {
    const { content, error } = validateLegal(request.body)
    if (error) return reply.code(400).send({ error })
    await store(request.user.id, content)
    return { success: true, content }
  })

  app.delete('/legal', async request => {
    await store(request.user.id, null)
    return { success: true, content: normalizeLegal(null) }
  })
}
