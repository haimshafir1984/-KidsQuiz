// תוסף Vite: יוצר בזמן הבנייה את עמודי הנחיתה כקבצי HTML מלאים, ומגיש אותם גם בסביבת הפיתוח.
import { readFileSync } from 'node:fs'
import questions from '../src/data/seedQuestions.js'
import { LANDING_PAGES } from '../src/data/landingPages.js'
import { LANDING_FONTS, renderLandingPage } from '../src/utils/landingHtml.js'

const readFont = file => readFileSync(new URL(`../node_modules/@fontsource/assistant/files/${file}`, import.meta.url))

export default function landingPages() {
  return {
    name: 'kidsquiz-landing-pages',
    generateBundle() {
      for (const font of LANDING_FONTS) {
        this.emitFile({ type: 'asset', fileName: `fonts/${font.file}`, source: readFont(font.file) })
      }
      for (const page of LANDING_PAGES) {
        this.emitFile({ type: 'asset', fileName: `${page.slug}.html`, source: renderLandingPage(page, questions) })
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url.split('?')[0]
        const font = LANDING_FONTS.find(item => path === `/fonts/${item.file}`)
        if (font) {
          response.setHeader('Content-Type', 'font/woff2')
          return response.end(readFont(font.file))
        }
        const page = LANDING_PAGES.find(item => path === `/${item.slug}`)
        if (!page) return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(renderLandingPage(page, questions))
      })
    },
  }
}
