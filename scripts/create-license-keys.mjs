// יוצר זוג מפתחות לרישיונות האופליין. מריצים פעם אחת:
//   node scripts/create-license-keys.mjs
// המפתח הציבורי נכתב לקוד (electron/licensePublicKey.cjs). המפתח הפרטי נשמר בקובץ מחוץ לפרויקט,
// ומגדירים אותו ב-Dokploy בשרת במשתנה LICENSE_PRIVATE_KEY. לא להעלות אותו ל-Git.
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const privatePath = join(homedir(), 'kidsquiz-license-private-key.txt')
if (existsSync(privatePath)) {
  console.error(`כבר קיים מפתח פרטי: ${privatePath}\nהחלפת מפתח מבטלת את כל הרישיונות שהונפקו. כדי ליצור חדש, מוחקים את הקובץ קודם.`)
  process.exit(1)
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

// שורה אחת ב-base64, כדי שיהיה קל להדביק כמשתנה סביבה
writeFileSync(privatePath, Buffer.from(privateKey).toString('base64'), { mode: 0o600, flag: 'wx' })
writeFileSync(
  fileURLToPath(new URL('../electron/licensePublicKey.cjs', import.meta.url)),
  `// המפתח הציבורי לבדיקת רישיונות אופליין. נכתב ע"י scripts/create-license-keys.mjs\nmodule.exports = ${JSON.stringify(publicKey)}\n`,
)

console.log('נוצרו מפתחות.')
console.log(`המפתח הפרטי: ${privatePath}`)
console.log('את התוכן שלו מגדירים ב-Dokploy, בשירות kidsquiz-api, במשתנה LICENSE_PRIVATE_KEY.')
