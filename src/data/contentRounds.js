// כל סבבי ההגהה לפי הסדר. סבב חדש מתווסף בסוף, ולא משנים סבב קודם.
import round1 from './contentFixes.js'
import round2 from './contentFixesRound2.js'
import round3 from './contentFixesRound3.js'
import round4 from './contentFixesRound4.js'
import round5 from './contentFixesRound5.js'

export const CONTENT_ROUNDS = [
  { version: 'proofreading-1', fixes: round1 },
  { version: 'proofreading-2', fixes: round2 },
  { version: 'proofreading-3', fixes: round3 },
  { version: 'proofreading-4', fixes: round4 },
  { version: 'similar-answers-5', fixes: round5 },
]
