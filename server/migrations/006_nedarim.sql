-- תשלום מקוון דרך נדרים פלוס. מוסיף בלבד, לא משנה נתונים קיימים

ALTER TABLE plans
  ADD COLUMN max_installments integer NOT NULL DEFAULT 1 CHECK (max_installments BETWEEN 1 AND 36);

ALTER TABLE payments
  ADD COLUMN installments        integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 36),
  ADD COLUMN provider_order_id   text,
  ADD COLUMN callback_token_hash text;

-- עדכונים מחברת הסליקה שלא אושרו אוטומטית (לבדיקת מנהל) וסירובים. נשמרים בלי ת"ז ובלי פרטי כרטיס
CREATE TABLE payment_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id  uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('review', 'declined')),
  reason      text NOT NULL,
  data        jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX payment_events_open_idx ON payment_events (created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX payment_events_payment_idx ON payment_events (payment_id);
