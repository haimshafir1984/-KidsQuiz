// שליחת מיילים בפרוטוקול SMTP. כבוי כל עוד SMTP_HOST ו-MAIL_FROM לא מוגדרים:
// במצב כבוי שחזור סיסמה במייל לא זמין, והמנהל ממשיך לאפס סיסמאות ידנית.
import nodemailer from 'nodemailer'

export function readMailConfig(env) {
  const port = Number(env.SMTP_PORT || 587)
  return {
    host: String(env.SMTP_HOST || '').trim(),
    port,
    // בפורט 465 החיבור מוצפן מההתחלה; בפורט 587 מוצפן אחרי שלום ראשוני (STARTTLS)
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
    user: String(env.SMTP_USER || '').trim(),
    pass: String(env.SMTP_PASS || ''),
    from: String(env.MAIL_FROM || '').trim(),
  }
}

export function createMailer(env = process.env) {
  const settings = readMailConfig(env)
  if (!settings.host || !settings.from) {
    return { enabled: false, async send() { throw new Error('שליחת מיילים לא מוגדרת') } }
  }
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: settings.user ? { user: settings.user, pass: settings.pass } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  })
  return {
    enabled: true,
    async send({ to, subject, text, html }) {
      await transport.sendMail({ from: settings.from, to, subject, text, html })
    },
  }
}
