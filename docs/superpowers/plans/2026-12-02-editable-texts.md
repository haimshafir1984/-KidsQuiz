# עריכת טקסטים על ידי מנהל — תוכנית מימוש

> לביצוע: משימה אחר משימה, TDD (בדיקה שנכשלת, מימוש, בדיקה עוברת). אין commit בלי בקשה מפורשת של המשתמש.

**מטרה:** מנהל מחובר עורך טקסטים של מסכי התלמידה (שלב 1) ישירות באתר, והשינוי נשמר בשרת ונראה לכולן מיד.

**ארכיטקטורה:** מאגר מזהים וברירות מחדל משותף ללקוח ולשרת; שינויי מנהל ב-`site_settings` (מפתח `texts`); הקשר נפרד `TextsContext` עם רכיב `<T>` והוק `useT`; מצב עריכה בסרגל.

**טכנולוגיות:** React 18, Vitest + jsdom, Fastify + PostgreSQL, `node:test`.

**מסמך התכנון:** `docs/superpowers/specs/2026-12-02-editable-texts-design.md`

## אילוצים כלליים
- כל הטקסטים, ההערות וההודעות בעברית. RTL.
- ייבוא יחסי בקבצים שהשרת משתמש בהם (`src/utils/siteTexts.js`, `src/data/siteTexts.js` ושרשרת הייבוא שלהם) חייב סיומת `.js`.
- בדיקות השרת רק מול `kidsquiz_test` (ההגנה כבר קיימת). להריץ: `cd server && npm test`.
- מחוץ למצב עריכה `<T>` מחזיר טקסט רגיל בלי אלמנט עוטף; כל הבדיקות הקיימות עוברות ללא שינוי.
- אין שינוי בשאלות, בתוצאות, במשתמשים או בגרסת ה-Offline. אין מיגרציה.
- אורך מרבי של טקסט: 300 תווים.

## מוקדי סקירה
- מנהל שומר טקסט זהה לנוסח המקורי: נשמר כהחזרה למקור, לא כשינוי.
- טקסט עם משתנה זר (`{x}` שלא קיים במקור) נדחה; השמטת משתנה מותרת.
- הדבקה עם שורות חדשות או רווחים כפולים: מצטמצמים לרווח אחד.
- שני מנהלים שומרים טקסטים שונים באותו רגע: שניהם נשמרים.
- `localStorage` חסום או פגום: האתר ממשיך לעבוד עם ברירות המחדל.

## מבנה הקבצים
- `src/utils/siteTexts.js` (חדש): אימות, פירוק תבנית ומילוי משתנים.
- `src/data/siteTexts.js` (חדש): `TEXTS` (מזהה ← נוסח מקורי), `SCREEN_LABELS`, `screenOf(id)`.
- `src/utils/topicDisplay.js` (שינוי קטן): ייצוא `GROUP_TITLES` ו-`GENERAL_SECTIONS`.
- `server/src/routes/texts.js` (חדש) + רישום ב-`server/src/app.js`.
- `src/context/TextsContext.jsx` (חדש): ספק, הוק `useTexts`, `useT`.
- `src/components/shared/T.jsx` (חדש): הרכיב `<T>`.
- `src/components/shared/TextEditorDialog.jsx`, `TextEditBar.jsx` (חדשים): חלון עריכה, סרגל ורשימה.
- שינויים: `App.jsx`, `Header.jsx`, `index.css`, ששת המסכים.

---

### משימה 1: כלי אימות ותבניות

**קבצים:** חדש `src/utils/siteTexts.js`, בדיקה `src/utils/siteTexts.test.js`

**Interfaces — Produces:**
- `MAX_TEXT_LENGTH = 300`
- `placeholdersOf(template: string): string[]` (שמות ייחודיים לפי סדר הופעה)
- `splitTemplate(template: string): Array<{ type: 'text', value: string } | { type: 'slot', name: string }>`
- `fillText(template: string, values?: Record<string, string | number>): string` (משתנה חסר נשאר כפי שהוא)
- `validateTextOverride(defaultText: string, input: unknown): { ok: true, text: string } | { ok: false, error: string }`
- `normalizeTextOverrides(input: unknown, defaults: Record<string, string>): Record<string, string>`

