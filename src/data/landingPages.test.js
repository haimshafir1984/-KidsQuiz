import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import questions from './seedQuestions'
import { LANDING_PAGES } from './landingPages'
import { HOME_META } from './seo'
import { TEXTS } from './siteTexts'
import { renderLandingPage } from '../utils/landingHtml'

const read = path => readFileSync(join(process.cwd(), path), 'utf8')
const KEYWORDS = ['טוב לדעת', 'נעמי פרבשטיין', 'הכנה למבחני כניסה לסמינרים']

describe('עמודי נחיתה', () => {
  test.each(LANDING_PAGES)('$slug: מילות המפתח, שאלות הדוגמה, והקוד היחיד הוא החלפת הטקסטים', page => {
    const html = renderLandingPage(page, questions)
    for (const keyword of KEYWORDS) expect(html).toContain(keyword)
    expect(html.match(/<details>/g)).toHaveLength(page.sampleIds.length)
    expect(html).not.toMatch(/<script(?! type="application\/ld\+json"| src="\/landing-texts\.js" defer)/)
  })

  test('כל טקסט של עמודי הנחיתה במאגר מסומן בעמוד, בנוסח שבמאגר', () => {
    const html = LANDING_PAGES.map(page => renderLandingPage(page, questions)).join('')
    for (const [id, text] of Object.entries(TEXTS).filter(([key]) => key.startsWith('landing.'))) {
      expect(html).toContain(`data-text-id="${id}">${text}<`)
    }
  })

  test('כל עמוד מופיע במפת האתר ומקושר מעמוד הפתיחה', () => {
    for (const { slug } of LANDING_PAGES) {
      expect(read('public/sitemap.xml')).toContain(`/${slug}</loc>`)
      expect(read('src/pages/WelcomePage.jsx')).toContain(`'/${slug}'`)
    }
  })

  test('התוכן הקבוע ב-index.html זהה לטקסטים של עמוד הפתיחה ומקשר לעמודים', () => {
    const html = read('index.html')
    const ids = ['title', 'subtitle', 'about.title', 'about.text', 'about.link.seminar', 'about.link.dinim', 'about.link.tanach']
    for (const id of ids) expect(html).toContain(`>${TEXTS[`welcome.${id}`]}</`)
    for (const { slug } of LANDING_PAGES) expect(html).toContain(`href="/${slug}"`)
  })

  test('index.html זהה לערכי עמוד הפתיחה ב-seo.js', () => {
    const html = read('index.html')
    expect(html).toContain(`<title>${HOME_META.title}</title>`)
    expect(html).toContain(`name="description" content="${HOME_META.description}"`)
    expect(html).toContain(`property="og:title" content="${HOME_META.title}"`)
    expect(html).toContain(`property="og:description" content="${HOME_META.description}"`)
  })
})
