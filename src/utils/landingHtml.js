// בונה את ה-HTML המלא של עמוד נחיתה. כל התוכן כתוב בקובץ (JavaScript רק מחליף טקסטים שנערכו), כדי שגם סורקים שלא מריצים קוד
// (כולל חלק ממנועי ה-AI) יקראו את כל התוכן. בקובץ הזה ובשרשרת הייבוא שלו ייבוא יחסי חייב סיומת .js
import { LANDING_COMMON, LANDING_PAGES } from '../data/landingPages.js'
import { SITE_NAME, SITE_URL } from '../data/seo.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escapeHtml = value => String(value).replace(/[&<>"]/g, char => ESCAPES[char])

// הגופן Assistant מוגש מהאתר עצמו (עמודי הנחיתה לא טוענים את ה-CSS של האפליקציה)
const FONT_RANGES = { hebrew: 'U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F', latin: 'U+0000-00FF,U+2000-206F,U+20AC,U+2122' }
export const LANDING_FONTS = Object.keys(FONT_RANGES).flatMap(subset => [400, 600, 700].map(weight => ({ subset, weight, file: `assistant-${subset}-${weight}-normal.woff2` })))
const FONT_FACES = LANDING_FONTS.map(font => `\n  @font-face{font-family:Assistant;font-weight:${font.weight};font-display:swap;src:url(/fonts/${font.file}) format("woff2");unicode-range:${FONT_RANGES[font.subset]}}`).join('')

const STYLE = `${FONT_FACES}
  body{margin:0;background:#f8fafc;color:#334155;font:18px/1.7 Assistant,sans-serif}
  main{max-width:44rem;margin:0 auto;padding:1.5rem 1rem 3rem}
  h1,h2{color:#020617;line-height:1.3}
  a{color:#1d4ed8;font-weight:600}
  .cta{display:inline-block;background:#1d4ed8;color:#fff;padding:.7rem 1.4rem;border-radius:.8rem;text-decoration:none}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:1rem;padding:1rem 1.25rem;margin:.75rem 0}
  summary{cursor:pointer;color:#1d4ed8;font-weight:600}
`

// עוטף טקסט שאפשר לערוך בניהול: landing-texts.js מחליף אותו לפי המזהה
const editable = (tag, id, text, attributes = '') => `<${tag}${attributes} data-text-id="${id}">${escapeHtml(text)}</${tag}>`
const common = (tag, id, attributes) => editable(tag, id, LANDING_COMMON[id], attributes)

function renderQuestion(question) {
  const options = question.options?.length
    ? `<ul>${question.options.map(option => `<li>${escapeHtml(option)}</li>`).join('')}</ul>`
    : ''
  const explanation = question.explanation ? `<p>${escapeHtml(question.explanation)}</p>` : ''
  return `<div class="card"><h3>${escapeHtml(question.text)}</h3>${options}<details>${common('summary', 'landing.samples.answer')}<p>${escapeHtml(question.correct_answer[0])}</p>${explanation}</details></div>`
}

export function renderLandingPage(page, questions) {
  const url = `${SITE_URL}/${page.slug}`
  const byId = new Map(questions.map(question => [question.id, question]))
  const samples = page.sampleIds.map(id => {
    const question = byId.get(id)
    // שאלה שהוסרה מהמאגר עוצרת את הבנייה, כדי שלא יתפרסם עמוד חסר
    if (!question) throw new Error(`שאלת דוגמה חסרה בעמוד ${page.slug}: ${id}`)
    return question
  })
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: page.title,
    description: page.description,
    url,
    inLanguage: 'he',
    author: { '@type': 'Person', name: 'נעמי פרבשטיין' },
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` },
  }).replace(/</g, '\\u003c')
  const others = LANDING_PAGES.filter(other => other.slug !== page.slug)

  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}" />
<meta name="robots" content="index, follow" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="he_IL" />
<meta property="og:site_name" content="${SITE_NAME}" />
<meta property="og:title" content="${escapeHtml(page.title)}" />
<meta property="og:description" content="${escapeHtml(page.description)}" />
<meta property="og:url" content="${url}" />
<script type="application/ld+json">${jsonLd}</script>
<style>${STYLE}</style>
<script src="/landing-texts.js" defer></script>
</head>
<body>
<main>
<p><a href="/">${SITE_NAME} - נעמי פרבשטיין</a></p>
${editable('h1', `landing.${page.slug}.heading`, page.heading)}
${page.intro.map((text, index) => editable('p', `landing.${page.slug}.intro${index + 1}`, text)).join('\n')}
<p>${common('a', 'landing.cta.register', ' class="cta" href="/auth?tab=register"')}</p>
${editable('h2', `landing.${page.slug}.topicsTitle`, page.topicsTitle)}
<ul>${page.topics.map(topic => `<li>${escapeHtml(topic)}</li>`).join('')}</ul>
${common('h2', 'landing.samples.title')}
${samples.map(renderQuestion).join('\n')}
<p>${common('a', 'landing.cta.continue', ' class="cta" href="/auth?tab=register"')}</p>
${common('h2', 'landing.more.title')}
<ul>${others.map(other => `<li><a href="/${other.slug}">${escapeHtml(other.linkLabel)}</a></li>`).join('')}<li>${common('a', 'landing.more.login', ' href="/auth"')}</li></ul>
</main>
</body>
</html>
`
}
