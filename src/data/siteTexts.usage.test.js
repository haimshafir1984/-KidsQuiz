import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { SCREEN_LABELS, TEXTS } from './siteTexts'

// שומר שהמאגר והמסכים לא יתפצלו: כל מזהה שמסך משתמש בו קיים במאגר, וכל מזהה במאגר בשימוש
const SRC = join(process.cwd(), 'src')

function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.jsx$/.test(name) && !/\.test\.jsx$/.test(name) ? [path] : []
  })
}

const screens = Object.keys(SCREEN_LABELS).join('|')
const literalPattern = new RegExp(`['"]((?:${screens})\\.[A-Za-z0-9.-]+)['"]`, 'g')
const templatePattern = new RegExp(`\`((?:${screens})\\.[^\`]*\\$\\{[^\`]*)\``, 'g')

const code = sourceFiles(SRC).map(path => readFileSync(path, 'utf8')).join('\n')
const literals = [...new Set([...code.matchAll(literalPattern)].map(match => match[1]))]
const templates = [...new Set([...code.matchAll(templatePattern)].map(match => match[1]))]
// טקסטי עמודי הנחיתה לא מופיעים במסכי React, ונבדקים ב-landingPages.test.js
const ids = Object.keys(TEXTS).filter(id => !id.startsWith('landing.'))

// תבנית דינמית כמו grade.${grade.value}.label הופכת לביטוי רגולרי
const templateMatchers = templates.map(template => new RegExp(`^${template
  .replace(/[.*+?^()|[\]\\]/g, '\\$&')
  .replace(/\$\{[^}]*\}/g, '[A-Za-z0-9.-]+')}$`))

describe('שימוש במאגר הטקסטים', () => {
  test('כל מזהה שהמסכים משתמשים בו קיים במאגר (או קידומת של מזהים, למשל welcome.feature.1)', () => {
    const missing = literals.filter(id => !Object.hasOwn(TEXTS, id) && !ids.some(known => known.startsWith(`${id}.`)))
    expect(missing).toEqual([])
  })

  test('כל מזהה במאגר מופיע בקוד של מסך', () => {
    const unused = ids.filter(id => {
      if (literals.includes(id)) return false
      if (literals.some(prefix => id.startsWith(`${prefix}.`))) return false
      return !templateMatchers.some(matcher => matcher.test(id))
    })
    expect(unused).toEqual([])
  })
})
