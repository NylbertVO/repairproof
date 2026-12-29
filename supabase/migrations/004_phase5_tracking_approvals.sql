-- RepairProof Phase 5: Secure Public Tracking Tokens & Versioned Estimate Approvals
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: Run 001_phase2_auth_rls.sql, 002_phase3_core_tables.sql, and 003_phase4_evidence_storage.sql first.
-- Security architecture:
--   1. Raw tracking tokens are NEVER stored in the database; only SHA-256 hex digests (token_hash) are persisted.
--   2. Zero direct anonymous SELECT/INSERT/UPDATE/DELETE grants on repair_jobs, customers, job_photos,
--      job_tracking_tokens, or job_approvals.
--   3. Public tracking reads and estimate decisions go exclusively through SECURITY DEFINER RPCs
--      with pinned search_path = public, pg_temp.
--   4. Evidence photos remain inside the private 'repair-evidence' bucket and are served via
--      the get-public-evidence-urls Edge Function with short-lived signed URLs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. job_tracking_tokens Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_tracking_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_tracking_tokens_business_job
  ON public.job_tracking_tokens (business_id, repair_job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_tracking_tokens_active
  ON public.job_tracking_tokens (repair_job_id, expires_at)
  WHERE revoked_at IS NULL;

-- ---------------------------------------------------------------------------
-- 2. job_approvals Table (Versioned Estimates)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  estimate_version integer NOT NULL CHECK (estimate_version >= 1),
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(line_items) = 'array'),
  estimated_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_amount >= 0),
  decision text NOT NULL DEFAULT 'pending'
    CHECK (decision IN ('pending', 'approved', 'rejected')),
  customer_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_job_approvals_job_version UNIQUE (repair_job_id, estimate_version)
);

CREATE INDEX IF NOT EXISTS idx_job_approvals_business_job_version
  ON public.job_approvals (business_id, repair_job_id, estimate_version DESC);

-- ---------------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------------

ALTER TABLE public.job_tracking_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_approvals ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct anonymous table access
REVOKE ALL ON TABLE public.job_tracking_tokens FROM anon;
REVOKE ALL ON TABLE public.job_approvals FROM anon;

-- job_tracking_tokens: Owners manage tracking tokens strictly within their business.
DROP POLICY IF EXISTS job_tracking_tokens_select_owner ON public.job_tracking_tokens;
CREATE POLICY job_tracking_tokens_select_owner
  ON public.job_tracking_tokens
  FOR SELECT
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS job_tracking_tokens_insert_owner ON public.job_tracking_tokens;
CREATE POLICY job_tracking_tokens_insert_owner
  ON public.job_tracking_tokens
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
    AND (created_by IS NULL OR created_by = auth.uid())
  );

