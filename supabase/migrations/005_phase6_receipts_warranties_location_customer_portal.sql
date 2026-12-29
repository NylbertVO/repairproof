-- RepairProof Phase 6 (Final MVP Release):
-- Payments, Printable Digital Receipts, Warranties, Shop Location, SQL Reports & Customer Portal
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: 001_phase2_auth_rls.sql .. 004_phase5_tracking_approvals.sql.
-- Security guarantees:
--   1. Never store or expose device PINs, unlock codes, or passwords.
--   2. Zero direct anonymous SELECT/INSERT/UPDATE/DELETE grants on core tables.
--   3. Owner-only mutation on payments, warranties, GST/location settings, and reports RPC.
--   4. Authenticated customers view strictly their own repairs matching auth_user_id or verified JWT email.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Extend businesses with Shop Location & Tax Metadata
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS address_line text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS state text,
  ADD COLUMN IF NOT EXISTS pincode text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS google_maps_url text,
  ADD COLUMN IF NOT EXISTS gst_number text,
  ADD COLUMN IF NOT EXISTS tax_rate_percent numeric(5, 2) NOT NULL DEFAULT 0;

-- Backfill address_line from legacy address column when empty
UPDATE public.businesses
   SET address_line = COALESCE(NULLIF(address_line, ''), address)
 WHERE address_line IS NULL AND address IS NOT NULL AND address <> '';

-- Safe constraints (idempotent via DO block)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_tax_rate_percent_range'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_tax_rate_percent_range
      CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 28);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_lat_range'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_lat_range
      CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'businesses_lng_range'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_lng_range
      CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Extend customers with optional Supabase Auth linkage
-- ---------------------------------------------------------------------------

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_customers_email_lower
  ON public.customers (lower(email))
  WHERE email IS NOT NULL AND email <> '';

