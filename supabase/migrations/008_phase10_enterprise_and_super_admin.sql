-- RepairProof Phase 10:
-- Enterprise Multi-Branch Controls, Super Admin Platform Authority,
-- Service Reminders, Daily Daybook Closings, Suppliers & Supplier Purchases.
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: 001_phase2_auth_rls.sql .. 007_phase9_inventory_warranty_qr_reviews.sql.
-- Compatible with running either before or after 009_phase11_subscriptions_qr_support.sql.
-- Security guarantees:
--   1. Never expose service_role keys or allow non-admins to mutate platform flags.
--   2. Zero anonymous write access on any table; zero anon access on private operational tables.
--   3. All SECURITY DEFINER RPCs pin search_path = public, pg_temp and strictly validate authorization.
--   4. Public shop discovery RPC only lists active shops and ranks featured shops first.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. platform_admins Table & is_platform_admin() Helper Function
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon;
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
-- 2. Extend businesses with Platform Control & Multi-Branch Columns
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS featured_until timestamptz,
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS monthly_job_limit integer DEFAULT 30,
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS parent_business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS branch_label text;

-- Replace any older account_status CHECK constraint cleanly (compatible with Phase 11)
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

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_monthly_job_limit_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_monthly_job_limit_check
      CHECK (monthly_job_limit IS NULL OR monthly_job_limit >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_no_self_parent_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_no_self_parent_check
      CHECK (parent_business_id IS NULL OR parent_business_id <> id);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_businesses_account_status
  ON public.businesses (account_status);

CREATE INDEX IF NOT EXISTS idx_businesses_featured_active
  ON public.businesses (is_featured, featured_until)
  WHERE is_featured = true AND account_status = 'active';

CREATE INDEX IF NOT EXISTS idx_businesses_parent_business
  ON public.businesses (parent_business_id)
  WHERE parent_business_id IS NOT NULL;

-- Platform admin access policies on businesses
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

-- Allow owners of a parent business to view their child branch workspaces
DROP POLICY IF EXISTS businesses_select_parent_owner ON public.businesses;
CREATE POLICY businesses_select_parent_owner
  ON public.businesses
  FOR SELECT
  TO authenticated
  USING (
    parent_business_id IS NOT NULL
    AND public.has_business_role(parent_business_id, ARRAY['owner'])
  );

-- ---------------------------------------------------------------------------
-- 3. Shared updated_at Trigger Function for Phase 10 Tables
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_phase10_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. service_reminders Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.service_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid REFERENCES public.repair_jobs(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  reminder_type text NOT NULL DEFAULT 'service_due'
    CHECK (reminder_type IN (
      'warranty_expiring',
      'pickup_followup',
      'battery_check',
      'service_due',
      'payment_followup',
      'custom'
    )),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  message text CHECK (message IS NULL OR char_length(message) <= 1000),
  due_date date NOT NULL DEFAULT current_date,
  channel text NOT NULL DEFAULT 'whatsapp'
    CHECK (channel IN ('whatsapp', 'phone', 'email', 'sms', 'in_app')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'completed', 'dismissed')),
  sent_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_reminders_business_due
  ON public.service_reminders (business_id, status, due_date ASC);

CREATE INDEX IF NOT EXISTS idx_service_reminders_customer
  ON public.service_reminders (customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_reminders_job
  ON public.service_reminders (repair_job_id)
  WHERE repair_job_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_service_reminders_updated_at ON public.service_reminders;
CREATE TRIGGER trg_service_reminders_updated_at
  BEFORE UPDATE ON public.service_reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_phase10_updated_at();

-- ---------------------------------------------------------------------------
-- 5. daily_closings Table (Daybook Cash & Digital Settlement Ledger)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.daily_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  closing_date date NOT NULL DEFAULT current_date,
  opening_cash numeric(12, 2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  cash_collected numeric(12, 2) NOT NULL DEFAULT 0 CHECK (cash_collected >= 0),
  upi_collected numeric(12, 2) NOT NULL DEFAULT 0 CHECK (upi_collected >= 0),
  card_collected numeric(12, 2) NOT NULL DEFAULT 0 CHECK (card_collected >= 0),
  bank_transfer_collected numeric(12, 2) NOT NULL DEFAULT 0 CHECK (bank_transfer_collected >= 0),
  other_collected numeric(12, 2) NOT NULL DEFAULT 0 CHECK (other_collected >= 0),
  total_expenses numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_expenses >= 0),
  expected_closing_cash numeric(12, 2) NOT NULL DEFAULT 0,
  actual_closing_cash numeric(12, 2) NOT NULL DEFAULT 0 CHECK (actual_closing_cash >= 0),
  cash_variance numeric(12, 2) NOT NULL DEFAULT 0,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  closed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_closings_unique_business_date UNIQUE (business_id, closing_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_closings_business_date
  ON public.daily_closings (business_id, closing_date DESC);

DROP TRIGGER IF EXISTS trg_daily_closings_updated_at ON public.daily_closings;
CREATE TRIGGER trg_daily_closings_updated_at
  BEFORE UPDATE ON public.daily_closings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_phase10_updated_at();

-- ---------------------------------------------------------------------------
-- 6. suppliers Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 140),
  contact_person text,
  phone text,
  email text,
  gst_number text,
  address text,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_business_active
  ON public.suppliers (business_id, is_active, name ASC);

DROP TRIGGER IF EXISTS trg_suppliers_updated_at ON public.suppliers;
CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_phase10_updated_at();

-- ---------------------------------------------------------------------------
-- 7. supplier_purchases Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.supplier_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  spare_part_id uuid REFERENCES public.spare_parts(id) ON DELETE SET NULL,
  invoice_number text,
  purchase_date date NOT NULL DEFAULT current_date,
  item_description text NOT NULL CHECK (char_length(trim(item_description)) BETWEEN 2 AND 240),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  gst_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (gst_amount >= 0),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_status text NOT NULL DEFAULT 'paid'
    CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
  amount_paid numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_method text NOT NULL DEFAULT 'Cash'
    CHECK (payment_method IN ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Other')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_supplier_purchases_business_date
  ON public.supplier_purchases (business_id, purchase_date DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_purchases_supplier
  ON public.supplier_purchases (supplier_id, purchase_date DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_purchases_spare_part
  ON public.supplier_purchases (spare_part_id)
  WHERE spare_part_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_supplier_purchases_updated_at ON public.supplier_purchases;
CREATE TRIGGER trg_supplier_purchases_updated_at
  BEFORE UPDATE ON public.supplier_purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_phase10_updated_at();

-- ---------------------------------------------------------------------------
-- 8. Grants & Strict Row Level Security Policies
-- ---------------------------------------------------------------------------

REVOKE ALL ON TABLE public.service_reminders FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.daily_closings FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.suppliers FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.supplier_purchases FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_reminders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_closings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.suppliers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.supplier_purchases TO authenticated;

ALTER TABLE public.service_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_purchases ENABLE ROW LEVEL SECURITY;

-- service_reminders: business members manage reminders; owners or admins delete
DROP POLICY IF EXISTS service_reminders_select_member ON public.service_reminders;
CREATE POLICY service_reminders_select_member
  ON public.service_reminders
  FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS service_reminders_insert_member ON public.service_reminders;
CREATE POLICY service_reminders_insert_member
  ON public.service_reminders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_business_member(business_id)
    AND (created_by IS NULL OR created_by = auth.uid())
    AND (
      repair_job_id IS NULL
      OR public.job_belongs_to_business(business_id, repair_job_id)
    )
    AND (
      customer_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.customers c
        WHERE c.id = customer_id
          AND c.business_id = service_reminders.business_id
      )
    )
  );

DROP POLICY IF EXISTS service_reminders_update_member ON public.service_reminders;
CREATE POLICY service_reminders_update_member
  ON public.service_reminders
  FOR UPDATE
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (public.is_business_member(business_id) OR public.is_platform_admin())
    AND (
      repair_job_id IS NULL
      OR public.job_belongs_to_business(business_id, repair_job_id)
    )
    AND (
      customer_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.customers c
        WHERE c.id = customer_id
          AND c.business_id = service_reminders.business_id
      )
    )
  );

DROP POLICY IF EXISTS service_reminders_delete_owner ON public.service_reminders;
CREATE POLICY service_reminders_delete_owner
  ON public.service_reminders
  FOR DELETE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

-- daily_closings: owners only (sensitive cash & revenue reconciliation)
DROP POLICY IF EXISTS daily_closings_select_owner ON public.daily_closings;
CREATE POLICY daily_closings_select_owner
  ON public.daily_closings
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS daily_closings_insert_owner ON public.daily_closings;
CREATE POLICY daily_closings_insert_owner
  ON public.daily_closings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND (closed_by IS NULL OR closed_by = auth.uid())
  );