- [ ] בדיקות: `placeholdersOf('נענו {done} מתוך {total}, {done}')` = `['done','total']`; `splitTemplate` מחזיר טקסט ומשתנים לפי הסדר; `fillText('{count} שאלות', {count: 3})` = `'3 שאלות'`.
- [ ] בדיקות אימות: רווחים ושורות מצטמצמים ומוסרים בקצוות; ריק נדחה; 301 תווים נדחה, 300 מתקבל; משתנה זר נדחה, השמטת משתנה מתקבלת; קלט שאינו מחרוזת נדחה; תווי בקרה מוסרים.
- [ ] בדיקות `normalizeTextOverrides`: מזהה לא מוכר מושמט; ערך זהה לברירת המחדל מושמט; ערך לא תקין מושמט; קלט שאינו אובייקט מחזיר `{}`.
- [ ] להריץ: `npx vitest run src/utils/siteTexts.test.js` ולוודא כישלון, לממש, ולוודא מעבר.

### משימה 2: מאגר הטקסטים של שלב 1

**קבצים:** חדש `src/data/siteTexts.js` ובדיקה `src/data/siteTexts.test.js`; שינוי `src/utils/topicDisplay.js`

**Interfaces — Consumes:** `GRADES`, `getActivityLabel` מ-`learningTracks.js`. **Produces:** `TEXTS`, `SCREEN_LABELS`, `screenOf(id: string): string`, וב-`topicDisplay.js`: `GROUP_TITLES = { exam, jewish, general, more }` ו-`GENERAL_SECTIONS` (מיוצא).

- [ ] בדיקות: כל מזהה בנוי `קבוצה.חלק.שם` ושם הקבוצה הראשונה ב-`SCREEN_LABELS`; כל נוסח בן 1 עד 300 תווים; שם משתנה בנוסח הוא אותיות לטיניות בלבד; אין HTML (`<` או `>`); נוסחי הקטגוריות והפעילויות זהים לנתונים (`grade.grade-8.label` שווה ל-`GRADES[0].label`; `activity.exam` שווה ל-`getActivityLabel('exam')`).
- [ ] לממש. מזהים (הנוסחים הם הטקסטים שבקוד הנוכחי של המסכים, מילה במילה):
  - `welcome.*`: `badge`, `title`, `subtitle`, `cta.register`, `cta.login`, `demo.title`, `demo.text`, `feature.{1,2,3}.{title,description}`.
  - `auth.*`: `feature.{1..3}.{title,description}`, `badge`, `side.title.{desktop,login,register}`, `side.after.label`, `side.after.{desktop,login,register}`, `title.{desktop,login,register}`, `subtitle.{desktop,login,register}`, `tab.{login,register}`, `desktopNotice`, `field.{identifier,identifierPlaceholder,password,passwordPlaceholder,firstName,lastName,city,email,phone,phoneOptional,passwordNew,passwordHint}`, `password.{show,hide}`, `username.preview` (עם `{username}`), `username.hint`, `terms` (עם `{terms}` ו-`{privacy}`), `terms.link`, `privacy.link`, `submit.{login,register}`, `back`, `expired.{badge,title,text,back}`, `error.{loginMissing,desktopRegister,requiredMissing,usernameAuto,terms,turnstile,passwordShort}`.
  - `header.*`: `brandFirst`, `brandSecond`, `back`, `logoLabel`, `nav.{home,profile,admin}`, `roleAdmin`, `logout`, `menu`, `logoutMobile`.
  - `age.*`: `badge`, `title`, `subtitle`, `resume.{label,progress,button,all}` (`{done}`, `{total}`, `{count}`), `offline.{question,button}`; `grade.<value>.{label,description}` לכל קטגוריה; `activity.{practice,exam}`.
  - `subject.*`: `title`, `subtitle`, `group.{exam,jewish,general,more}` (מ-`GROUP_TITLES`), `section.{language,math}` (מ-`GENERAL_SECTIONS`), `card.exam` (`{count}`), `card.subtopics`, `card.levels`, `card.questions` (כולן `{count}`), `continue`, `back`, `alert.{noExam,noQuestions}`.
  - `track.*`: `badge`, `helper.{holland,exam,subtopicsStart,levelsStart,levelsAndActivities,activitiesOnly,practiceOnly}`, `progress.{subtopics,levels}` (`{done}`, `{total}`), `pick.{subtopic,level,hintStart,hintThenActivity}`, `noLevel`, `done`, `continue`, `count.one`, `count.many` (`{count}`), `restartTile`, `activity.{title,titleHolland}`, `activity.desc.{holland,exam,withExam,practiceOnly}`, `savedNotice`, `savedBadge`, `card.{holland,desc.holland,desc.generalExam,desc.exam,desc.practice}`, `restart` (`{activity}`), `back`, `alert.noQuestions`.
