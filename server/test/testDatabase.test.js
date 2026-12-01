// ההגנה על בסיס הנתונים של הבדיקות. לא מתחברים לאף בסיס
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_TEST_DB, resetTestDatabase, resolveTestDatabase } from './testDatabase.js'

const resolve = url => resolveTestDatabase({ KIDSQUIZ_TEST_DATABASE_URL: url })

describe('בחירת בסיס הנתונים לבדיקות', () => {
  test('בלי הגדרה משתמשים ב-kidsquiz_test המקומי', () => {
    assert.equal(resolveTestDatabase({}), DEFAULT_TEST_DB)
  })

  test('המשתנה הכללי TEST_DATABASE_URL, שמשמש גם פרויקטים אחרים, לא נקרא', () => {
    assert.equal(resolveTestDatabase({ TEST_DATABASE_URL: 'postgres://postgres@localhost:5433/other_project_test' }), DEFAULT_TEST_DB)
  })

  test('משתנה ייעודי מאפשר פורט, משתמש וכתובת מקומית אחרים', () => {
    for (const url of [
      'postgres://tester:secret@127.0.0.1:5433/kidsquiz_test',
      'postgresql://postgres@[::1]:5432/kidsquiz_test',
    ]) assert.equal(resolve(url), url)
  })

  test('מסרבים לכל בסיס אחר, לשרת מרוחק ולפרמטרים שמשנים את היעד', () => {
    for (const url of [
      'postgres://postgres@localhost:5433/other_project_test',
      'postgres://postgres@localhost:5432/kidsquiz',
      'postgres://postgres@localhost:5432/kidsquiz_test_old',
      'postgres://postgres@localhost:5432/',
      'postgres://postgres@db.example.com:5432/kidsquiz_test',
      'postgres://postgres@localhost:5432/kidsquiz_test?host=db.example.com',
      'mysql://root@localhost/kidsquiz_test',
      'kidsquiz_test',
    ]) assert.throws(() => resolve(url), /kidsquiz_test/, url)
  })

  test('הודעת הסירוב לא כוללת את כתובת החיבור או את הסיסמה', () => {
    assert.throws(() => resolve('postgres://admin:TopSecret@localhost:5432/production'), error => !/TopSecret|admin:/.test(error.message))
  })
})

describe('איפוס בסיס הבדיקות', () => {
  const fakePool = database => {
    const queries = []
    return {
      queries,
      query: async sql => {
        queries.push(sql)
        return { rows: /current_database/.test(sql) ? [{ name: database }] : [] }
      },
    }
  }

  test('מוחקים רק אחרי שהשרת מאשר שהחיבור הוא ל-kidsquiz_test', async () => {
    const pool = fakePool('kidsquiz_test')
    await resetTestDatabase(pool)
    assert.match(pool.queries[0], /current_database/)
    assert.match(pool.queries[1], /DROP SCHEMA public CASCADE/)
  })

  test('מחוברים לבסיס אחר: לא נשלחת שום פקודת מחיקה', async () => {
    const pool = fakePool('other_project_test')
    await assert.rejects(resetTestDatabase(pool), /kidsquiz_test/)
    assert.ok(!pool.queries.some(sql => /DROP/i.test(sql)))
  })
})
