// טקסטים שהמנהל ערך באתר. הקריאה ציבורית (נשלחים רק הטקסטים ששונו),
// ושינוי או החזרה לנוסח המקורי: מנהל בלבד. נשמר ב-site_settings במפתח texts
import { requireAdmin } from '../guards.js'
import { withTransaction } from '../billing.js'
import { TEXTS } from '../../../src/data/siteTexts.js'
import { normalizeTextOverrides, validateTextOverride } from '../../../src/utils/siteTexts.js'

const KEY = 'texts'

export async function publicTextRoutes(app) {
  const { pool } = app
  app.get('/texts', async () => {
    const { rows } = await pool.query('SELECT data FROM site_settings WHERE key = $1', [KEY])
    return { texts: normalizeTextOverrides(rows[0]?.data, TEXTS) }
  })
}

export async function adminTextRoutes(app) {
  const { pool } = app
  app.addHook('preHandler', requireAdmin)

  const unknown = reply => reply.code(400).send({ error: 'טקסט לא מוכר' })

  // המיזוג נעשה ב-SQL, כדי ששני שינויים באותו רגע לא ידרסו זה את זה
  async function change(request, id, next) {
    return withTransaction(pool, async client => {
      const before = await client.query('SELECT data -> $1::text AS value FROM site_settings WHERE key = $2 FOR UPDATE', [id, KEY])
      const previous = before.rows[0]?.value ?? null
      if (next === null) {
        await client.query('UPDATE site_settings SET data = data - $1::text, updated_at = now(), updated_by = $2 WHERE key = $3', [id, request.user.id, KEY])
      } else {
        await client.query(
          `INSERT INTO site_settings (key, data, updated_by) VALUES ($1, jsonb_build_object($2::text, $3::text), $4)
           ON CONFLICT (key) DO UPDATE SET data = site_settings.data || jsonb_build_object($2::text, $3::text),
             updated_at = now(), updated_by = EXCLUDED.updated_by`,
          [KEY, id, next, request.user.id],
        )
      }
      if (previous !== next) {
        await client.query(
          'INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after) VALUES ($1, $2, \'texts\', $3, $4, $5)',
          [request.user.id, next === null ? 'reset' : 'update', id,
            previous === null ? null : { text: previous }, next === null ? null : { text: next }],
        )
      }
    })
  }

  app.put('/texts/:id', async (request, reply) => {
    const { id } = request.params
    if (!Object.hasOwn(TEXTS, id)) return unknown(reply)
    const checked = validateTextOverride(TEXTS[id], request.body?.text)
    if (!checked.ok) return reply.code(400).send({ error: checked.error })
    const changed = checked.text !== TEXTS[id]
    await change(request, id, changed ? checked.text : null)
    return { success: true, text: checked.text, changed }
  })

  app.delete('/texts/:id', async (request, reply) => {
    const { id } = request.params
    if (!Object.hasOwn(TEXTS, id)) return unknown(reply)
    await change(request, id, null)
    return { success: true }
  })
}
