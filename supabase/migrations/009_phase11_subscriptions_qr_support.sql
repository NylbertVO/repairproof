-- RepairProof Phase 11:
-- Manual QR Subscription Billing, Dynamic Super Admin Controls,
-- Shop-to-Platform Support, Account Status Enforcement & Plan Gating.
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: 001_phase2_auth_rls.sql .. 007_phase9_inventory_warranty_qr_reviews.sql.
-- Security guarantees:
--   1. Never expose service_role keys or allow non-admins to mutate platform config, plans, or payment approvals.
--   2. Zero anonymous write access on any table.
--   3. All SECURITY DEFINER RPCs pin search_path = public, pg_temp and strictly check is_platform_admin().
--   4. Public shop discovery RPCs exclude 'paused', 'suspended', and 'rejected' businesses.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 0. Ensure Platform Admin table & helper function exist (self-contained)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM anon;
GRANT SELECT ON TABLE public.platform_admins TO authenticated;

DROP POLICY IF EXISTS platform_admins_select_self ON public.platform_admins;
CREATE POLICY platform_admins_select_self
  ON public.platform_admins
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- 1. Extend businesses with subscription, status, verification & featured flags
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS monthly_job_limit integer DEFAULT 30,
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

-- Replace any older account_status CHECK constraint cleanly
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.businesses'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%account_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.businesses
    ADD CONSTRAINT businesses_account_status_check
    CHECK (account_status IN ('active', 'pending_review', 'paused', 'suspended', 'rejected'));
END;
$$;

CREATE INDEX IF NOT EXISTS idx_businesses_account_status
  ON public.businesses (account_status);

-- Prevent non-admin shop owners from tampering with platform-controlled fields
-- via the existing businesses_update_owner RLS policy.
CREATE OR REPLACE FUNCTION public.guard_business_platform_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_admin() THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
       OR NEW.monthly_job_limit IS DISTINCT FROM OLD.monthly_job_limit
       OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at
       OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured THEN
      RAISE EXCEPTION 'Forbidden: only platform admins can modify subscription, verification, featured, or account status fields.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_business_platform_fields ON public.businesses;
CREATE TRIGGER trg_guard_business_platform_fields
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_business_platform_fields();