DROP POLICY IF EXISTS daily_closings_update_owner ON public.daily_closings;
CREATE POLICY daily_closings_update_owner
  ON public.daily_closings
  FOR UPDATE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  )
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS daily_closings_delete_owner ON public.daily_closings;
CREATE POLICY daily_closings_delete_owner
  ON public.daily_closings
  FOR DELETE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

-- suppliers: business members can view; owners manage
DROP POLICY IF EXISTS suppliers_select_member ON public.suppliers;
CREATE POLICY suppliers_select_member
  ON public.suppliers
  FOR SELECT
  TO authenticated
  USING (
    public.is_business_member(business_id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS suppliers_insert_owner ON public.suppliers;
CREATE POLICY suppliers_insert_owner
  ON public.suppliers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS suppliers_update_owner ON public.suppliers;
CREATE POLICY suppliers_update_owner
  ON public.suppliers
  FOR UPDATE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  )
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS suppliers_delete_owner ON public.suppliers;
CREATE POLICY suppliers_delete_owner
  ON public.suppliers
  FOR DELETE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

-- supplier_purchases: owners only (wholesale part costs & vendor invoices)
DROP POLICY IF EXISTS supplier_purchases_select_owner ON public.supplier_purchases;
CREATE POLICY supplier_purchases_select_owner
  ON public.supplier_purchases
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS supplier_purchases_insert_owner ON public.supplier_purchases;
CREATE POLICY supplier_purchases_insert_owner
  ON public.supplier_purchases
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND (recorded_by IS NULL OR recorded_by = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.suppliers s
      WHERE s.id = supplier_id
        AND s.business_id = supplier_purchases.business_id
    )
    AND (
      spare_part_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.spare_parts sp
        WHERE sp.id = spare_part_id
          AND sp.business_id = supplier_purchases.business_id
      )
    )
  );