DROP POLICY IF EXISTS job_tracking_tokens_update_owner ON public.job_tracking_tokens;
CREATE POLICY job_tracking_tokens_update_owner
  ON public.job_tracking_tokens
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_tracking_tokens_delete_owner ON public.job_tracking_tokens;
CREATE POLICY job_tracking_tokens_delete_owner
  ON public.job_tracking_tokens
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- job_approvals: Owners manage estimate versions; technicians can view ONLY for assigned jobs.
DROP POLICY IF EXISTS job_approvals_select_authorized ON public.job_approvals;
CREATE POLICY job_approvals_select_authorized
  ON public.job_approvals
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_job_assigned_to_current_user(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_approvals_insert_owner ON public.job_approvals;
CREATE POLICY job_approvals_insert_owner
  ON public.job_approvals
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_approvals_update_owner ON public.job_approvals;
CREATE POLICY job_approvals_update_owner
  ON public.job_approvals
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_approvals_delete_owner ON public.job_approvals;
CREATE POLICY job_approvals_delete_owner
  ON public.job_approvals
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- ---------------------------------------------------------------------------
-- 4. Public SECURITY DEFINER RPC: get_tracking_portal_data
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
  v_latest_approval jsonb;
  v_updates jsonb;
  v_photos jsonb;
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
    repair_number,
    device_type,
    device_name,
    brand,
    model,
    reported_issue,
    accessories_received,
    status,
    estimated_cost,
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

  SELECT name, phone, logo_url, address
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

  -- Notice: never expose storage_path or internal uploader info directly.
  -- Signed image URLs are retrieved via the get-public-evidence-urls Edge Function.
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

  RETURN jsonb_build_object(
    'status', 'ok',
    'expires_at', v_token.expires_at,
    'business', jsonb_build_object(
      'name', COALESCE(v_business.name, 'RepairProof Service Center'),
      'phone', COALESCE(v_business.phone, ''),
      'logo_url', v_business.logo_url,
      'address', COALESCE(v_business.address, '')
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
      'expected_completion_at', v_job.expected_completion_at,
      'created_at', v_job.created_at
    ),
    'latest_approval', v_latest_approval,
    'updates', v_updates,
    'photos', v_photos
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_tracking_portal_data(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_tracking_portal_data(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Public SECURITY DEFINER RPC: submit_estimate_decision
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.submit_estimate_decision(
  p_token text,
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
  v_hash text;
  v_token record;
  v_approval record;
  v_old_status text;
  v_new_status text;
  v_clean_note text;
  v_decided_at timestamptz := now();
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN jsonb_build_object('status', 'invalid', 'message', 'Tracking link is invalid.');
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('status', 'invalid_decision', 'message', 'Decision must be approved or rejected.');
  END IF;

  v_hash := encode(digest(trim(p_token), 'sha256'), 'hex');

  SELECT id, business_id, repair_job_id, expires_at, revoked_at
    INTO v_token
    FROM public.job_tracking_tokens
   WHERE token_hash = v_hash
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid', 'message', 'Tracking link is invalid.');
  END IF;

  IF v_token.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'revoked', 'message', 'Tracking link has been revoked.');
  END IF;

  IF v_token.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'expired', 'message', 'Tracking link has expired.');
  END IF;

  -- Lock the latest estimate version row to prevent race conditions or stale approvals.
  SELECT *
    INTO v_approval
    FROM public.job_approvals
   WHERE repair_job_id = v_token.repair_job_id
     AND business_id = v_token.business_id
   ORDER BY estimate_version DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'no_estimate', 'message', 'No pending estimate exists for this repair.');
  END IF;

  IF v_approval.estimate_version <> p_estimate_version THEN
    RETURN jsonb_build_object('status', 'stale_version', 'message', 'A newer estimate version has been issued. Please refresh.');
  END IF;

  IF v_approval.decision <> 'pending' THEN
    RETURN jsonb_build_object('status', 'already_decided', 'message', 'This estimate version already has a recorded decision.');
  END IF;

  v_clean_note := NULLIF(left(trim(COALESCE(p_customer_note, '')), 500), '');

  UPDATE public.job_approvals
     SET decision = p_decision,
         customer_note = v_clean_note,
         decided_at = v_decided_at
   WHERE id = v_approval.id;

  SELECT status INTO v_old_status
    FROM public.repair_jobs
   WHERE id = v_token.repair_job_id
     AND business_id = v_token.business_id;

  v_new_status := CASE WHEN p_decision = 'approved' THEN 'Approved' ELSE 'Cancelled' END;

  UPDATE public.repair_jobs
     SET status = v_new_status,
         estimated_cost = v_approval.estimated_amount
   WHERE id = v_token.repair_job_id
     AND business_id = v_token.business_id;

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
    v_token.business_id,
    v_token.repair_job_id,
    NULL,
    'Customer Tracking Portal',
    v_old_status,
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

REVOKE ALL ON FUNCTION public.submit_estimate_decision(text, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_estimate_decision(text, integer, text, text) TO anon, authenticated;
