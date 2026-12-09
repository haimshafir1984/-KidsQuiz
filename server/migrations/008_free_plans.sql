-- מסלול ללא תשלום (לבדיקות ולהטבות): מותר מחיר 0 במסלול וברשומת התשלום שנוצרת ממנו. מרחיב בלבד, לא משנה נתונים
ALTER TABLE plans DROP CONSTRAINT IF EXISTS plans_price_agorot_check;
ALTER TABLE plans ADD CONSTRAINT plans_price_agorot_check CHECK (price_agorot >= 0);
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_amount_agorot_check;
ALTER TABLE payments ADD CONSTRAINT payments_amount_agorot_check CHECK (amount_agorot >= 0);
