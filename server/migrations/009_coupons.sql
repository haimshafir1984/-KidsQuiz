-- קודי קופון שהמנהל יוצר: כניסה חינם למספר ימים, או מחיר אחר למסלול. מוסיף בלבד, לא משנה נתונים קיימים
CREATE TABLE coupons (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code          text NOT NULL UNIQUE,
  kind          text NOT NULL CHECK (kind IN ('free', 'price')),
  duration_days integer CHECK (duration_days BETWEEN 1 AND 3660),
  plan_id       uuid REFERENCES plans(id) ON DELETE CASCADE,
  price_agorot  integer CHECK (price_agorot > 0),
  max_uses      integer NOT NULL CHECK (max_uses BETWEEN 1 AND 10000),
  expires_on    date,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  CHECK ((kind = 'free' AND duration_days IS NOT NULL) OR (kind = 'price' AND plan_id IS NOT NULL AND price_agorot IS NOT NULL))
);

-- מי השתמשה בכל קוד. כל תלמידה פעם אחת לכל קוד; אחרי מחיקת חשבון השימוש עדיין נספר
CREATE TABLE coupon_redemptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id  uuid NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coupon_id, user_id)
);

ALTER TABLE payments ADD COLUMN coupon_id uuid REFERENCES coupons(id) ON DELETE SET NULL;