DROP POLICY IF EXISTS supplier_purchases_update_owner ON public.supplier_purchases;
CREATE POLICY supplier_purchases_update_owner
  ON public.supplier_purchases
  FOR UPDATE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (public.has_business_role(business_id, ARRAY['owner']) OR public.is_platform_admin())
    AND EXISTS (
      SELECT 1
      FROM public.suppliers s
      WHERE s.id = supplier_id
        AND s.business_id = supplier_purchases.business_id
    )
    AND (
      spare_part_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.spare_parts sp
        WHERE sp.id = spare_part_id
          AND sp.business_id = supplier_purchases.business_id
      )
    )
  );

DROP POLICY IF EXISTS supplier_purchases_delete_owner ON public.supplier_purchases;
CREATE POLICY supplier_purchases_delete_owner
  ON public.supplier_purchases
  FOR DELETE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  );

-- ---------------------------------------------------------------------------
-- 9. Updated RPC: find_nearby_repair_shops
--    Filters strictly to account_status = 'active' and sorts is_featured DESC, distance_km ASC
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
      (
        COALESCE(b.is_featured, false) = true
        AND (b.featured_until IS NULL OR b.featured_until > now())
      ) AS is_featured
    FROM public.businesses b
    LEFT JOIN shop_ratings sr ON sr.business_id = b.id
    WHERE b.is_listed_publicly = true
      AND b.account_status = 'active'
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