-- ---------------------------------------------------------------------------
-- 2. platform_settings (Single-Row Global Config — Super Admin Editable Only)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payment_qr_url text,
  upi_id text,
  support_phone text,
  support_whatsapp text,
  support_email text,
  payment_instructions text NOT NULL DEFAULT
    'Scan the UPI QR code, complete payment, and submit the UTR / Transaction ID below for manual verification.',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (
  id,
  upi_id,
  support_phone,
  support_whatsapp,
  support_email,
  payment_instructions
)
VALUES (
  1,
  'repairproof@upi',
  '+91 98000 00000',
  '919800000000',
  'support@repairproof.in',
  'Scan the UPI QR code, complete payment, and submit the UTR / Transaction ID below for manual verification.'
)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. subscription_plans (Editable from /super-admin; readable by anon & auth)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id text PRIMARY KEY CHECK (id IN ('free', 'starter', 'pro', 'enterprise')),
  name text NOT NULL,
  price_inr integer NOT NULL DEFAULT 0 CHECK (price_inr >= 0),
  monthly_job_limit integer CHECK (monthly_job_limit IS NULL OR monthly_job_limit >= 1),
  features jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(features) = 'array'),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.subscription_plans (id, name, price_inr, monthly_job_limit, features, is_active, sort_order) VALUES
  (
    'free',
    'Free',
    0,
    30,
    '["Up to 30 repair jobs / month", "Photo evidence & timeline logs", "Public tracking link portal", "Basic customer records"]'::jsonb,
    true,
    1
  ),
  (
    'starter',
    'Starter',
    499,
    150,
    '["Up to 150 repair jobs / month", "Estimate approvals & GST receipts", "QR repair sticker printing", "Spare parts inventory tracker", "WhatsApp share helpers"]'::jsonb,
    true,
    2
  ),
  (
    'pro',
    'Pro',
    999,
    NULL,
    '["Unlimited repair jobs / month", "Unlimited evidence photos & storage", "Warranty claims & certificate tracking", "Verified customer reviews on /shops", "Priority WhatsApp & phone support"]'::jsonb,
    true,
    3
  ),
  (
    'enterprise',
    'Enterprise',
    1999,
    NULL,
    '["Unlimited jobs & multi-branch ready", "Featured placement in Nearby Finder", "Custom GST & branding controls", "Dedicated account onboarding", "Direct Super Admin SLA support"]'::jsonb,
    true,
    4
  )
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. subscription_payments (Manual UPI QR Submissions & Admin Approvals)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.subscription_plans(id),
  amount_inr integer NOT NULL CHECK (amount_inr >= 0),
  utr_reference text NOT NULL CHECK (char_length(trim(utr_reference)) BETWEEN 6 AND 64),
  payment_note text CHECK (payment_note IS NULL OR char_length(payment_note) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_remark text CHECK (admin_remark IS NULL OR char_length(admin_remark) <= 500),
  period_start date,
  period_end date,
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_business
  ON public.subscription_payments (business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_status
  ON public.subscription_payments (status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. support_tickets (Shop-to-Platform Support Queries & Replies)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 3 AND 160),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 5 AND 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  admin_reply text CHECK (admin_reply IS NULL OR char_length(admin_reply) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_business
  ON public.support_tickets (business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status
  ON public.support_tickets (status, updated_at DESC);

-- ---------------------------------------------------------------------------
-- 6. Grants & Strict Row Level Security Policies
-- ---------------------------------------------------------------------------

GRANT SELECT ON TABLE public.subscription_plans TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.subscription_plans TO authenticated;

GRANT SELECT, UPDATE ON TABLE public.platform_settings TO authenticated;
REVOKE ALL ON TABLE public.platform_settings FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.subscription_payments TO authenticated;
REVOKE ALL ON TABLE public.subscription_payments FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_tickets TO authenticated;
REVOKE ALL ON TABLE public.support_tickets FROM anon;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- platform_settings
DROP POLICY IF EXISTS platform_settings_select_auth ON public.platform_settings;
CREATE POLICY platform_settings_select_auth
  ON public.platform_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS platform_settings_update_admin ON public.platform_settings;
CREATE POLICY platform_settings_update_admin
  ON public.platform_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- subscription_plans
DROP POLICY IF EXISTS subscription_plans_select_public ON public.subscription_plans;
CREATE POLICY subscription_plans_select_public
  ON public.subscription_plans
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_platform_admin());

DROP POLICY IF EXISTS subscription_plans_admin_all ON public.subscription_plans;
CREATE POLICY subscription_plans_admin_all
  ON public.subscription_plans
  FOR ALL
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- subscription_payments
DROP POLICY IF EXISTS subscription_payments_select_owner_or_admin ON public.subscription_payments;
CREATE POLICY subscription_payments_select_owner_or_admin
  ON public.subscription_payments
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin()
    OR public.has_business_role(business_id, ARRAY['owner'])
  );

DROP POLICY IF EXISTS subscription_payments_insert_owner ON public.subscription_payments;
CREATE POLICY subscription_payments_insert_owner
  ON public.subscription_payments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND status = 'pending'
    AND (submitted_by IS NULL OR submitted_by = auth.uid())
  );

DROP POLICY IF EXISTS subscription_payments_update_admin ON public.subscription_payments;
CREATE POLICY subscription_payments_update_admin
  ON public.subscription_payments
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS subscription_payments_delete_admin ON public.subscription_payments;
CREATE POLICY subscription_payments_delete_admin
  ON public.subscription_payments
  FOR DELETE
  TO authenticated
  USING (public.is_platform_admin());

-- support_tickets
DROP POLICY IF EXISTS support_tickets_select_owner_or_admin ON public.support_tickets;
CREATE POLICY support_tickets_select_owner_or_admin
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_admin()
    OR public.is_business_member(business_id)
  );

DROP POLICY IF EXISTS support_tickets_insert_member ON public.support_tickets;
CREATE POLICY support_tickets_insert_member
  ON public.support_tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_business_member(business_id)
    AND status = 'open'
    AND (user_id IS NULL OR user_id = auth.uid())
  );

DROP POLICY IF EXISTS support_tickets_update_admin ON public.support_tickets;
CREATE POLICY support_tickets_update_admin
  ON public.support_tickets
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS support_tickets_delete_admin ON public.support_tickets;
CREATE POLICY support_tickets_delete_admin
  ON public.support_tickets
  FOR DELETE
  TO authenticated
  USING (public.is_platform_admin());

-- Allow platform admins to read/update businesses from /super-admin
DROP POLICY IF EXISTS businesses_select_platform_admin ON public.businesses;
CREATE POLICY businesses_select_platform_admin
  ON public.businesses
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

