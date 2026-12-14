# KidsQuiz — תיעוד פרויקט

## סקירה כללית
אפליקציית חידון אינטראקטיבית ללמידה ותרגול (הכנה למבחני כניסה לסמינר, מבחני תי"ל, ואתגר מחשבתי), בנויה עם React (Vite) + Tailwind CSS, וזמינה גם כאפליקציית דסקטופ (Electron) לעבודה אופליין.
כל ה-UI, הערות הקוד והתשובות שלך **חייבים להיות בעברית**.

**שלב הפרויקט:** המערכת באוויר ב-https://kidsquiz.flowsbiz.com, עם משתמשים ונתונים אמיתיים. אותו קוד עובד בשני מצבים:

| | **מצב שרת** (האתר החי; build עם `VITE_USE_API=true`) | **מצב מקומי** (בלי הדגל, וגם גרסת הדסקטופ) |
|---|---|---|
| נתונים | שרת Fastify + PostgreSQL ב-`server/` | localStorage בדפדפן/במכשיר |
| `/admin` | רק `role === 'admin'`, והשרת בודק הרשאה בכל פעולה | פתוח לכל משתמש מחובר (שריד מכוון משלב הדמו) |
| מנוי ותשלום | נאכף בשרת; תשלום בנדרים כבוי עד שמוגדר | בדיקה מקומית בלבד (`db.js`), בלי תשלום מקוון |

**זהירות:** בפרודקשן אין לפגוע בנתונים, בשאלות או במשתמשים, ולא בגרסת ה-Offline. הפריסה ידנית. כשסעיף בקובץ הזה מדבר על localStorage, הוא מתאר את המצב המקומי.

---

## מבנה תיקיות

```
KidsQuiz/
├── index.html                    # נקודת כניסה HTML עם dir="rtl" ו-CSP
├── package.json
├── vite.config.js
├── tailwind.config.js            # טוקנים: radius/shadow/אנימציות
├── postcss.config.js
├── Dockerfile / nginx.conf / .dockerignore  # פריסה ב-Dokploy (build ב-node, הגשה ב-nginx)
├── CLAUDE.md / AGENTS.md         # קובץ זה (זהים)
├── docs/                          # תיעוד נלווה: QA_TEST_PLAN.md (בדיקות ידניות), BILLING.md, פריסה ודוחות
├── server/                       # שרת ה-API (Fastify + PostgreSQL), למצב שרת
│   ├── migrations/               # 001-006, מוסיפות בלבד; רצות בעליית השרת
│   ├── src/                      # app.js, auth.js, billing.js, nedarim.js, contentPatch.js, routes/
│   └── test/api.test.js          # בדיקות מול PostgreSQL מקומי
├── electron/
│   ├── main.cjs                  # תהליך ראשי + בדיקת רישיון אופליין
│   └── preload.cjs               # גישור contextBridge ל-desktopAPI
├── scripts/
│   ├── generate-license.mjs      # יצירת קובץ רישיון לגרסת האופליין
│   └── import-demo-questions.cjs
└── src/
    ├── main.jsx                  # אתחול React + Router (Browser/Hash) + ErrorBoundary
    ├── App.jsx                   # ניתוב ראשי + AuthRoute/ModeRoute/DesktopGate
    ├── index.css                 # ייבוא פונט מקומי + Tailwind + סגנונות גלובליים
    │
    ├── context/
    │   ├── AppContext.jsx        # ניהול מצב גלובלי (Auth, שאלות, מסלולים, חידון, הולנד)
    │   └── appHelpers.js         # עזרים טהורים של AppContext (נרמול שאלות, מיון, זמני מבחן). נבדקים ב-Vitest
    │
    ├── utils/
    │   ├── api.js                # לקוח ה-API (מצב שרת, VITE_USE_API)
    │   ├── placements.js         # שאלה בכמה מקומות: פעולות טהורות (שיוך, העברה, סדר, פריסה לצד התלמיד)
    │   ├── contentOps.js         # פעולות על נושאים ותתי-נושאים במסך העץ (טהורות)
    │   ├── adminData.js          # נתוני משתמשים/תוצאות למסך הניהול (שרת או מקומי)
    │   ├── storage.js            # גישה ל-localStorage (שאלות, מסלולים, התקדמות) + safeParse
    │   ├── db.js                 # שכבת "ServerDB/LocalDB" מדומה: משתמשים, תוצאות, מנוי
    │   ├── fuzzyMatch.js         # Levenshtein distance עם סף מדורג להתאמת תשובות פתוחות
    │   ├── runtime.js            # זיהוי סביבת דסקטופ (window.desktopAPI) וסטטוס רישיון
    │   ├── userProfile.js        # שם תצוגה ובדיקת שלמות פרופיל
    │   └── sounds.js             # צלילי משוב לתשובה נכונה/שגויה (Web Audio, בלי קבצים; כיבוי נשמר ב-kq_sound_enabled)
    │
    ├── data/
    │   ├── seedQuestions.js      # איחוד כל מאגרי השאלות + נרמול מבנה/נושאים
    │   ├── learningTracks.js     # הגדרת הקטגוריות (GRADES) והמסלולים הבסיסיים
    │   ├── subjectCatalog.js     # קטלוג נושאים לכל קטגוריה (צבע, אימוג'י, סוגי שאלות)
    │   ├── tanakhNewQuestions.js     # נושא "תנך חדש" (grade-8): תתי-נושאים כ-levels, נוצר מ-תנך.docx
    │   ├── importedDemoQuestions.js / importedChallengeQuestions.js / seriesCompletionQuestions.js
    │   └── hollandQuestionnaire.js  # שאלון הולנד (RIASEC) לכיתות ח'/י"ב
    │
    ├── components/
    │   └── shared/
    │       ├── Header.jsx           # כותרת עם ניווט, מצב חיבור וכפתור יציאה
    │       ├── ErrorBoundary.jsx    # תפיסת קריסות + איפוס נתונים מקומיים
    │       ├── ConfirmDialog.jsx    # מודאל אישור נגיש (role=dialog, Escape, focus-trap)
    │       ├── ToastViewport.jsx    # הודעות מסך זמניות (success/warning/info/error)
    │       ├── useDialogA11y.js     # הוק שיתופי לנגישות מודאלים
    │       └── DemoPresentation.jsx # מצגת הדגמה בעמוד הפתיחה
    │
    └── pages/
        ├── WelcomePage.jsx       # עמוד נחיתה עם מצגת הדגמה
        ├── AuthPage.jsx          # כניסה / הרשמה
        ├── ModePage.jsx          # בחירת מצב עבודה (מקוון/מקומי)
        ├── ProfilePage.jsx       # השלמת/עדכון פרופיל אישי
        ├── AgeSelectPage.jsx     # בחירת קטגוריה (GRADES)
        ├── SubjectSelectPage.jsx # בחירת נושא בתוך הקטגוריה
        ├── TrackSelectPage.jsx   # בחירת רמה + סוג פעילות (תרגול/מבחן)
        ├── ExamIntroPage.jsx     # מסך פתיחה למבחן מתוזמן
        ├── QuizPage.jsx          # מסך חידון (שאלה בודדת / מבחן כללי מרובה-עמודים)
        ├── SummaryPage.jsx       # סיכום תוצאות, פילוח לפי נושא, טעויות
        ├── HollandQuestionnairePage.jsx / HollandResultPage.jsx  # שאלון אישיותי
        ├── AdminPage.jsx         # פאנל ניהול: נושאים ושאלות / משתמשים / שחזור. מסך העץ ב-pages/admin/content/ (ContentTab, ContentTree, QuestionList, QuestionEditor, PlacePicker, ContentDialogs, treeModel, questionDraft)
        ├── AdminUsers.jsx        # טבלת משתמשים ותוצאות (מוצג בתוך AdminPage)
        ├── OfflineDownloadPage.jsx / DesktopLicensePage.jsx  # הורדת גרסת אופליין ורישיון
```

---

## ניתוב (React Router v6)

| נתיב                     | רכיב                   | הגנה                              |
|--------------------------|------------------------|------------------------------------|
| `/welcome`                | WelcomePage            | ציבורי                             |
| `/auth`                   | AuthPage               | ציבורי                             |
| `/desktop-license`        | DesktopLicensePage     | רק בגרסת דסקטופ ללא רישיון תקין    |
| `/mode`                    | ModePage               | מחובר                              |
| `/profile`                 | ProfilePage            | מחובר                              |
| `/offline-download`       | OfflineDownloadPage    | מחובר + מנוי בתוקף (במצב שרת)      |
| `/renew`                   | RenewPage              | מחובר שהמנוי שלו לא בתוקף (במצב שרת) |
| `/terms` `/privacy` `/accessibility` | LegalPages     | ציבורי                             |
| `/forgot-password` `/reset-password` | ForgotPasswordPage / ResetPasswordPage | ציבורי (שחזור סיסמה במייל, `noindex`) |
| `/age`                     | AgeSelectPage          | מחובר + פרופיל מלא + מצב עבודה נבחר |
| `/subject`                 | SubjectSelectPage      | כנ"ל                               |
| `/track`                   | TrackSelectPage        | כנ"ל                               |
| `/exam-intro`              | ExamIntroPage          | כנ"ל                               |
| `/quiz`                    | QuizPage               | כנ"ל                               |
| `/summary`                 | SummaryPage            | כנ"ל                               |
| `/holland-questionnaire`   | HollandQuestionnairePage | כנ"ל                              |
| `/holland-result`          | HollandResultPage      | כנ"ל                               |
| `/admin`                   | AdminPage              | מצב שרת: מנהל בלבד. מצב מקומי: כל מחובר |

`ModeRoute` דורש: משתמש מחובר → מנוי בתוקף (במצב שרת, אחרת `/renew`) → פרופיל מלא (שם פרטי, שם משפחה; עיר אינה חובה) אם לא אדמין → מצב עבודה (online/offline) נבחר.
**זרימת כניסה/הרשמה:** אחרי כניסה או הרשמה באתר עוברים ל-`/mode` ("באיזו דרך תרצי להשתמש במערכת?": און-ליין ל-`/age`, אוף-ליין ל-`/offline-download`); מי שאין לה גישה עוברת קודם ל-`/renew` ואחרי התשלום מגיעה ל-`/mode`. רענון הדף לא שואל שוב, ובדסקטופ אין שאלה. קישור להורדה נמצא גם בתחתית `/age`. טופס ההרשמה: שם פרטי, שם משפחה, סיסמה (עם כפתור הצגה), מייל, עיר וטלפון (לא חובה); שם המשתמש נוצר אוטומטית ומוצג למשתמש. בטלפון עמודת השיווק מוסתרת והטופס מופיע ראשון.

**נגישות ושימושיות (קהל חרדי עם ידע מחשב מועט):** גודל בסיס 17px, שדות 18px, ניסוחים פשוטים בלי מונחים טכניים. סרגל עליון בטלפון = שורה אחת עם כפתור "תפריט"; קישור "ניהול" מוצג רק למנהל (ההגנה על הנתיב עצמו לפי המצב, ר' למעלה). במסך החידון אין כותרת ענקית (השאלה והתשובות נראות מיד), המשוב דביק בתחתית, ובתשובה שגויה מסומנת גם התשובה הנכונה. מסך הנושאים בהכנה לסמינר מקובץ למבחן מסכם / יהדות / אינטליגנציה כללית (שפה, מתמטיקה) / נושאים נוספים. נושא עם רמות ופעילות אחת (תרגול) מתחיל בלחיצה על הרמה. בראש `/age` מוצג באנר "להמשיך מאיפה שעצרתי". במסך הניהול: עץ תוכן עם חיפוש וסינון פעילות, וטבלת תלמידים עם פרטי קשר, חיפוש וייצוא CSV.

`DesktopGate` מפנה לעדכון רישיון כשהאפליקציה רצה כדסקטופ ללא רישיון תקין.

---

## סכמת שאלה

```js
{
  id: 'string (unique)',
  text: 'string — טקסט השאלה',
  type: 'multiple | open | sentence_completion | list | self_check',
  options: ['string', ...],          // רלוונטי ל-multiple/sentence_completion
  optionImages: ['url', ...],        // אופציונלי, תמונה לכל אפשרות
  image: 'url',                      // אופציונלי, תמונת השאלה עצמה
  correct_answer: ['string', ...],    // מערך תשובות מקובלות
  explanation: 'string',             // אופציונלי, מוצג במסך התשובה (גם בטעות)
  groupTitle: 'string',              // אופציונלי, כותרת משנה לקבוצת שאלות
  grade: 'grade-8 | grade-12 | thinking-challenge',
  subject: 'string',                 // שם הנושא (ר' subjectCatalog.js)
  level: 'string | null',            // רמת קושי בתוך הנושא, אם קיימת
  activityType: 'practice | exam',
  position: 'number',                // סדר הצגה בתוך קבוצת (grade, subject, level, activityType)
  placements: [{ grade, subject, level, activityType, position }], // רק לשאלה שמופיעה בכמה מקומות
}
```

**שאלה בכמה מקומות:** `placements` הוא הרשימה המלאה והמקום הראשון משוכפל לשדות הרגילים. שאלה במקום אחד נשמרת בלי `placements` (כמו תמיד, בלי המרת נתונים). שאלה מופיעה בכל מקום פעם אחת. קוד שמציג שאלות לתלמיד חייב להשתמש ב-`placedQuestions`; קוד שסופר או מגריל על פני כמה נושאים משתמש גם ב-`uniqueById`. השרת מאמת ומשכפל את המקום הראשון (`applyPlacements` ב-`server/src/routes/admin.js`). `import-questions --overwrite` מוחק שיוכים נוספים. טבלת ההשוואה למסך הניהול הישן: `docs/ADMIN_TREE_PARITY.md`.

---

## LocalStorage — מפתחות

| מפתח               | תוכן                                          | קובץ אחראי |
|---------------------|-----------------------------------------------|------------|
| `kq_current_user`   | המשתמש המחובר (ללא שדה סיסמה)                 | storage.js |
| `kq_questions`      | מערך כל השאלות                                | storage.js |
| `kq_tracks`         | נושאים מותאמים אישית שנוספו דרך הניהול         | storage.js |
| `kq_quiz_progress`  | מפת התקדמות שמורה לפי משתמש/מסלול              | storage.js |
| `kq_server_db`      | משתמשים + תוצאות במצב "מקוון" (שרת מדומה)      | db.js      |
| `kq_local_db`       | תוצאות במצב "מקומי/אופליין"                   | db.js      |
| `kq_site_settings`  | קטגוריות מוסתרות ושאלות ההתנסות (מצב מקומי)    | storage.js |
| `kq_content_version`| גרסת תיקוני התוכן שהוחלה על הנתונים המקומיים  | storage.js |
| `kq_mode`           | מצב עבודה שנבחר (online/offline)              | db.js      |

> בטעינה ראשונה: אם `kq_questions` ריק, נטענות שאלות מ-`seedQuestions.js` (שמאחד את כל קובצי `data/imported*` ו-`seriesCompletionQuestions`).
> כל קריאה/כתיבה עוברת דרך `safeParse`/`safeSetItem` כדי לשרוד JSON פגום וחריגת נפח אחסון (QuotaExceededError) בלי לקרוס.

---

## לוגיקת התאמה חכמה לתשובות פתוחות (fuzzyMatch.js)

- בלי AI ובלי שרת, עובד גם באופליין. הבדיקות: `npm run test:fuzzy` (`scripts/test-fuzzy.mjs`) - להריץ אחרי כל שינוי.
- נרמול: ניקוד, אותיות סופיות, גרשיים ופיסוק, מקפים. כתיב מלא/חסר (ו/י), סיומת ה/א, ה' הידיעה בתחילת מילה.
- מילים: מילים חובה הן אלה שלפני "בן/בת" ושאינן תארים (אשת, הנביא, המלך, רבנו...). תארים, מילות מילוי ושם האב ("בן נון") אופציונליים אצל התלמיד; שם נוסף נפסל ("נדב ואביהוא" כשהתשובה "נדב").
- שם אב: כששני הצדדים כוללים "בן X", שם האב חייב להתאים ("רבי שלמה בן מאיר" אינו "רבי שלמה בן אדרת"); בלי שם אב אצל התלמיד - מתקבל.
- טעויות הקלדה: עד 4 אותיות - מדויק בלבד; 5-6 - טעות אחת; מעל - כ-20%.
- מספרים ויחידות: מילות מספר הופכות לספרות (שש מאות = 600), יחידות מנורמלות (מ' / מטר, ק"מ). מספר חייב להיות זהה, יחידה שונה נפסלת (מ"ר != מטר), השמטת יחידה מותרת.
- ניסוחים שונים לגמרי עדיין צריך להוסיף ידנית כתשובות נוספות בניהול.

---

## AppContext — API עיקרי

```js
const {
  // Auth (המשתמש הנשמר במצב הלקוח אינו כולל שדה סיסמה)
  user, userDisplayName, profileComplete,
  login(identifier, password), register(profileData), updateUserProfile(profileData), logout(),
  mode, setMode(mode),
  // שאלות ונושאים. שינויי ניהול נבנים ב-utils/placements ו-utils/contentOps ונשמרים ב-applyContent
  questions /* רשומה אחת לשאלה (לניהול) */, placedQuestions /* עותק תצוגה לכל מקום (לתלמיד) */,
  trackCatalog, customTracks, applyContent({ questions, tracks }), whenSaved(),
  storageError, clearStorageError,   // התראה כשנכשלה שמירה (למשל נפח אחסון מלא)
  // חידון
  selectedGrade, selectedSubject, selectedLevel, selectedActivity,
  quizQuestions, quizResults, userResults, savedQuizProgress, activeQuizProgress, quizSession,
  chooseGrade(grade), chooseSubject(subject), prepareQuiz({...}), beginExamSession(), finishQuiz(results, meta),
  getSavedQuizProgress(selection), saveQuizProgress(selection, data), clearQuizProgress(selection),
  // שאלון הולנד
  hollandAnswers, hollandResults, beginHollandQuestionnaire(grade), updateHollandAnswer(id, value), finishHollandQuestionnaire(summary),
} = useApp()
```

---

## בדיקות, lint ו-CI

- תלויות עם `overrides` בגלל אזהרות אבטחה: `tar` בשורש ו-`unzipper` ו-`uuid` בשרת.
- `npm test`: התאמת תשובות (`test:fuzzy`), שאלות (`test:questions`) ובדיקות רכיבים (`test:ui`, Vitest + jsdom, קבצי `*.test.js(x)` ליד הקוד).
- `npm run lint`: ESLint (שגיאות חוסמות, אזהרות `exhaustive-deps` מכוונות ומתועדות).
- שרת: `cd server && npm test` (נדרש PostgreSQL מקומי, ר' `server/README.md`). הבדיקות מוחקות את הנתונים, ולכן רצות רק מול `kidsquiz_test` מקומי (`server/test/testDatabase.js`; לשינוי פורט או משתמש `KIDSQUIZ_TEST_DATABASE_URL`). **לא להסיר את ההגנה ולא לקרוא את `TEST_DATABASE_URL` הכללי.**
- תלויות: נדרש Node 22.12 ומעלה (Electron 44). `server/package.json` כופה `uuid` 11 (`overrides`) בגלל אזהרת אבטחה בתלות של `exceljs`. ה-Router ב-`main.jsx` מוגדר `useTransitions={false}` כדי לשמור על התנהגות הניווט של גרסה 6.
- דחיפה ל-`main` שמשנה את קוד האתר או את התלויות בונה קובץ התקנה חדש ל-Offline ומחליפה את `offline-latest`.
- CI ב-GitHub Actions רץ על כל דחיפה ל-`main` ו-Pull Request. הוא בודק בלבד ואינו מפרוס; הפריסה ל-Dokploy ידנית.
- Tailwind מסיר מחלקות שמורכבות בזמן ריצה (`study-opt--${state}`). לכן מחלקות `study-*` נכתבות בשמן המלא (מפה בקוד), ו-`src/styles.test.js` שומר על זה.

---

## הרצת הפרויקט

```bash
# 1. התקנת תלויות
npm install

# 2. הרצה בסביבת פיתוח (דפדפן)
npm run dev

# 3. בניה לייצור
npm run build

# 4. תצוגה מקדימה של גרסת ייצור
npm run preview

# 5. הרצה כאפליקציית דסקטופ (Electron)
npm run desktop

# 6. יצירת קובץ רישיון לגרסת אופליין
npm run license:generate -- --customerName="שם הלקוח"
```

ההרצה הזו היא במצב מקומי. למצב שרת: להריץ את `server/` מול PostgreSQL מקומי (ר' `server/README.md`, "הרצה מקומית"), ולהריץ את האתר עם `VITE_USE_API=true` (למשל ב-`.env.local`, שלא נכנס ל-Git). Vite מעביר את `/api` לפורט 3000.

---

## פריסה (Dokploy על Contabo)

שני שירותים ובסיס נתונים: `kidsquiz-web` (קבצים סטטיים ב-nginx, `Dockerfile` בשורש), `kidsquiz-api` (`server/Dockerfile`, כש-Context הוא שורש המאגר; מעתיק גם את `src/data` ו-`src/utils`) ו-`kidsquiz-db` (PostgreSQL). הנתיב `/api` מופנה לשרת. **סדר הפריסה: גיבוי, API, בדיקת `/api/health`, ואז WEB.** משתני `VITE_*` (`VITE_USE_API`, `VITE_TURNSTILE_SITE_KEY`, `VITE_OFFLINE_DOWNLOAD_URL`) נאפים בזמן build ולכן מוגדרים כ-Build Arg של האתר. פרטים: `docs/DOKPLOY_API_SETUP.md` (ו-`docs/DEPLOY_DOKPLOY.md` לאתר). הפריסה הישנה (Render) הוחלפה.

---

## גרסת דסקטופ (Electron) ורישיון אופליין

- `window.desktopAPI` (נחשף דרך `preload.cjs`) קיים רק בגרסת הדסקטופ; `runtime.js` בודק את קיומו.
- הרישיון (`license.json`) נחתם ב-HMAC ונבדק ב-`electron/main.cjs`; תוקף ברירת מחדל 180 יום מהפעלה ראשונה.
- **קובץ התקנה אחד עם רישיון:** `GET /api/offline-installer` (`server/src/routes/license.js`, למנוי בתוקף, עד סוף המנוי) מושך את ההתקנה מ-`offline-latest` (או `OFFLINE_INSTALLER_URL`) ומוסיף בסופה 1000 בתים עם הרישיון. `electron/installer.nsh` מעתיק אותם ל-`installer-license.txt`, והתוכנה קוראת אותם (`electron/license.cjs`; גם קובץ רישיון בתיקיית ההורדות עדיין עובד). אורך הנספח, סדר השדות ו-`KQ_LICENSE_SECRET` חייבים להתאים בין השרת לתוכנה. אם תתווסף חתימת קוד, הנספח ישבור אותה. `license:generate` נשאר לרישיון ידני.
- **החזרת שעון:** ברישיון מהאתר התוכנה שומרת ב-`clock.json` (תיקיית הנתונים) את המועד המאוחר ביותר שראתה, וננעלת כשהשעון חוזר ממנו אחורה ביותר מ-10 דקות. רישיון שנחתם מאוחר יותר (הורדה מחדש) מאפס. מחיקת תיקיית הנתונים עוקפת את זה, וגם אין נעילה למחשב מסוים.
- אבטחה: CSP מוגדר ב-`index.html`, וחלון ה-Electron חוסם פתיחת חלונות חדשים וניווט לכתובות חיצוניות (`setWindowOpenHandler` + `will-navigate`).

---

## נגישות

- תפריט נגישות צף בכל מסך (`components/shared/AccessibilityMenu.jsx`, `utils/accessibility.js`): גודל טקסט, ניגודיות, גווני אפור, הדגשת קישורים, גופן קריא ועצירת אנימציות. נשמר ב-`kq_accessibility`; הסגנונות בסוף `index.css` (מחוץ ל-`@layer`). קישור דילוג לתוכן: `SkipLink.jsx`. טקסטים `access.*`.
- כל שדה חדש חייב תווית מקושרת (`htmlFor`/`id`) או `aria-label`.
- התנאים ב-`legalDefaults.js` נכתבו לפי הערות בעלת האתר (10.12.2026) ומסומנים כנוסח סופי. מדיניות הפרטיות מתחייבת למחוק או להתמים נתוני למידה 90 יום מתום המנוי; `server/src/retention.js` מוחק תוצאות והתקדמות אוטומטית (בעליית השרת ואחת ל-6 שעות), ורושם ביומן. שינוי התקופה מחייב גם עדכון המדיניות. הצהרת הנגישות שם היא ברירת מחדל בלבד; נוסח שנשמר בניהול גובר. עמודי הנחיתה הסטטיים בלי התפריט.

---

## אבטחה: מה חשוב לשמור

- **מאגר השאלות לא נכלל באתר המקוון:** `scripts/vite-strip-questions.js` מרוקן את קובצי השאלות ואת תיקוני ההגהה בבנייה עם `VITE_USE_API=true` (נשארים שמות הנושאים). קובץ שאלות חדש חייב להתאים לתבנית שם בתוסף (`*NewQuestions.js`), ולא לייבא תוכן שאלות מקובץ אחר בצד הלקוח.
- **רישיון אופליין:** חתימת Ed25519. מפתח ציבורי ב-`electron/licensePublicKey.cjs`, פרטי בשרת ב-`LICENSE_PRIVATE_KEY` (נוצרים ב-`node scripts/create-license-keys.mjs`). כל עוד הקובץ ריק נשאר הסוד המשותף הישן.
- **מאגר GitHub פרטי:** להגדיר בשרת `GITHUB_RELEASE_TOKEN` (הרשאת קריאה לתוכן המאגר), אחרת הורדת ההתקנה נכשלת.
- איפוס סיסמה וחסימה של מנהל חסומים ב-`PATCH /api/admin/users/:id`; סיסמת מנהל 10 תווים לפחות. ייצוא CSV עובר דרך `utils/csv.js`.

---

## סוגי שאלות חדשים: list ו-self_check

- `list` ("כתבי כמה"): `correct_answer` הוא מאגר פריטים מקובלים (חלופות עם `|`, למשל `גלבוע|הר הגלבוע`), `minItems` הוא כמה פריטים נדרשים. התלמיד כותב שורה לכל פריט או בפסיקים.
- `self_check` (הסבר): `correct_answer[0]` הוא ההסבר המלא; התלמיד מציג אותו ומדווח "ידעתי" / "לא ידעתי".
- `list` תומך גם ב-`ordered: true` (הסדר חשוב; הפריטים במאגר בסדר הנכון).
- `self_check` פעיל. אפשר להסתיר אותו שוב ב-`SELF_CHECK_ENABLED = false` (`questionAnswers.js`): השאלות נשארות בקוד אבל לא נטענות, ומוסרות גם מנתונים שכבר נשמרו בדפדפן.
- שניהם לתרגול בלבד (מוחרגים מהמבחן הכללי). הלוגיקה ב-`src/utils/questionAnswers.js`, בדיקות: `npm run test:questions`.
- הנושאים "תנך חדש", "אינטליגנציה כללית חדש", "מעגל השנה חדש", "תפילה וברכות חדש", "שבת חדש", "דינים חדש", "אינטליגנציה יהודית חדש" ו"פרקי אבות חדש" (grade-8) נוצרו ממסמכי Word: `tanakhNewQuestions.js`, `generalIntelligenceNewQuestions.js`, `yearCycleNewQuestions.js`, `prayerNewQuestions.js`, `shabbatNewQuestions.js`, `lawsNewQuestions.js`, `jewishIntelligenceNewQuestions.js`, `pirkeiAvotNewQuestions.js` (ב-`src/data/`). במסך התלמידה הם מאוחדים עם הנושאים הישנים (ר' "איחוד בתצוגה"). שלושת האחרונים בנויים עם הבנאים המשותפים ב-`questionBuilders.js` (`mc`, `open`, `list`, `explain`). כל תת-נושא הוא `level` בסדר ההגדרה.

---

## חוברת מתמטיקה ואנגלית

- חשבון (שאלות מילוליות), סדרות מספרים ואנגלית מחוברת הלקוחה: `src/data/mathEnglishQuestions.js` (grade-8). שורה בלי עברית בנוסח השאלה מוצגת משמאל לימין (`isolateLtr` ב-`questionText.js`), ולכן סדרות נכתבות בסדר הקריאה המתמטי ו-`?` בסוף.

---

## הכנה לריאיון האישי

- שאלון בלי תשובות מחוברת הלקוחה (`/interview`, `InterviewPage.jsx`, `src/data/interviewQuestions.js`), מוצג ב-grade-8 אחרי קבוצת האינטליגנציה הכללית. אינו חלק ממאגר השאלות. נערך בניהול בלשונית "שאלון הריאיון" (`pages/admin/InterviewTab.jsx`), כולל הסתרה והחזרה למקור; נשמר ב-`site_settings` במפתח `interview` (`server/src/routes/interview.js`, בלי מיגרציה; במצב מקומי `kq_interview`). הקוד הוא רק ברירת המחדל. **מה שנכתב לא נשמר ולא נשלח** (השאלות כוללות מספרי זהות וכתובת); לא להוסיף שמירה.

---

## נושאים עם תתי-נושאים (levelsKind)

**איחוד בתצוגה (`src/utils/topicDisplay.js`):** בהכנה לסמינר כל נושא "... חדש" מוצג לתלמידה בשם הנושא הישן, והשאלות הישנות בתת-נושא "שאלות כלליות" (או "שאלות כלליות נוספות" כשהשם תפוס). מסך הנושאים מחולק ליהדות ולאינטליגנציה כללית (שפה, מתמטיקה). **הנתונים לא שונו:** שאלות, תוצאות והתקדמות לפי השם המקורי, והניהול מציג את המבנה המקורי. מסך תלמידה חדש שמציג שם נושא חייב להשתמש ב-`displaySubject`/`displayTitle`. הקובץ משמש גם את השרת, ולכן ייבוא יחסי בשרשרת שלו חייב סיומת `.js`.

נושא שמוגדר ב-`subjectCatalog.js` עם `levelsKind: 'subtopic'` מציג את ה-`levels` שלו כ"תתי-נושאים" (בסדר ההגדרה, לא אלפביתי) במקום "רמות קושי". כך בנוי "תנך חדש" (15 תתי-נושאים). שאלות נטענות לפי `id` יציב (`tanakh-new-<קטגוריה>-<מספר>`) ולכן מתמזגות גם ל-localStorage קיים.

---

## הוספת שאלות חדשות

**דרך ממשק הניהול (מומלץ):**
1. לחץ על "ניהול" בכותרת
2. בלשונית "נושאים ושאלות" בוחרים תת-נושא בעץ ולוחצים "שאלה כאן", או "שאלה חדשה" בראש המסך
3. מלא את הפרטים ושמור

**דרך הקוד:**
הוסף שאלות לאחד מקובצי `src/data/imported*.js` או `seriesCompletionQuestions.js` - ייטענו בפעם הבאה שה-LocalStorage ריק, ויתמזגו עם שאלות קיימות לפי `id`.

---

## סגנון ועיצוב

- כיוון: RTL (right-to-left) בכל האפליקציה
- ספריית עיצוב: Tailwind CSS v3, אייקונים מ-`lucide-react`
- פונט: Assistant, טעון מקומית דרך `@fontsource/assistant` (ללא תלות באינטרנט - נדרש לגרסת האופליין)
- טיפוגרפיה: `font-bold` לכל הכותרות; `font-extrabold` שמור רק ל-hero של מסך החידון ולנוסח השאלה עצמו
- מסך השאלות בסגנון "דף לימוד בהיר": כרטיס עם פס צבע עליון, גופן Frank Ruhl Libre (`font-study`, נטען מקומית) לנוסח השאלה והתשובות, אותיות א-ב-ג-ד במעגלים, נקודות התקדמות, ופס פעולה דביק בתחתית. מחלקות `study-*` ב-`index.css`.
- מסך הסיכום ("סיימתי"): ציון גדול, משפט עידוד, השוואה לפעם הקודמת, התקדמות בנושא (כמה תתי-נושאים הושלמו), "תרגול על הטעויות" (`startMistakesPractice` ב-AppContext: בלי טיימר, בלי שמירת התקדמות ובלי תוצאה חדשה) ו"לתת-הנושא הבא".
- שאלה אמריקאית והשלמת משפט (בתרגול): לחיצה רק מסמנת, והבדיקה אחרי "בדיקת התשובה". משפטי המשוב ומסך הציון (כוכבים, טבעת) ב-`src/utils/feedback.js`.
- הבנת הנקרא: `splitPassage` (`src/utils/questionText.js`) מפריד את הקטע מהשאלה בתצוגה בלבד; להציג דרך `QuestionText`.
- טוקנים ב-`tailwind.config.js`: `rounded-card`/`rounded-card-lg` לפינות, `shadow-card`/`shadow-float`/`shadow-modal` לצללים, ואנימציות `pop`/`shake`/`fade-slide-in`/`confetti-fall` (מכבדות `prefers-reduced-motion`)
- כיתות עזר ב-`index.css`: `.btn-primary` (פעולה ראשית), `.btn-secondary` (משנית עם גבול), `.btn-muted` (שקופה, טקסט בלבד), `.btn-danger`, `.edu-card`, `.edu-card-quiz`, `.input-field`
- מודאלים (Drawer, ConfirmDialog, פאנל משתמש) נגישים דרך ה-hook המשותף `useDialogA11y`: `role="dialog"`, סגירה ב-Escape, focus-trap ושחזור פוקוס

---

## מצב שרת (VITE_USE_API) ושרת ה-API

- `server/` הוא שרת Fastify + PostgreSQL (ר' `server/README.md`). האתר עובד מולו רק כשנבנה עם `VITE_USE_API=true`; בלי הדגל (או בגרסת דסקטופ) הכול נשאר localStorage.
- `src/utils/api.js` הוא לקוח ה-API (`API_ENABLED`, `api.get/post/put/patch/delete`, לא זורק שגיאות). `AppContext` במצב שרת: משחזר התחברות מ-`/auth/me`, טוען שאלות והתקדמות אחרי כניסה, שומר תוצאות ב-`/results`, ושינויי שאלות במסך הניהול נשלחים לשרת כהפרש בין הרשימה הקודמת לחדשה (`syncQuestionsToServer`). `login/register/updateUserProfile` אסינכרוניות.
- `/admin` נפתח רק למשתמש עם `role === 'admin'` במצב שרת (`AdminRoute` ב-`App.jsx`); השרת בודק הרשאה בכל פעולה. מנהלים נוצרים רק בסקריפט `seed:admins`. שחזור סיסמה במייל (SMTP, ר' הסעיף למטה) כבוי כל עוד לא הוגדרו `SMTP_HOST` ו-`MAIL_FROM`; בלעדיו מנהל מאפס סיסמה במסך המשתמשים.
- נושאים שנוצרו בניהול נשמרים בשרת (טבלת `tracks`, מיגרציה 004, `server/src/routes/tracks.js`; סנכרון הפרש ב-`utils/tracksSync.js`). תלמיד לא מקבל נושא ריק ולא רואה תתי-נושאים ריקים. נושאים ישנים ששמורים רק בדפדפן מוצעים למנהל להעלאה (`LocalTracksNotice.jsx`). `whenSaved()` ב-AppContext: הודעת הצלחה בניהול רק אחרי אישור השרת. שאלה חדשה בלי מיקום נוספת בסוף, וברירת המחדל היא תרגול. נושא מובנה שנמחק או ששמו שונה נשמר כ-`hidden` (נשלח גם לתלמידים).
- **שחזור סיסמה במייל** (`server/src/mailer.js`, `passwordReset.js`, מיגרציה 007, `POST /auth/forgot-password`, `/auth/reset-password/check`, `/auth/reset-password`): התשובה זהה למייל קיים ולא קיים, המייל נשלח ברקע, האסימון חד-פעמי לשעה ונשמר כ-hash, ומגיע בקישור אחרי `#` (לא נכנס ליומני nginx). איפוס מנתק את כל המכשירים ושולח הודעה על השינוי. 3 בקשות לכל זוג כתובת+מייל ו-5 לכל מייל ב-15 דקות. משתני סביבה ב-`kidsquiz-api`: `SMTP_HOST`, `SMTP_PORT` (587, ובפורט 465 מוצפן מההתחלה), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. מסכים: `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`, טקסטים `reset.*`.
- נתוני משתמשים ותוצאות למסך הניהול דרך `useAdminStats` (`src/utils/adminData.js`).
- אבטחה ופרטיות (שרת): שם משתמש נוצר בשרת בלבד; הגבלת קצב לפי `CF-Connecting-IP` + נעילה זמנית אחרי כניסות כושלות (`server/src/limiter.js`); מנוי שפג חוסם את התוכן גם בהתחברות קיימת, בלי לנתק אותה (ר' תשלומים ומנויים); Turnstile אופציונלי (`TURNSTILE_SECRET` / `VITE_TURNSTILE_SITE_KEY`); זכות עיון ומחיקה (`PrivacyControls.jsx`, `userData.js`); הסכמה לתנאים נשמרת (מיגרציה 002).
- ניהול במצב שרת: ניהול מנויים, חסימה, מחיקה וייצוא תלמיד ב-`AdminUsers.jsx` (הייצוא הוא קובץ Excel מהשרת: `GET /admin/users/:id/export?format=xlsx`, `server/src/exportXlsx.js`; חשבון חסום מקבל הודעה ייעודית רק אחרי סיסמה נכונה; שינוי סיסמה עצמי ב-`ChangePassword.jsx`; `useDialogA11y` שומר `onClose` ב-ref כדי שהקלדה בשדה בתוך מודאל לא תחזיר את המיקוד); שחזור שאלות ויומן ב-`AdminActivity.jsx`. דפי `/terms` `/privacy` `/accessibility` ב-`LegalPages.jsx` (טיוטה עד אישור הלקוחה, `LEGAL_DRAFT`).
- תשלום מקוון בנדרים פלוס (`server/src/nedarim.js`, `NedarimCheckout.jsx`, מיגרציה 006): העסקה והסכום נוצרים בשרת, המנוי נפתח רק לפי ה-CallBack, ומה שלא אושר אוטומטית מוצג בניהול (`PaymentReviews.jsx`). כבוי בלי `NEDARIM_MOSAD` ו-`NEDARIM_API_VALID`.
- לשונית "כספים" בניהול (מצב שרת): סיכומי הכנסות, טבלת תשלומים עם סינון וייצוא Excel, ומנויים שעומדים לפוג (`FinanceTab.jsx`, `server/src/finance.js`, `GET /api/admin/finance`). לקריאה בלבד.
- תשלומים ומנויים (ר' `docs/BILLING.md`): מנוי שפג לא מנתק; `requireUser` דורש מנוי בתוקף ו-`requireAccount` מיועד לפעולות חשבון בלבד; באתר המשתמש מועבר ל-`/renew` (`RenewPage.jsx`). תשלומים מאושרים רק דרך `server/src/billing.js` (`confirmPayment`); מסלולים ורישום ידני בניהול (`PlansManager.jsx`, `PaymentsPanel.jsx`). תשלום מקוון כבוי כל עוד לא הוגדר בשרת.
- כותרות אבטחה של האתר ב-`security-headers.inc` (נכללות בכל `location` ב-`nginx.conf`, כי `add_header` ב-location מבטל כותרות שהוגדרו ב-server).
- ימי ניסיון ואורך מנוי נקבעים בניהול ("ימי ניסיון ואורך מנוי" במסך המשתמשים), נשמרים ב-`site_settings` במפתח `subscription` (`server/src/subscriptionSettings.js`, לא ציבורי). `TRIAL_DAYS` הוא רק ברירת המחדל עד לשמירה הראשונה. תאריך סיום הניסיון נשמר בהרשמה (`subscription_until`), כך ששינוי ההגדרה לא משפיע על נרשמים קיימים (לישנים בלי תאריך עדיין מחושב לפי `TRIAL_DAYS`, ולכן לא לשנות אותו). לתלמיד מסוים: הוספת ימים או תאריך סיום בפאנל התלמיד.
- פריסה והגדרות Dokploy: `docs/DOKPLOY_API_SETUP.md`, תשתית כללית: `docs/PRODUCTION_INFRA.md`.

---

## מייל משותף לכמה חשבונות

- כמה חשבונות יכולים להשתמש באותו מייל (תאומות, אחיות; מיגרציה 010, עד 20). שם המשתמש נשאר ייחודי. הרשמה נוספת דורשת אישור (`anotherAccount`, אחרת 409 עם `emailExists`).
- כניסה במייל: הסיסמה קובעת את החשבון; אם מתאימה לכמה, מתבקשים להיכנס בשם המשתמש. שחזור סיסמה שולח קישור לכל חשבון. הוספת מנהל לפי מייל משותף נדחית.
- **קוד חדש לא מניח שמייל ייחודי.** במצב המקומי (`db.js`) המייל נשאר ייחודי.

---

## קודי קופון (כניסה עם קוד)

- המנהלת יוצרת קודים בניהול, לשונית "משתמשים" ← "קודי קופון" (`pages/admin/CouponsManager.jsx`): כניסה חינם למספר ימים, או מחיר מוזל למסלול; מספר שימושים, תאריך אחרון והשבתה. **לא לכתוב קודים בקוד** (המאגר ציבורי).
- התלמידה מקישה את הקוד ב-`/renew` (`components/shared/CouponField.jsx`, `POST /api/billing/coupon`). מיגרציה 009 (`coupons`, `coupon_redemptions`, `payments.coupon_id`), `server/src/coupons.js`, `server/src/routes/coupons.js`.
- פעם אחת לכל תלמידה בכל קוד; 5 קודים שגויים חוסמים לרבע שעה. שימוש נספר רק ב-`confirmWithClient` (אחרי תשלום מאושר), ולכן כמה הזמנות פתוחות במקביל יכולות לעבור מעט את המכסה בקוד מחיר.
- מחיר מוזל חל רק בתשלום באשראי באתר (`couponCode` ב-`POST /billing/orders`); בלי תשלום מקוון התלמידה פונה למנהל.

---

## הגדרות האתר, התנסות ותיקוני תוכן

- לשונית "הגדרות האתר" בניהול (`pages/admin/SiteSettingsTab.jsx`): הצגה והסתרה של קטגוריות, ובחירת שאלות ההתנסות בעמוד הפתיחה (`DemoTryout.jsx`, מקובצות לפי נושא ותת-נושא). ברירות המחדל ב-`src/data/siteDefaults.js` (רק `grade-8` גלויה). הסתרה לא מוחקת תוכן. מסכי תלמיד משתמשים ב-`visibleGrades` מ-AppContext ולא ב-`GRADES`.
- שמירה: במצב שרת בטבלת `site_settings` (מיגרציה 005, `server/src/routes/site.js`); `GET /api/site` ציבורי ומחזיר רק את שאלות ההתנסות. אחרת ב-localStorage (`kq_site_settings`).
- תשובות דומות לשאלות פתוחות נוספות כסבב תוכן (למשל `contentFixesRound5.js`), או בניהול ("הוספת תשובה נוספת").
- תיקוני הגהה: `src/data/contentFixes.js` (לכל תיקון נוסח מקורי `from`), מוחלים על המאגר שבקוד, פעם אחת על נתוני דפדפן (`kq_content_version`) ופעם אחת בשרת בעלייה (`server/src/contentPatch.js`). שאלה שנערכה בניהול לא נדרסת; הסרות בשרת הן מחיקה רכה ונרשמות ביומן. הסבבים רשומים לפי הסדר ב-`src/data/contentRounds.js`. לסבב נוסף: קובץ חדש (עם `from` של הנוסח שאחרי הסבבים הקודמים) ושורה בסוף הרשימה; לא משנים סבב קודם.
- **מבחן מסכם (`מבחן כללי`)** מופיע בניהול אחרי כל הנושאים, ובמסך התלמידה בתחתית. שאלות ששויכו אליו נכנסות ראשונות והשאר מוגרל מנושאי התרגול (`drawExamQuestions`). מקום במבחן הוא תמיד `exam` (`normalizePlacement`); "כתבי כמה" והסבר לא נכנסות.
- שאלון הולנד מוסתר (`HOLLAND_ENABLED` ב-`learningTracks.js`). מבחן כללי: 20 שאלות, 5 נקודות לשאלה, ו"מבחן נוסף" מגריל שאלות אחרות (`drawExamQuestions`). המספרים בעמוד הפתיחה מחושבים (`countContent`; באתר המקוון מגיעים ב-`GET /api/site`).

---

## טקסטים שהמנהל יכול לערוך

- מנהל במצב שרת רואה בסרגל העליון כפתור "עריכת טקסטים". במצב עריכה לחיצה על טקסט במסך פותחת חלון עריכה (Ctrl/Alt + לחיצה פועלת כרגיל), ו"כל הטקסטים" בסרגל התחתון מאפשר לערוך גם טקסט שלא נראה (הודעות, תוויות נגישות, placeholder). בגרסת האופליין הטקסטים הם ברירות המחדל שבקוד.
- **מאגר:** `src/data/siteTexts.js` (מזהה `מסך.חלק.שם` ← נוסח מקורי; `{name}` הוא משתנה שהמסך ממלא). שלב 1 כולל את עמוד הפתיחה, כניסה והרשמה, הסרגל העליון, בחירת קטגוריה, נושא ותת-נושא. כלי האימות והתבניות ב-`src/utils/siteTexts.js` (משותפים לשרת, ולכן ייבוא יחסי בשרשרת שלהם חייב סיומת `.js`).
- **שמירה:** רק מה ששונה, בטבלת `site_settings` במפתח `texts` (בלי מיגרציה), ושינוי נרשם ביומן (`texts`). `GET /api/texts` ציבורי; `PUT`/`DELETE /api/admin/texts/:id` למנהל. עד 300 תווים, בלי HTML, ומשתנה שאינו בנוסח המקורי נדחה.
- **במסך:** `<T id="..." values={{...}} />` (לתלמיד זה טקסט רגיל בלי עטיפה) או `const t = useT()` למחרוזת (alert, placeholder, aria-label). `TextsProvider` נמצא ב-`App.jsx` בתוך `AppProvider` וגם עובד בלעדיו, בהקשר נפרד כדי לא לשבור בדיקות שמדמות `useApp`.
- **כלל:** טקסט חדש במסך שהומר מקבל מזהה במאגר ומוצג דרך `T`/`t`; הנוסח במאגר זהה למה שהיה במסך. `src/data/siteTexts.usage.test.js` שומר שכל מזהה בשימוש קיים במאגר ושכל מזהה במאגר בשימוש. לא ממירים שמות נושאים, תוכן שאלות, מספרים והודעות שהשרת מחזיר.
- **הוספת מסך:** להוסיף שם מסך ל-`SCREEN_LABELS`, מזהים ל-`TEXTS`, להחליף את הטקסט במסך, ולהריץ `npm test`. שלב 2 (עדיין לא הומר): מסכי החידון והסיכום, פרופיל, חידוש מנוי, דפי המשפטים, הדגמות עמוד הפתיחה ומסך הניהול.

---

## ניהול בלי מפתח: מנהלים ודפים משפטיים

- **מנהלי האתר** (לשונית "משתמשים", `pages/admin/AdminsManager.jsx`, `server/src/routes/admins.js`): הוספת מנהל, הפיכת חשבון קיים למנהל והסרת הרשאה. כל שינוי דורש את הסיסמה של המנהל המחובר ונרשם ביומן, ואי אפשר להסיר את עצמך. `seed:admins` נשאר לשעת חירום.
- **דפים משפטיים** (לשונית "דפים משפטיים", `pages/admin/LegalTab.jsx`, `server/src/routes/legal.js`): נשמרים ב-`site_settings` במפתח `legal` (בלי מיגרציה). ברירת המחדל ב-`src/data/legalDefaults.js`. סימון "הנוסח סופי" מסיר את באנר הטיוטה ואת `noindex`, ונדחה כשנשארו `[ ]` להשלמה. המנגנון `LEGAL_DRAFT` בוטל.
- **עריכת טקסטים** מכסה גם את מסכי החידון, הסיכום, לפני מבחן, האזור האישי, חידוש ותשלום, הריאיון וההדגמה. משפטי העידוד מזוהים לפי מקומם ב-`ALL_PHRASES` (`utils/feedback.js`): מוסיפים רק בסוף. עמודי הנחיתה נערכים דרך "כל הטקסטים", ו-`public/landing-texts.js` מחליף אותם בדפדפן (כותרת הדפדפן, התיאור ושאלות הדוגמה נשארים בקוד).

---

## קידום באתר (SEO)

- **שלב 1 (פעיל בפרודקשן):** `index.html` נושא כותרת, תיאור, `canonical`, תגיות Open Graph ו-JSON-LD של עמוד הפתיחה. אותם ערכים ב-`src/data/seo.js` (`HOME_META`, `AUTH_META`); שני המקומות חייבים להישאר זהים, כי סורקים שלא מריצים קוד (וואטסאפ, פייסבוק) קוראים רק את ה-HTML הסטטי. `usePageMeta` (`src/utils/usePageMeta.js`) מעדכן כותרת, תיאור, canonical ו-robots לכל עמוד ומחזיר את ערכי עמוד הפתיחה ביציאה. דפי תנאים, פרטיות ונגישות הם `noindex` עד לנוסח משפטי סופי.
- `public/robots.txt` חוסם ניהול, חידון, סיכום, אזור אישי, חידוש ו-`/api/`. `public/sitemap.xml` כולל את `/` ו-`/auth`. מילות החיפוש שניתנו: "טוב לדעת", "מבחני כניסה לסמינר", "נעמי פרבשטיין" (הלקוחה מוסיפה עוד).
- **Search Console:** הנכס `https://kidsquiz.flowsbiz.com/` נוסף (נכס דומיין `flowsbiz.com` כבר היה מאומת). להגיש `sitemap.xml` ולבקש אינדוקס לעמוד הפתיחה (בעלים/הלקוחה, בחשבון Google).
- **שלב 2 (חלקי, 5.12.2026):** שלושה עמודי נחיתה סטטיים בלי JavaScript: `/hachana-leseminar`, `/dinim-leseminar`, `/tanach-leseminar`. הנוסחים ושאלות הדוגמה ב-`src/data/landingPages.js` (טיוטה עד אישור הלקוחה, לא נערכים דרך "עריכת טקסטים"), ה-HTML ב-`src/utils/landingHtml.js`, ונוצרים בבנייה על ידי `scripts/vite-landing-pages.js`. nginx מגיש אותם עם `try_files $uri $uri.html`. שאלות הדוגמה נלקחות מהמאגר שבקוד, ולכן עריכה בניהול לא משנה אותן. עמוד חדש: `landingPages.js`, `sitemap.xml` וקישור ב-`WelcomePage`. עוד לא נבנו: תי"ל, אינטליגנציה כללית, מילולי, מתמטיקה, פרקי אבות, ו-prerender לעמוד הפתיחה.
- ל-`index.html` יש תוכן קבוע בתוך `#root` (לסורקים בלי JavaScript; React מחליף אותו). הוא חייב להיות זהה לטקסטי `welcome.*` ב-`siteTexts.js`; עריכה דרך "עריכת טקסטים" לא משנה אותו.
- משפטי החיפוש החשובים ללקוחה: "טוב לדעת, הכנה למבחני כניסה לסמינרים" ו"נעמי פרבשטיין, הכנה למבחני כניסה לסמינרים".
- תוכנית קידום בחיפושי AI: `docs/AI_SEARCH_PLAN.md`.

---

## סטטוס ושינויים אחרונים (נכון ל-3.12.2026)

מסמך זה משותף ל-Claude ול-Codex (`CLAUDE.md` ו-`AGENTS.md` זהים; לעדכן את שניהם יחד).

**שינויים שבוצעו ופרוסים באתר החי:**
- תשלום מקוון בנדרים פלוס (בנוי, בדיקות sandbox עברו; ר' `docs/BILLING.md`). כבוי בלי `NEDARIM_MOSAD` ו-`NEDARIM_API_VALID`; `NEDARIM_TEST_EMAILS` מגביל לחשבונות בדיקה.
- איחוד נושאים בתצוגה בלבד (`topicDisplay.js`), תשובות הלקוחה בשאלות, ושיפורי תצוגה בטלפון.
- בדיקות השרת מוגנות: רצות רק מול `kidsquiz_test` מקומי (`server/test/testDatabase.js`). **לא לקרוא את `TEST_DATABASE_URL` הכללי**: בעבר מחק בסיס של פרויקט אחר. תוכנית בדיקות ידנית: `docs/QA_TEST_PLAN.md`.
- עריכת טקסטים למנהל במסכים הראשיים (סעיף "טקסטים שהמנהל יכול לערוך"), כולל כפתורי מעבר לעמוד הפתיחה ולמסך הכניסה בסרגל העריכה.
- SEO שלב 1 (סעיף למעלה).

**פתוח (לפי עדיפות):**
1. **Search Console:** להגיש `sitemap.xml` ולבקש אינדוקס לעמוד הפתיחה ול-`/auth`.
2. **תשלום בנדרים:** בדיקות הלקוחה במוסד 0 (`NEDARIM_API_VALID=j+iyEFN3bE`, עם `NEDARIM_TEST_EMAILS`); אחר כך מעבר למוסד האמיתי עם תשלום קטן וביטול, והסרת `NEDARIM_TEST_EMAILS`. לברר מול נדרים והלקוחה: מסמך לקונה (קבלה או חשבונית), עלות, ותנאי ביטול והחזר בתנאי השימוש.
3. **טקסטים משפטיים סופיים** (`LEGAL_DRAFT`), ואז להסיר `noindex` מדפי תנאים, פרטיות ונגישות.
4. **שלב 2 של עריכת הטקסטים:** מסכי החידון והסיכום, פרופיל, חידוש מנוי, דפי משפטים, מצגת ההדגמה וההתנסות בעמוד הפתיחה, ומסך הניהול.
5. **שלב 2 של SEO:** עמודי נחיתה ו-prerender; להוסיף את שם הלקוחה גם לטקסט הגלוי בעמוד הפתיחה.
6. **ניקיון:** מחיקת חשבון המנהל המנוטרל `email` (מ-1.12.2026, אם לא הייתה תקלה; פקודה ב-`docs/USER_ACTIONS_REMAINING.md`), שאלת הבדיקה "בדיקת מחיקה", מנהל שני, בדיקת התקנת קובץ ה-Offline, שש שאלות פגומות ב-grade-12, וחלקים ישנים ב-`server/README.md` וב-`docs/USER_ACTIONS_REMAINING.md`.
7. **קובץ השאלות המשותף עם הלקוחה:** סעיפים פתוחים 3, 4, 7, 13, 15, 18, 20, 21, והלשונית "שינויים באתר" חסרים בה פריטי הסבב השלישי.
8. **תוצאות ה-QA של Codex:** 29 עברו ו-60 לא נבדקו; שורות שעברו בכיסוי חלקי: C8, C10, C21, E14, H3, D4 (`docs/QA_REPORT_CODEX.md`, לא נכנס ל-Git).
9. **שחזור סיסמה במייל נבנה, וצריך להגדיר SMTP בשרת ולבדוק מייל אמיתי** (ר' `docs/DOKPLOY_API_SETUP.md`); אימות כתובת בהרשמה עדיין לא נבנה. התראות Dependabot בדחיפות ל-GitHub.

**כללי עבודה לשני הכלים:** תשובות והערות קוד בעברית. פריסה ידנית ב-Dokploy: גיבוי, API, `/api/health`, WEB. לפני כל קומיט: `npm test`, `npm run lint`, `npm run build`, ובשינוי בשרת גם `cd server && npm test`. לא לדחוף קבצים לא קשורים (`design/`, קבצי docx/xlsx ב-`docs/`).

---

## תכניות לעתיד

- [x] backend אמיתי לאימות, מנויים ותוצאות (מצב שרת)
- [x] הגבלת מסך הניהול לפי תפקיד (במצב שרת)
- [ ] בדיקת נדרים פלוס מול נדרים ופתיחת התשלום (ר' `docs/BILLING.md`)
- [x] שחזור סיסמה במייל (דורש הגדרת SMTP בשרת)
- [ ] אימות כתובת מייל בהרשמה
- [ ] נוסח משפטי סופי לדפי התנאים, הפרטיות והנגישות (`LEGAL_DRAFT`)
- [x] פיצול `AdminPage.jsx` (1,548 ל-504 שורות) והוצאת העזרים של `AppContext.jsx` ל-`appHelpers.js`. נשאר: פיצול גוף ה-`AppProvider` (כ-880 שורות, מצב משותף) להוקים לפי תחום (Auth / שאלות / חידון / הולנד)
- [x] בדיקות אוטומטיות (Vitest, `npm run test:ui`), lint (`npm run lint`) ו-CI (`.github/workflows/ci.yml`: אתר ושרת, בלי פריסה)
- [ ] עמודי נחיתה לקידום (SEO שלב 2) והמרת שאר המסכים לעריכת טקסטים (שלב 2)
- [ ] מערכת ניקוד ולוח מובילים
- [ ] סטטיסטיקות למידה לאורך זמן