- [ ] להריץ את כל `npx vitest run src/data src/utils`.

### משימה 3: שרת

**קבצים:** חדש `server/src/routes/texts.js`; שינוי `server/src/app.js`; בדיקות ב-`server/test/api.test.js` (קבוצת `describe('טקסטים באתר')`)

**Interfaces — Produces:** `publicTextRoutes(app)`: `GET /api/texts` → `{ texts: Record<string,string> }`; `adminTextRoutes(app)` (עם `requireAdmin`): `PUT /api/admin/texts/:id` גוף `{ text }` → `{ success, text, changed }`, `DELETE /api/admin/texts/:id` → `{ success }`.

- [ ] בדיקות: אורח מקבל `{}` ב-GET; PUT של אורח 401 ושל תלמידה 403; מזהה לא מוכר 400; טקסט ריק, ארוך מ-300 או עם משתנה זר 400; PUT תקין נשמר ונראה ב-GET של אורח; טקסט זהה לנוסח המקורי מוחק את הרשומה; DELETE מחזיר למקור; לכל שינוי רשומה ב-`audit_log` (entity `texts`, `before`/`after`); שתי שמירות במקביל על מזהים שונים (`Promise.all`) נשמרות שתיהן; GET מתעלם ממזהה שנשמר ואינו במאגר (הוכנס ישירות ל-DB).
- [ ] לממש עם SQL אטומי: `INSERT ... ON CONFLICT (key) DO UPDATE SET data = site_settings.data || jsonb_build_object($id::text, $text::text)`; מחיקה: `data - $id`. הקריאה של `before` באותה טרנזקציה. לרשום ב-`app.js` ליד נתיבי האתר.
- [ ] להריץ `cd server && npm test`.

### משימה 4: הקשר, `<T>` ו-`useT`

**קבצים:** חדש `src/context/TextsContext.jsx`, `src/components/shared/T.jsx`; בדיקה `src/components/shared/T.test.jsx`

**Interfaces — Consumes:** `TEXTS`, `fillText`, `splitTemplate`, `normalizeTextOverrides`, `api` (`api.get`, `api.put`, `api.delete`), `API_ENABLED`. **Produces:**
- `TextsProvider({ user, children })` (מקבל את המשתמש כ-prop, כדי לא להיות תלוי ב-`useApp`).
- `useTexts(): { overrides, editMode, canEdit, setEditMode(on: boolean), editing: string | null, openEditor(id), closeEditor(), save(id, text): Promise<{ok}|{error}>, reset(id): Promise<{ok}|{error}>, t(id, values?): string }`; בלי ספק מוחזרים ברירות מחדל, `canEdit: false`.
- `useT(): (id: string, values?: Record<string, string | number>) => string`
- `<T id values />`: מחוץ למצב עריכה פרגמנט עם הטקסט; במצב עריכה `<span data-text-id={id} class="editable-text [is-changed]">`. ערכי `values` יכולים להיות אלמנטים של React.

- [ ] בדיקות: בלי ספק `<T id="age.title"/>` מציג את הנוסח המקורי ו-`container.innerHTML` שווה לטקסט בלבד; עם ספק ושינוי הנוסח המשתנה מוצג; `{count}` מתמלא; ערך מסוג אלמנט מוצג כאלמנט; `useT` מחזיר מחרוזת מלאה; מזהה לא מוכר מציג את המזהה עצמו (ולא קורס).
- [ ] בדיקות מצב עריכה (ספק עם משתמש מנהל ו-`API_ENABLED` מדומה): `<span data-text-id>` מופיע; לחיצה על טקסט בתוך `<button onClick>` פותחת עורך (`editing` שווה למזהה) ואינה מפעילה את הכפתור; לחיצה עם `ctrlKey` מפעילה את הכפתור; לחיצה על כפתור שמכיל טקסט אחד בדיוק מכוונת אליו; משתמש שאינו מנהל לא נכנס למצב עריכה.
- [ ] לממש: טעינה של `GET /texts` בעלייה (אם `API_ENABLED`), עם מטמון ב-`localStorage` במפתח `kq_site_texts` (קריאה וכתיבה ב-try/catch); מאזין `click` על `document` בשלב הלכידה רק במצב עריכה; אלמנטים בתוך `[data-edit-ui]` לא מיורטים.
- [ ] להריץ `npx vitest run src/components/shared/T.test.jsx`.

