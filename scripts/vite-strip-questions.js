// תוסף Vite לבניית האתר המקוון (VITE_USE_API=true): מוציא את מאגר השאלות והתשובות מקובץ ה-JavaScript
// הציבורי, כדי שלא יהיה אפשר לקרוא אותו בלי מנוי. שם השאלות מגיעות מהשרת.
// מקובצי השאלות נשארים רק שמות הנושאים ותתי-הנושאים. בבנייה המקומית ובגרסת הדסקטופ לא משתנה כלום.
import { pathToFileURL } from 'node:url'

const QUESTION_FILE = /\/src\/data\/(seedQuestions|importedDemoQuestions|importedChallengeQuestions|seriesCompletionQuestions|[A-Za-z]+NewQuestions|mathEnglishQuestions)\.js$/
const ROUNDS_FILE = /\/src\/data\/contentRounds\.js$/

export default function stripQuestions() {
  let enabled = false
  return {
    name: 'kidsquiz-strip-questions',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      enabled = config.env.VITE_USE_API === 'true'
    },
    async load(id) {
      if (!enabled) return null
      const file = id.split('?')[0].split(String.fromCharCode(92)).join('/')
      // תיקוני ההגהה כוללים את נוסח השאלות והתשובות, ומוחלים באתר המקוון בשרת בלבד
      if (ROUNDS_FILE.test(file)) {
        return "export const CONTENT_ROUNDS = [{ version: 'server', fixes: { updates: [], removals: [] } }]"
      }
      if (!QUESTION_FILE.test(file)) return null
      const real = await import(pathToFileURL(file).href)
      // רק קבועים מילוליים (שם נושא, רשימת תתי-נושאים)
      const names = Object.entries(real)
        .filter(([name, value]) => name !== 'default' && (typeof value === 'string' || (Array.isArray(value) && value.every(item => typeof item === 'string')) || /_LEVELS$/.test(name)))
        .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`)
      return [...names, 'export default []'].join('\n')
    },
  }
}