-- ---------------------------------------------------------------------------
-- 10. RPC: get_daybook_summary (Owner / Platform Admin Only)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_daybook_summary(
  p_business_id uuid,
  p_date date DEFAULT current_date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_date date := COALESCE(p_date, current_date);
  v_cash_collected numeric(12, 2) := 0;
  v_upi_collected numeric(12, 2) := 0;
  v_card_collected numeric(12, 2) := 0;
  v_bank_collected numeric(12, 2) := 0;
  v_other_collected numeric(12, 2) := 0;
  v_total_collected numeric(12, 2) := 0;
  v_total_refunded numeric(12, 2) := 0;
  v_payment_count integer := 0;
  v_purchases_total numeric(12, 2) := 0;
  v_purchases_paid numeric(12, 2) := 0;
  v_purchases_cash_paid numeric(12, 2) := 0;
  v_purchase_count integer := 0;
  v_jobs_received integer := 0;
  v_jobs_completed integer := 0;
  v_jobs_delivered integer := 0;
  v_closing jsonb;
BEGIN
  IF NOT (
    public.has_business_role(p_business_id, ARRAY['owner'])
    OR public.is_platform_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden: owner role required to view daybook summary.'
      USING ERRCODE = '42501';
  END IF;

  -- Payments collected & refunded on p_date
  SELECT
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded' AND method = 'Cash'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded' AND method = 'UPI'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded' AND method = 'Card'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded' AND method = 'Bank Transfer'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded' AND method = 'Other'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status <> 'Refunded'), 0),
    COALESCE(SUM(amount) FILTER (WHERE status = 'Refunded'), 0),
    COUNT(*) FILTER (WHERE status <> 'Refunded')::integer
    INTO
      v_cash_collected,
      v_upi_collected,
      v_card_collected,
      v_bank_collected,
      v_other_collected,
      v_total_collected,
      v_total_refunded,
      v_payment_count
    FROM public.payments
   WHERE business_id = p_business_id
     AND paid_at::date = v_date;

  -- Supplier purchases logged on p_date
  SELECT
    COALESCE(SUM(total_amount), 0),
    COALESCE(SUM(amount_paid), 0),
    COALESCE(SUM(amount_paid) FILTER (WHERE payment_method = 'Cash'), 0),
    COUNT(*)::integer
    INTO
      v_purchases_total,
      v_purchases_paid,
      v_purchases_cash_paid,
      v_purchase_count
    FROM public.supplier_purchases
   WHERE business_id = p_business_id
     AND purchase_date = v_date;

  -- Repair job throughput on p_date
  SELECT
    COUNT(*) FILTER (WHERE received_at::date = v_date)::integer,
    COUNT(*) FILTER (WHERE completed_at IS NOT NULL AND completed_at::date = v_date)::integer,
    COUNT(*) FILTER (WHERE status = 'Delivered' AND COALESCE(completed_at, created_at)::date = v_date)::integer
    INTO
      v_jobs_received,
      v_jobs_completed,
      v_jobs_delivered
    FROM public.repair_jobs
   WHERE business_id = p_business_id;

  -- Existing closing entry if already finalized
  SELECT to_jsonb(dc)
    INTO v_closing
    FROM (
      SELECT
        id,
        closing_date,
        opening_cash,
        cash_collected,
        upi_collected,
        card_collected,
        bank_transfer_collected,
        other_collected,
        total_expenses,
        expected_closing_cash,
        actual_closing_cash,
        cash_variance,
        notes,
        closed_by,
        closed_at
      FROM public.daily_closings
      WHERE business_id = p_business_id
        AND closing_date = v_date
      LIMIT 1
    ) dc;

  RETURN jsonb_build_object(
    'business_id', p_business_id,
    'date', v_date,
    'payments', jsonb_build_object(
      'count', v_payment_count,
      'total_collected', v_total_collected,
      'total_refunded', v_total_refunded,
      'cash', v_cash_collected,
      'upi', v_upi_collected,
      'card', v_card_collected,
      'bank_transfer', v_bank_collected,
      'other', v_other_collected
    ),
    'supplier_purchases', jsonb_build_object(
      'count', v_purchase_count,
      'total_amount', v_purchases_total,
      'total_paid', v_purchases_paid,
      'cash_paid', v_purchases_cash_paid
    ),
    'jobs', jsonb_build_object(
      'received', v_jobs_received,
      'completed', v_jobs_completed,
      'delivered', v_jobs_delivered
    ),
    'expected_cash_movement', v_cash_collected - v_purchases_cash_paid,
    'net_collected', v_total_collected - v_purchases_paid,
    'daily_closing', v_closing
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_daybook_summary(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daybook_summary(uuid, date) TO authenticated;