DROP POLICY IF EXISTS businesses_update_platform_admin ON public.businesses;
CREATE POLICY businesses_update_platform_admin
  ON public.businesses
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- 7. SECURITY DEFINER RPCs: Approve / Reject Payment & Admin Business Update
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.approve_subscription_payment(
  p_payment_id uuid,
  p_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_payment public.subscription_payments;
  v_plan public.subscription_plans;
  v_days integer := GREATEST(1, LEAST(365, COALESCE(p_days, 30)));
  v_period_start date := current_date;
  v_period_end date := current_date + GREATEST(1, LEAST(365, COALESCE(p_days, 30)));
  v_expires_at timestamptz := now() + (GREATEST(1, LEAST(365, COALESCE(p_days, 30))) || ' days')::interval;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_payment
    FROM public.subscription_payments
   WHERE id = p_payment_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription payment not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.status = 'approved' THEN
    RETURN jsonb_build_object(
      'status', 'already_approved',
      'payment_id', v_payment.id
    );
  END IF;

  SELECT *
    INTO v_plan
    FROM public.subscription_plans
   WHERE id = v_payment.plan_id
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced subscription plan not found.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.subscription_payments
     SET status = 'approved',
         period_start = v_period_start,
         period_end = v_period_end,
         reviewed_by = v_admin_id,
         reviewed_at = now()
   WHERE id = v_payment.id;

  UPDATE public.businesses
     SET plan_tier = v_plan.id,
         monthly_job_limit = v_plan.monthly_job_limit,
         account_status = 'active',
         subscription_expires_at = v_expires_at
   WHERE id = v_payment.business_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'payment_id', v_payment.id,
    'business_id', v_payment.business_id,
    'plan_id', v_plan.id,
    'monthly_job_limit', v_plan.monthly_job_limit,
    'period_start', v_period_start,
    'period_end', v_period_end,
    'subscription_expires_at', v_expires_at,
    'days_added', v_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_subscription_payment(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_subscription_payment(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_subscription_payment(
  p_payment_id uuid,
  p_remark text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_payment public.subscription_payments;
  v_clean_remark text := NULLIF(left(trim(COALESCE(p_remark, '')), 500), '');
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Forbidden: Super Admin access required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_payment
    FROM public.subscription_payments
   WHERE id = p_payment_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription payment not found.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.subscription_payments
     SET status = 'rejected',
         admin_remark = v_clean_remark,
         reviewed_by = v_admin_id,
         reviewed_at = now()
   WHERE id = v_payment.id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'payment_id', v_payment.id,
    'admin_remark', v_clean_remark
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reject_subscription_payment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_subscription_payment(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_business_monthly_job_count(p_business_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN public.is_business_member(p_business_id) OR public.is_platform_admin() THEN
      COALESCE((
        SELECT COUNT(*)::integer
        FROM public.repair_jobs
        WHERE business_id = p_business_id
          AND received_at >= date_trunc('month', now())
      ), 0)
    ELSE 0
  END;
$$;

REVOKE ALL ON FUNCTION public.get_business_monthly_job_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_monthly_job_count(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. Update Public Shop Discovery RPCs to Hide Paused / Suspended / Rejected
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.find_nearby_repair_shops(double precision, double precision, double precision, text, text);

CREATE OR REPLACE FUNCTION public.find_nearby_repair_shops(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision DEFAULT 25,
  p_brand text DEFAULT NULL,
  p_category text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  phone text,
  address_line text,
  city text,
  state text,
  pincode text,
  latitude double precision,
  longitude double precision,
  google_maps_url text,
  distance_km double precision,
  supported_brands jsonb,
  avg_rating numeric,
  review_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH shop_ratings AS (
    SELECT
      business_id,
      ROUND(AVG(rating)::numeric, 1) AS avg_rating,
      COUNT(*)::integer AS review_count
    FROM public.shop_reviews
    GROUP BY business_id
  ),
  shop_distances AS (
    SELECT
      b.id,
      b.name,
      COALESCE(b.phone, '') AS phone,
      COALESCE(NULLIF(b.address_line, ''), NULLIF(b.address, ''), '') AS address_line,
      COALESCE(b.city, '') AS city,
      COALESCE(b.state, '') AS state,
      COALESCE(b.pincode, '') AS pincode,
      b.latitude,
      b.longitude,
      CASE
        WHEN b.google_maps_url IS NOT NULL AND b.google_maps_url ~* '^https?://'
          THEN b.google_maps_url
        ELSE 'https://www.google.com/maps/dir/?api=1&destination=' || b.latitude::text || ',' || b.longitude::text
      END AS google_maps_url,
      ROUND((
        6371.0 * acos(
          LEAST(1.0, GREATEST(-1.0,
            cos(radians(p_lat)) * cos(radians(b.latitude)) *
            cos(radians(b.longitude) - radians(p_lng)) +
            sin(radians(p_lat)) * sin(radians(b.latitude))
          ))
        )
      )::numeric, 2)::double precision AS distance_km,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', br.id,
            'name', br.name,
            'category', br.category,
            'logo_slug', br.logo_slug
          ) ORDER BY br.name ASC
        )
        FROM public.business_brands bb
        INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
        WHERE bb.business_id = b.id
      ), '[]'::jsonb) AS supported_brands,
      COALESCE(sr.avg_rating, 0)::numeric AS avg_rating,
      COALESCE(sr.review_count, 0)::integer AS review_count,
      COALESCE(b.is_featured, false) AS is_featured
    FROM public.businesses b
    LEFT JOIN shop_ratings sr ON sr.business_id = b.id
    WHERE b.is_listed_publicly = true
      AND COALESCE(b.account_status, 'active') NOT IN ('paused', 'suspended', 'rejected')
      AND b.latitude IS NOT NULL
      AND b.longitude IS NOT NULL
      AND p_lat IS NOT NULL
      AND p_lng IS NOT NULL
      AND p_lat BETWEEN -90 AND 90
      AND p_lng BETWEEN -180 AND 180
  )
  SELECT
    sd.id, sd.name, sd.phone, sd.address_line, sd.city, sd.state, sd.pincode,
    sd.latitude, sd.longitude, sd.google_maps_url, sd.distance_km,
    sd.supported_brands, sd.avg_rating, sd.review_count
  FROM shop_distances sd
  WHERE sd.distance_km <= GREATEST(1, LEAST(500, COALESCE(p_radius_km, 25)))
    AND (
      p_brand IS NULL OR trim(p_brand) = ''
      OR EXISTS (
        SELECT 1
        FROM public.business_brands bb
        INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
        WHERE bb.business_id = sd.id
          AND lower(br.name) = lower(trim(p_brand))
      )
    )
    AND (
      p_category IS NULL OR lower(trim(p_category)) NOT IN ('smartphone', 'laptop')
      OR EXISTS (
        SELECT 1
        FROM public.business_brands bb
        INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
        WHERE bb.business_id = sd.id
          AND br.category IN (lower(trim(p_category)), 'both')
      )
    )
  ORDER BY sd.is_featured DESC, sd.distance_km ASC, sd.avg_rating DESC, sd.name ASC
  LIMIT 60;
$$;

REVOKE ALL ON FUNCTION public.find_nearby_repair_shops(double precision, double precision, double precision, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_nearby_repair_shops(double precision, double precision, double precision, text, text) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.search_public_repair_shops(text, text, text);

CREATE OR REPLACE FUNCTION public.search_public_repair_shops(
  p_query text DEFAULT NULL,
  p_brand text DEFAULT NULL,
  p_category text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  phone text,
  address_line text,
  city text,
  state text,
  pincode text,
  latitude double precision,
  longitude double precision,
  google_maps_url text,
  supported_brands jsonb,
  avg_rating numeric,
  review_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH shop_ratings AS (
    SELECT
      business_id,
      ROUND(AVG(rating)::numeric, 1) AS avg_rating,
      COUNT(*)::integer AS review_count
    FROM public.shop_reviews
    GROUP BY business_id
  )
  SELECT
    b.id,
    b.name,
    COALESCE(b.phone, '') AS phone,
    COALESCE(NULLIF(b.address_line, ''), NULLIF(b.address, ''), '') AS address_line,
    COALESCE(b.city, '') AS city,
    COALESCE(b.state, '') AS state,
    COALESCE(b.pincode, '') AS pincode,
    b.latitude,
    b.longitude,
    CASE
      WHEN b.google_maps_url IS NOT NULL AND b.google_maps_url ~* '^https?://'
        THEN b.google_maps_url
      WHEN b.latitude IS NOT NULL AND b.longitude IS NOT NULL
        THEN 'https://www.google.com/maps/dir/?api=1&destination=' || b.latitude::text || ',' || b.longitude::text
      ELSE NULL
    END AS google_maps_url,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', br.id,
          'name', br.name,
          'category', br.category,
          'logo_slug', br.logo_slug
        ) ORDER BY br.name ASC
      )
      FROM public.business_brands bb
      INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
      WHERE bb.business_id = b.id
    ), '[]'::jsonb) AS supported_brands,
    COALESCE(sr.avg_rating, 0)::numeric AS avg_rating,
    COALESCE(sr.review_count, 0)::integer AS review_count
  FROM public.businesses b
  LEFT JOIN shop_ratings sr ON sr.business_id = b.id
  WHERE b.is_listed_publicly = true
    AND COALESCE(b.account_status, 'active') NOT IN ('paused', 'suspended', 'rejected')
    AND (
      p_query IS NULL OR trim(p_query) = ''
      OR lower(COALESCE(b.city, '')) LIKE '%' || lower(trim(p_query)) || '%'
      OR lower(COALESCE(b.state, '')) LIKE '%' || lower(trim(p_query)) || '%'
      OR COALESCE(b.pincode, '') LIKE '%' || trim(p_query) || '%'
      OR lower(COALESCE(b.address_line, b.address, '')) LIKE '%' || lower(trim(p_query)) || '%'
      OR lower(b.name) LIKE '%' || lower(trim(p_query)) || '%'
    )
    AND (
      p_brand IS NULL OR trim(p_brand) = ''
      OR EXISTS (
        SELECT 1
        FROM public.business_brands bb
        INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
        WHERE bb.business_id = b.id
          AND lower(br.name) = lower(trim(p_brand))
      )
    )
    AND (
      p_category IS NULL OR lower(trim(p_category)) NOT IN ('smartphone', 'laptop')
      OR EXISTS (
        SELECT 1
        FROM public.business_brands bb
        INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
        WHERE bb.business_id = b.id
          AND br.category IN (lower(trim(p_category)), 'both')
      )
    )
  ORDER BY COALESCE(b.is_featured, false) DESC, COALESCE(sr.avg_rating, 0) DESC, b.name ASC
  LIMIT 60;
$$;

REVOKE ALL ON FUNCTION public.search_public_repair_shops(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_public_repair_shops(text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_shop_detail(p_business_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', b.id,
    'name', b.name,
    'phone', COALESCE(b.phone, ''),
    'address_line', COALESCE(NULLIF(b.address_line, ''), NULLIF(b.address, ''), ''),
    'city', COALESCE(b.city, ''),
    'state', COALESCE(b.state, ''),
    'pincode', COALESCE(b.pincode, ''),
    'latitude', b.latitude,
    'longitude', b.longitude,
    'google_maps_url', CASE
      WHEN b.google_maps_url IS NOT NULL AND b.google_maps_url ~* '^https?://'
        THEN b.google_maps_url
      WHEN b.latitude IS NOT NULL AND b.longitude IS NOT NULL
        THEN 'https://www.google.com/maps/dir/?api=1&destination=' || b.latitude::text || ',' || b.longitude::text
      ELSE NULL
    END,
    'avg_rating', COALESCE((
      SELECT ROUND(AVG(r.rating)::numeric, 1)
      FROM public.shop_reviews r
      WHERE r.business_id = b.id
    ), 0),
    'review_count', COALESCE((
      SELECT COUNT(*)::integer
      FROM public.shop_reviews r
      WHERE r.business_id = b.id
    ), 0),
    'supported_brands', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', br.id,
          'name', br.name,
          'category', br.category,
          'logo_slug', br.logo_slug
        ) ORDER BY br.name ASC
      )
      FROM public.business_brands bb
      INNER JOIN public.brands br ON br.id = bb.brand_id AND br.is_active = true
      WHERE bb.business_id = b.id
    ), '[]'::jsonb)
  )
  FROM public.businesses b
  WHERE b.id = p_business_id
    AND b.is_listed_publicly = true
    AND COALESCE(b.account_status, 'active') NOT IN ('paused', 'suspended', 'rejected')
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_shop_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_shop_detail(uuid) TO anon, authenticated;

-- Note: To grant your own account Super Admin access, run once in Supabase SQL Editor:
-- INSERT INTO public.platform_admins (user_id, note)
-- VALUES ('YOUR_AUTH_USER_UUID', 'Primary platform owner')
-- ON CONFLICT (user_id) DO NOTHING;