### משימה 5: ממשק העריכה

**קבצים:** חדש `src/components/shared/TextEditorDialog.jsx`, `TextEditBar.jsx`; בדיקה `TextEditing.test.jsx`; שינוי `src/App.jsx`, `src/components/shared/Header.jsx`, `src/index.css`

**Interfaces — Consumes:** `useTexts`, `useDialogA11y`, `TEXTS`, `SCREEN_LABELS`, `screenOf`, `validateTextOverride`, `MAX_TEXT_LENGTH`. **Produces:** `<TextEditorDialog/>` (נפתח כש-`editing` אינו ריק) ו-`<TextEditBar/>` (סרגל תחתון במצב עריכה, ובו "כל הטקסטים" ו"יציאה ממצב עריכה"); שניהם עם `data-edit-ui`.

- [ ] בדיקות: החלון מציג מזהה, נוסח מקורי ונוסח נוכחי; שמירה קוראת ל-`save` עם הטקסט; טקסט ארוך מ-300 מציג שגיאה ומנטרל שמירה; "החזרה לנוסח המקורי" מוצג רק כשהטקסט שונה; הרשימה מציגה את כל המזהים מקובצים לפי מסך, וחיפוש מסנן לפי נוסח; בחירה ברשימה פותחת את העורך.
- [ ] לממש. ב-`Header.jsx`: כפתור "עריכת טקסטים" למנהל במצב שרת. ב-`App.jsx`: `TextsProvider` בתוך `AppProvider`, הצגת `TextEditorDialog` ו-`TextEditBar`, ו-`/welcome` ו-`/auth` לא מפנים מנהל מחובר. ב-`index.css`: מחלקות `.editable-text` (קו תחתון מקווקו ורקע עדין בריחוף), `.editable-text.is-changed`.
- [ ] להריץ `npx vitest run src/components/shared`.

### משימה 6: המרת מסכי שלב 1

**קבצים:** שינוי `Header.jsx`, `AgeSelectPage.jsx`, `SubjectSelectPage.jsx`, `TrackSelectPage.jsx`, `WelcomePage.jsx`, `AuthPage.jsx`

- [ ] להחליף כל טקסט שמוצג במסך ב-`<T id=.../>` או ב-`t(...)` (תוויות נגישות, placeholder, הודעות שגיאה ו-`window.alert`). בתוך משפטים עם קישור (`auth.terms`) מעבירים את הקישור כערך של משתנה. הנוסח זהה בדיוק למקורי.
- [ ] לא להמיר: שמות נושאים ותתי-נושאים, מספרים וציונים שמגיעים מנתונים, רכיבי ההדגמה (`DemoPresentation`, `DemoTryout`) וטקסט שמסופק על ידי השרת.
- [ ] להריץ `npm test` ולוודא שהכול עובר ללא שינוי בבדיקות קיימות.

### משימה 7: שלמות, אימות בדפדפן ותיעוד

**קבצים:** חדש `src/data/siteTexts.usage.test.js`; שינוי `CLAUDE.md`, `AGENTS.md`, `docs/QA_TEST_PLAN.md`

- [ ] בדיקת שימוש: סורקת `src/**/*.jsx` (בלי בדיקות) אחרי `<T id="..."` ו-`t('...')` ו-`useT`; כל מזהה בשימוש קיים ב-`TEXTS`; כל מזהה ב-`TEXTS` מופיע בקוד (מזהים דינמיים `grade.*` ו-`activity.*` נבדקים לפי התבנית).
- [ ] `npm test`, `npm run lint`, `npm run build`, `cd server && npm test`.
- [ ] אימות בדפדפן עם שרת מקומי ומנהל בדיקה: הפעלת מצב עריכה, עריכת טקסט בכל אחד מששת המסכים, החזרה למקור, ובדיקה שתלמידה (אורח) רואה את השינוי; מחשב וטלפון (375px).
- [ ] לתעד ב-`CLAUDE.md` וב-`AGENTS.md` (זהים): מערכת הטקסטים, כלל "טקסט חדש במסך מקבל מזהה", ואיך מוסיפים מסך. להוסיף תרחישים ל-`docs/QA_TEST_PLAN.md`.
