// תא בקובץ CSV שנפתח באקסל. ערך שמתחיל ב-= + - @ (או טאב/שורה חדשה) היה מורץ כנוסחה,
// ושם או עיר מוקלדים ע"י הנרשם. גרש בהתחלה גורם לאקסל להציג אותו כטקסט
export function csvCell(value) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}
