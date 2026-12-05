// בונה את ה-HTML המלא של עמוד נחיתה. קובץ סטטי בלי JavaScript, כדי שגם סורקים שלא מריצים קוד
// (כולל חלק ממנועי ה-AI) יקראו את כל התוכן. בקובץ הזה ובשרשרת הייבוא שלו ייבוא יחסי חייב סיומת .js
import { LANDING_PAGES } from '../data/landingPages.js'
import { SITE_NAME, SITE_URL } from '../data/seo.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escapeHtml = value => String(value).replace(/[&<>"]/g, char => ESCAPES[char])

const STYLE = `
  body{margin:0;background:#f8fafc;color:#334155;font:18px/1.7 Assistant,"Segoe UI",Arial,sans-serif}
  main{max-width:44rem;margin:0 auto;padding:1.5rem 1rem 3rem}
  h1,h2{color:#020617;line-height:1.3}
  a{color:#1d4ed8;font-weight:600}
  .cta{display:inline-block;background:#1d4ed8;color:#fff;padding:.7rem 1.4rem;border-radius:.8rem;text-decoration:none}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:1rem;padding:1rem 1.25rem;margin:.75rem 0}
  summary{cursor:pointer;color:#1d4ed8;font-weight:600}
`

function renderQuestion(question) {
  const options = question.options?.length
    ? `<ul>${question.options.map(option => `<li>${escapeHtml(option)}</li>`).join('')}</ul>`
    : ''
  const explanation = question.explanation ? `<p>${escapeHtml(question.explanation)}</p>` : ''
  return `<div class="card"><h3>${escapeHtml(question.text)}</h3>${options}<details><summary>הצגת התשובה</summary><p>${escapeHtml(question.correct_answer[0])}</p>${explanation}</details></div>`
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
</head>
<body>
<main>
<p><a href="/">${SITE_NAME} - נעמי פרבשטיין</a></p>
<h1>${escapeHtml(page.heading)}</h1>
${page.intro.map(text => `<p>${escapeHtml(text)}</p>`).join('\n')}
<p><a class="cta" href="/auth?tab=register">יצירת חשבון חדש</a></p>
<h2>${escapeHtml(page.topicsTitle)}</h2>
<ul>${page.topics.map(topic => `<li>${escapeHtml(topic)}</li>`).join('')}</ul>
<h2>שאלות לדוגמה</h2>
${samples.map(renderQuestion).join('\n')}
<p><a class="cta" href="/auth?tab=register">להמשך תרגול: הרשמה</a></p>
<h2>עוד בהכנה לסמינר</h2>
<ul>${others.map(other => `<li><a href="/${other.slug}">${escapeHtml(other.linkLabel)}</a></li>`).join('')}<li><a href="/auth">כניסה לחשבון</a></li></ul>
</main>
</body>
</html>
`
}
