// תוסף Vite: יוצר בזמן הבנייה את עמודי הנחיתה כקבצי HTML מלאים, ומגיש אותם גם בסביבת הפיתוח.
import questions from '../src/data/seedQuestions.js'
import { LANDING_PAGES } from '../src/data/landingPages.js'
import { renderLandingPage } from '../src/utils/landingHtml.js'

export default function landingPages() {
  return {
    name: 'kidsquiz-landing-pages',
    generateBundle() {
      for (const page of LANDING_PAGES) {
        this.emitFile({ type: 'asset', fileName: `${page.slug}.html`, source: renderLandingPage(page, questions) })
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url.split('?')[0]
        const page = LANDING_PAGES.find(item => path === `/${item.slug}`)
        if (!page) return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(renderLandingPage(page, questions))
      })
    },
  }
}