CREATE INDEX IF NOT EXISTS idx_customers_auth_user_id
  ON public.customers (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. payments Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  method text NOT NULL
    CHECK (method IN ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Other')),
  status text NOT NULL DEFAULT 'Paid'
    CHECK (status IN ('Pending', 'Partial', 'Paid', 'Refunded')),
  reference_note text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_business_job_paid
  ON public.payments (business_id, repair_job_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_business_paid_at
  ON public.payments (business_id, paid_at DESC);

-- ---------------------------------------------------------------------------
-- 4. warranties Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.warranties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL UNIQUE REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  duration_days integer NOT NULL CHECK (duration_days >= 0),
  start_date date NOT NULL,
  expiry_date date NOT NULL,
  covered_components text NOT NULL,
  exclusions text,
  terms text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT warranties_valid_date_range CHECK (expiry_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_warranties_business_expiry
  ON public.warranties (business_id, expiry_date DESC);

-- ---------------------------------------------------------------------------
-- 5. Strict Row Level Security Policies
-- ---------------------------------------------------------------------------

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warranties ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.payments FROM anon;
REVOKE ALL ON TABLE public.warranties FROM anon;

-- payments: Owners ONLY (technicians cannot mutate or inspect shop financial ledger directly).
DROP POLICY IF EXISTS payments_select_owner ON public.payments;
CREATE POLICY payments_select_owner
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS payments_insert_owner ON public.payments;
CREATE POLICY payments_insert_owner
  ON public.payments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
    AND (recorded_by IS NULL OR recorded_by = auth.uid())
  );

DROP POLICY IF EXISTS payments_update_owner ON public.payments;
CREATE POLICY payments_update_owner
  ON public.payments
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS payments_delete_owner ON public.payments;
CREATE POLICY payments_delete_owner
  ON public.payments
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- warranties: Owners manage; technicians can view warranties ONLY for assigned jobs.
DROP POLICY IF EXISTS warranties_select_authorized ON public.warranties;
CREATE POLICY warranties_select_authorized
  ON public.warranties
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_job_assigned_to_current_user(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS warranties_insert_owner ON public.warranties;
CREATE POLICY warranties_insert_owner
  ON public.warranties
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS warranties_update_owner ON public.warranties;
CREATE POLICY warranties_update_owner
  ON public.warranties
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS warranties_delete_owner ON public.warranties;
CREATE POLICY warranties_delete_owner
  ON public.warranties
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- Helper: confirm the authenticated user's email has been verified in auth.users
-- (prevents email-spoofing impersonation if email confirmation is toggled off).
CREATE OR REPLACE FUNCTION public.is_verified_email_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND u.email_confirmed_at IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.is_verified_email_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_email_user() TO authenticated;

-- Customer self-lookup helper policy on customers table (strictly own row)
DROP POLICY IF EXISTS customers_select_self_customer ON public.customers;
CREATE POLICY customers_select_self_customer
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR (
      public.is_verified_email_user()
      AND email IS NOT NULL
      AND email <> ''
      AND lower(email) = lower(COALESCE(auth.jwt()->>'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Updated Public RPC: get_tracking_portal_data (adds location, payments, receipt, warranty)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_tracking_portal_data(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hash text;
  v_token record;
  v_job record;
  v_business record;
  v_customer_name text;
  v_latest_approval jsonb;
  v_updates jsonb;
  v_photos jsonb;
  v_payments jsonb;
  v_total_paid numeric(12, 2) := 0;
  v_billable numeric(12, 2) := 0;
  v_balance numeric(12, 2) := 0;
  v_payment_status text := 'Unpaid';
  v_warranty jsonb;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  v_hash := encode(digest(trim(p_token), 'sha256'), 'hex');

  SELECT id, business_id, repair_job_id, expires_at, revoked_at
    INTO v_token
    FROM public.job_tracking_tokens
   WHERE token_hash = v_hash
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  IF v_token.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'revoked');
  END IF;

  IF v_token.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  SELECT
    id,
    customer_id,
    repair_number,
    device_type,
    device_name,
    brand,
    model,
    reported_issue,
    accessories_received,
    status,
    estimated_cost,
    final_cost,
    expected_completion_at,
    created_at
    INTO v_job
    FROM public.repair_jobs
   WHERE id = v_token.repair_job_id
     AND business_id = v_token.business_id
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT name INTO v_customer_name
    FROM public.customers
   WHERE id = v_job.customer_id
     AND business_id = v_token.business_id
   LIMIT 1;

  SELECT
    name,
    phone,
    logo_url,
    address,
    address_line,
    city,
    state,
    pincode,
    latitude,
    longitude,
    google_maps_url,
    gst_number,
    tax_rate_percent
    INTO v_business
    FROM public.businesses
   WHERE id = v_token.business_id
   LIMIT 1;

  SELECT to_jsonb(a)
    INTO v_latest_approval
    FROM (
      SELECT
        id,
        estimate_version,
        line_items,
        estimated_amount,
        decision,
        customer_note,
        decided_at,
        created_at
      FROM public.job_approvals
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
      ORDER BY estimate_version DESC
      LIMIT 1
    ) a;

  SELECT COALESCE(jsonb_agg(u ORDER BY u.created_at ASC), '[]'::jsonb)
    INTO v_updates
    FROM (
      SELECT
        id,
        new_status AS status,
        description AS note,
        created_at
      FROM public.job_updates
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
        AND visible_to_customer = true
    ) u;

  SELECT COALESCE(jsonb_agg(p ORDER BY p.created_at DESC), '[]'::jsonb)
    INTO v_photos
    FROM (
      SELECT
        id,
        category,
        description,
        mime_type,
        created_at
      FROM public.job_photos
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
        AND is_customer_visible = true
    ) p;

  -- Payment ledger & digital receipt summary (non-sensitive customer copy)
  SELECT COALESCE(jsonb_agg(pm ORDER BY pm.paid_at DESC), '[]'::jsonb),
         COALESCE(SUM(CASE WHEN pm.status <> 'Refunded' THEN pm.amount ELSE 0 END), 0)
    INTO v_payments, v_total_paid
    FROM (
      SELECT id, amount, method, status, reference_note, paid_at
      FROM public.payments
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
    ) pm;

  v_billable := CASE
    WHEN v_job.status = 'Cancelled' THEN 0
    WHEN COALESCE(v_job.final_cost, 0) > 0 THEN v_job.final_cost
    ELSE COALESCE(v_job.estimated_cost, 0)
  END;

  v_balance := GREATEST(0, v_billable - v_total_paid);
  v_payment_status := CASE
    WHEN v_billable = 0 OR (v_total_paid >= v_billable AND v_billable > 0) THEN 'Paid'
    WHEN v_total_paid > 0 THEN 'Partial'
    ELSE 'Unpaid'
  END;

  SELECT to_jsonb(w)
    INTO v_warranty
    FROM (
      SELECT
        id,
        duration_days,
        start_date,
        expiry_date,
        covered_components,
        exclusions,
        terms,
        CASE WHEN expiry_date >= current_date THEN 'active' ELSE 'expired' END AS status
      FROM public.warranties
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
      LIMIT 1
    ) w;

  RETURN jsonb_build_object(
    'status', 'ok',
    'expires_at', v_token.expires_at,
    'customer_name', COALESCE(v_customer_name, 'Customer'),
    'business', jsonb_build_object(
      'name', COALESCE(v_business.name, 'RepairProof Service Center'),
      'phone', COALESCE(v_business.phone, ''),
      'logo_url', v_business.logo_url,
      'address', COALESCE(v_business.address_line, v_business.address, ''),
      'address_line', COALESCE(v_business.address_line, v_business.address, ''),
      'city', COALESCE(v_business.city, ''),
      'state', COALESCE(v_business.state, ''),
      'pincode', COALESCE(v_business.pincode, ''),
      'latitude', v_business.latitude,
      'longitude', v_business.longitude,
      'google_maps_url', v_business.google_maps_url,
      'gst_number', v_business.gst_number,
      'tax_rate_percent', COALESCE(v_business.tax_rate_percent, 0)
    ),
    'job', jsonb_build_object(
      'repair_number', v_job.repair_number,
      'device_type', v_job.device_type,
      'device_name', v_job.device_name,
      'brand', v_job.brand,
      'model', v_job.model,
      'reported_issue', v_job.reported_issue,
      'accessories_received', COALESCE(to_jsonb(v_job.accessories_received), '[]'::jsonb),
      'status', v_job.status,
      'estimated_cost', v_job.estimated_cost,
      'final_cost', v_job.final_cost,
      'expected_completion_at', v_job.expected_completion_at,
      'created_at', v_job.created_at
    ),
    'latest_approval', v_latest_approval,
    'updates', v_updates,
    'photos', v_photos,
    'payment_summary', jsonb_build_object(
      'total_billable', v_billable,
      'total_paid', v_total_paid,
      'balance_due', v_balance,
      'payment_status', v_payment_status,
      'payments', v_payments
    ),
    'warranty', v_warranty
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_tracking_portal_data(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_tracking_portal_data(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Authenticated Customer Portal RPC: get_my_customer_repairs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_customer_repairs()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(COALESCE(auth.jwt()->>'email', ''));
  v_results jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(jsonb_agg(item ORDER BY (item->'job'->>'created_at') DESC), '[]'::jsonb)
    INTO v_results
    FROM (
      SELECT jsonb_build_object(
        'repair_job_id', rj.id,
        'customer_name', c.name,
        'business', jsonb_build_object(
          'name', b.name,
          'phone', COALESCE(b.phone, ''),
          'logo_url', b.logo_url,
          'address', COALESCE(b.address_line, b.address, ''),
          'address_line', COALESCE(b.address_line, b.address, ''),
          'city', COALESCE(b.city, ''),
          'state', COALESCE(b.state, ''),
          'pincode', COALESCE(b.pincode, ''),
          'latitude', b.latitude,
          'longitude', b.longitude,
          'google_maps_url', b.google_maps_url,
          'gst_number', b.gst_number,
          'tax_rate_percent', COALESCE(b.tax_rate_percent, 0)
        ),
        'job', jsonb_build_object(
          'repair_number', rj.repair_number,
          'device_type', rj.device_type,
          'device_name', rj.device_name,
          'brand', rj.brand,
          'model', rj.model,
          'reported_issue', rj.reported_issue,
          'accessories_received', COALESCE(to_jsonb(rj.accessories_received), '[]'::jsonb),
          'status', rj.status,
          'estimated_cost', rj.estimated_cost,
          'final_cost', rj.final_cost,
          'expected_completion_at', rj.expected_completion_at,
          'created_at', rj.created_at
        ),
        'latest_approval', (
          SELECT to_jsonb(a)
          FROM (
            SELECT id, estimate_version, line_items, estimated_amount, decision, customer_note, decided_at, created_at
            FROM public.job_approvals
            WHERE repair_job_id = rj.id
              AND business_id = rj.business_id
            ORDER BY estimate_version DESC
            LIMIT 1
          ) a
        ),
        'updates', (
          SELECT COALESCE(jsonb_agg(u ORDER BY u.created_at ASC), '[]'::jsonb)
          FROM (
            SELECT id, new_status AS status, description AS note, created_at
            FROM public.job_updates
            WHERE repair_job_id = rj.id
              AND business_id = rj.business_id
              AND visible_to_customer = true
          ) u
        ),
        'photos', (
          SELECT COALESCE(jsonb_agg(p ORDER BY p.created_at DESC), '[]'::jsonb)
          FROM (
            SELECT id, category, description, mime_type, created_at
            FROM public.job_photos
            WHERE repair_job_id = rj.id
              AND business_id = rj.business_id
              AND is_customer_visible = true
          ) p
        ),
        'payment_summary', (
          SELECT jsonb_build_object(
            'total_billable',
              CASE
                WHEN rj.status = 'Cancelled' THEN 0
                WHEN COALESCE(rj.final_cost, 0) > 0 THEN rj.final_cost
                ELSE COALESCE(rj.estimated_cost, 0)
              END,
            'total_paid', COALESCE(SUM(CASE WHEN pm.status <> 'Refunded' THEN pm.amount ELSE 0 END), 0),
            'balance_due', GREATEST(
              0,
              (CASE
                WHEN rj.status = 'Cancelled' THEN 0
                WHEN COALESCE(rj.final_cost, 0) > 0 THEN rj.final_cost
                ELSE COALESCE(rj.estimated_cost, 0)
              END) - COALESCE(SUM(CASE WHEN pm.status <> 'Refunded' THEN pm.amount ELSE 0 END), 0)
            ),
            'payment_status', CASE
              WHEN (CASE WHEN rj.status = 'Cancelled' THEN 0 WHEN COALESCE(rj.final_cost, 0) > 0 THEN rj.final_cost ELSE COALESCE(rj.estimated_cost, 0) END) = 0 THEN 'Paid'
              WHEN COALESCE(SUM(CASE WHEN pm.status <> 'Refunded' THEN pm.amount ELSE 0 END), 0) >=
                   (CASE WHEN COALESCE(rj.final_cost, 0) > 0 THEN rj.final_cost ELSE COALESCE(rj.estimated_cost, 0) END) THEN 'Paid'
              WHEN COALESCE(SUM(CASE WHEN pm.status <> 'Refunded' THEN pm.amount ELSE 0 END), 0) > 0 THEN 'Partial'
              ELSE 'Unpaid'
            END,
            'payments', COALESCE(
              jsonb_agg(
                jsonb_build_object(
                  'id', pm.id,
                  'amount', pm.amount,
                  'method', pm.method,
                  'status', pm.status,
                  'reference_note', pm.reference_note,
                  'paid_at', pm.paid_at
                ) ORDER BY pm.paid_at DESC
              ) FILTER (WHERE pm.id IS NOT NULL),
              '[]'::jsonb
            )
          )
          FROM public.payments pm
          WHERE pm.repair_job_id = rj.id
            AND pm.business_id = rj.business_id
        ),
        'warranty', (
          SELECT to_jsonb(w)
          FROM (
            SELECT
              id,
              duration_days,
              start_date,
              expiry_date,
              covered_components,
              exclusions,
              terms,
              CASE WHEN expiry_date >= current_date THEN 'active' ELSE 'expired' END AS status
            FROM public.warranties
            WHERE repair_job_id = rj.id
              AND business_id = rj.business_id
            LIMIT 1
          ) w
        )
      ) AS item
      FROM public.repair_jobs rj
      INNER JOIN public.customers c
        ON c.id = rj.customer_id
       AND c.business_id = rj.business_id
      INNER JOIN public.businesses b
        ON b.id = rj.business_id
      WHERE (
        c.auth_user_id = v_uid
        OR (
          public.is_verified_email_user()
          AND v_email <> ''
          AND c.email IS NOT NULL
          AND lower(c.email) = v_email
        )
      )
    ) rows_sub;

  RETURN v_results;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_customer_repairs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_customer_repairs() TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. Authenticated Customer Estimate Decision RPC (no tracking link required)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.customer_submit_estimate_decision(
  p_repair_job_id uuid,
  p_estimate_version integer,
  p_decision text,
  p_customer_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(COALESCE(auth.jwt()->>'email', ''));
  v_job record;
  v_approval record;
  v_new_status text;
  v_clean_note text;
  v_decided_at timestamptz := now();
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthorized', 'message', 'Please sign in first.');
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('status', 'invalid_decision', 'message', 'Decision must be approved or rejected.');
  END IF;

  SELECT rj.id, rj.business_id, rj.status
    INTO v_job
    FROM public.repair_jobs rj
    INNER JOIN public.customers c
      ON c.id = rj.customer_id
     AND c.business_id = rj.business_id
   WHERE rj.id = p_repair_job_id
     AND (
       c.auth_user_id = v_uid
       OR (
         public.is_verified_email_user()
         AND v_email <> ''
         AND c.email IS NOT NULL
         AND lower(c.email) = v_email
       )
     )
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'forbidden', 'message', 'Repair record not accessible for this account.');
  END IF;

  SELECT *
    INTO v_approval
    FROM public.job_approvals
   WHERE repair_job_id = v_job.id
     AND business_id = v_job.business_id
   ORDER BY estimate_version DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'no_estimate', 'message', 'No estimate found for this repair.');
  END IF;

  IF v_approval.estimate_version <> p_estimate_version THEN
    RETURN jsonb_build_object('status', 'stale_version', 'message', 'A newer estimate version is available. Please refresh.');
  END IF;

  IF v_approval.decision <> 'pending' THEN
    RETURN jsonb_build_object('status', 'already_decided', 'message', 'Decision already recorded.');
  END IF;

  v_clean_note := NULLIF(left(trim(COALESCE(p_customer_note, '')), 500), '');

  UPDATE public.job_approvals
     SET decision = p_decision,
         customer_note = v_clean_note,
         decided_at = v_decided_at
   WHERE id = v_approval.id;

  v_new_status := CASE WHEN p_decision = 'approved' THEN 'Approved' ELSE 'Cancelled' END;

  UPDATE public.repair_jobs
     SET status = v_new_status,
         estimated_cost = v_approval.estimated_amount
   WHERE id = v_job.id
     AND business_id = v_job.business_id;

  INSERT INTO public.job_updates (
    business_id,
    repair_job_id,
    updated_by,
    updated_by_name,
    old_status,
    new_status,
    description,
    visible_to_customer,
    created_at
  )
  VALUES (
    v_job.business_id,
    v_job.id,
    v_uid,
    'Customer Account Portal',
    v_job.status,
    v_new_status,
    CASE
      WHEN p_decision = 'approved' THEN
        'Customer approved estimate v' || v_approval.estimate_version ||
        CASE WHEN v_clean_note IS NOT NULL THEN ' — "' || v_clean_note || '"' ELSE '.' END
      ELSE
        'Customer declined estimate v' || v_approval.estimate_version ||
        CASE WHEN v_clean_note IS NOT NULL THEN ' — "' || v_clean_note || '"' ELSE '.' END
    END,
    true,
    v_decided_at
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'decision', p_decision,
    'estimate_version', v_approval.estimate_version,
    'decided_at', v_decided_at,
    'new_job_status', v_new_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.customer_submit_estimate_decision(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_submit_estimate_decision(uuid, integer, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Owner-Only SQL Reports Aggregation RPC: get_business_reports
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_business_reports(
  p_business_id uuid,
  p_days integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_since timestamptz;
  v_total_jobs integer := 0;
  v_completed_jobs integer := 0;
  v_pending_jobs integer := 0;
  v_cancelled_jobs integer := 0;
  v_total_revenue numeric(12, 2) := 0;
  v_pending_amount numeric(12, 2) := 0;
  v_avg_turnaround_hours numeric(10, 1) := 0;
  v_status_counts jsonb := '[]'::jsonb;
  v_payment_methods jsonb := '[]'::jsonb;
  v_categories jsonb := '[]'::jsonb;
  v_tech_workload jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.has_business_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Owner role required to access financial reports';
  END IF;

  IF p_days IS NOT NULL AND p_days > 0 THEN
    v_since := now() - make_interval(days => p_days);
  ELSE
    v_since := NULL;
  END IF;

  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status IN ('Ready for Pickup', 'Delivered'))::integer,
    COUNT(*) FILTER (WHERE status NOT IN ('Ready for Pickup', 'Delivered', 'Cancelled'))::integer,
    COUNT(*) FILTER (WHERE status = 'Cancelled')::integer,
    COALESCE(
      ROUND(
        AVG(EXTRACT(EPOCH FROM (completed_at - received_at)) / 3600.0)
        FILTER (WHERE completed_at IS NOT NULL AND completed_at >= received_at),
        1
      ),
      0
    )
    INTO v_total_jobs, v_completed_jobs, v_pending_jobs, v_cancelled_jobs, v_avg_turnaround_hours
    FROM public.repair_jobs
   WHERE business_id = p_business_id
     AND (v_since IS NULL OR received_at >= v_since);

  SELECT COALESCE(SUM(amount), 0)
    INTO v_total_revenue
    FROM public.payments
   WHERE business_id = p_business_id
     AND status <> 'Refunded'
     AND (v_since IS NULL OR paid_at >= v_since);

  SELECT COALESCE(SUM(GREATEST(0, billable - paid)), 0)
    INTO v_pending_amount
    FROM (
      SELECT
        rj.id,
        CASE
          WHEN rj.status = 'Cancelled' THEN 0
          WHEN COALESCE(rj.final_cost, 0) > 0 THEN rj.final_cost
          ELSE COALESCE(rj.estimated_cost, 0)
        END AS billable,
        COALESCE((
          SELECT SUM(pm.amount)
          FROM public.payments pm
          WHERE pm.repair_job_id = rj.id
            AND pm.business_id = rj.business_id
            AND pm.status <> 'Refunded'
        ), 0) AS paid
      FROM public.repair_jobs rj
      WHERE rj.business_id = p_business_id
        AND rj.status <> 'Cancelled'
        AND (v_since IS NULL OR rj.received_at >= v_since)
    ) balances;

  SELECT COALESCE(jsonb_agg(s ORDER BY s.count DESC), '[]'::jsonb)
    INTO v_status_counts
    FROM (
      SELECT status, COUNT(*)::integer AS count
      FROM public.repair_jobs
      WHERE business_id = p_business_id
        AND (v_since IS NULL OR received_at >= v_since)
      GROUP BY status
    ) s;

  SELECT COALESCE(jsonb_agg(pm ORDER BY pm.amount DESC), '[]'::jsonb)
    INTO v_payment_methods
    FROM (
      SELECT method, COALESCE(SUM(amount), 0) AS amount, COUNT(*)::integer AS count
      FROM public.payments
      WHERE business_id = p_business_id
        AND status <> 'Refunded'
        AND (v_since IS NULL OR paid_at >= v_since)
      GROUP BY method
    ) pm;

  SELECT COALESCE(jsonb_agg(cat ORDER BY cat.count DESC), '[]'::jsonb)
    INTO v_categories
    FROM (
      SELECT device_type AS category, COUNT(*)::integer AS count,
             COALESCE(SUM(CASE WHEN status <> 'Cancelled' THEN COALESCE(NULLIF(final_cost, 0), estimated_cost) ELSE 0 END), 0) AS value
      FROM public.repair_jobs
      WHERE business_id = p_business_id
        AND (v_since IS NULL OR received_at >= v_since)
      GROUP BY device_type
    ) cat;

  SELECT COALESCE(jsonb_agg(tw ORDER BY tw.assigned DESC), '[]'::jsonb)
    INTO v_tech_workload
    FROM (
      SELECT
        t.id AS technician_id,
        t.name,
        t.specialization,
        COUNT(rj.id)::integer AS assigned,
        COUNT(rj.id) FILTER (WHERE rj.status NOT IN ('Ready for Pickup', 'Delivered', 'Cancelled'))::integer AS active,
        COUNT(rj.id) FILTER (WHERE rj.status = 'Waiting for Parts')::integer AS waiting_parts,
        COUNT(rj.id) FILTER (WHERE rj.status IN ('Ready for Pickup', 'Delivered'))::integer AS completed,
        COALESCE(SUM((
          SELECT SUM(pm.amount)
          FROM public.payments pm
          WHERE pm.repair_job_id = rj.id
            AND pm.business_id = p_business_id
            AND pm.status <> 'Refunded'
        )), 0) AS collected
      FROM public.technicians t
      LEFT JOIN public.repair_jobs rj
        ON rj.assigned_technician_id = t.id
       AND rj.business_id = t.business_id
       AND (v_since IS NULL OR rj.received_at >= v_since)
      WHERE t.business_id = p_business_id
      GROUP BY t.id, t.name, t.specialization
    ) tw;

  RETURN jsonb_build_object(
    'total_jobs', v_total_jobs,
    'completed_jobs', v_completed_jobs,
    'pending_jobs', v_pending_jobs,
    'cancelled_jobs', v_cancelled_jobs,
    'total_revenue', v_total_revenue,
    'pending_payments', v_pending_amount,
    'avg_turnaround_hours', v_avg_turnaround_hours,
    'status_counts', v_status_counts,
    'payment_methods', v_payment_methods,
    'categories', v_categories,
    'technician_workload', v_tech_workload
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_business_reports(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_reports(uuid, integer) TO authenticated;
