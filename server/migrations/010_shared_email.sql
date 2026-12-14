-- כמה חשבונות יכולים להשתמש באותה כתובת מייל (למשל תאומות במשפחה). שם המשתמש נשאר ייחודי.
-- לא נמחקים נתונים: רק ההגבלה על המייל מוסרת, ונשאר אינדקס רגיל לחיפוש.
DROP INDEX IF EXISTS users_email_key;
CREATE INDEX IF NOT EXISTS users_email_idx ON users (lower(email));
