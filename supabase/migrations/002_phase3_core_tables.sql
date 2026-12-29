-- RepairProof Phase 3: Core Workspace Tables, Atomic Repair Numbering & Strict RLS
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: Run 001_phase2_auth_rls.sql first (businesses, business_members, helper functions).
-- Security notes:
--   1. Never use or expose SUPABASE_SERVICE_ROLE_KEY in frontend code.
--   2. Every table enforces strict multi-tenant Row Level Security (RLS).
--   3. SECURITY DEFINER functions pin search_path = public, pg_temp and validate auth.uid().
--   4. No device passwords, screen PINs, unlock patterns, or passcodes are stored anywhere.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  phone text NOT NULL CHECK (char_length(trim(phone)) BETWEEN 5 AND 30),
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_business_id
  ON public.customers (business_id);

CREATE INDEX IF NOT EXISTS idx_customers_business_phone
  ON public.customers (business_id, phone);

CREATE TABLE IF NOT EXISTS public.technicians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  specialization text NOT NULL DEFAULT 'General Device Diagnostics',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_technicians_business_id
  ON public.technicians (business_id);

CREATE INDEX IF NOT EXISTS idx_technicians_user_id
  ON public.technicians (user_id);

-- Atomic per-business yearly counter for collision-free RP-YYYY-XXXX IDs
CREATE TABLE IF NOT EXISTS public.business_repair_counters (
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  year integer NOT NULL,
  last_seq integer NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, year)
);

CREATE TABLE IF NOT EXISTS public.repair_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  assigned_technician_id uuid REFERENCES public.technicians(id) ON DELETE SET NULL,
  repair_number text NOT NULL,
  device_type text NOT NULL DEFAULT 'Smartphone'
    CHECK (device_type IN ('Smartphone', 'Laptop')),
  device_name text NOT NULL CHECK (char_length(trim(device_name)) BETWEEN 1 AND 160),
  brand text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT '',
  serial_number text NOT NULL DEFAULT '',
  reported_issue text NOT NULL DEFAULT '',
  physical_condition text NOT NULL DEFAULT '',
  accessories_received text[] NOT NULL DEFAULT ARRAY[]::text[],
  diagnosis text NOT NULL DEFAULT '',
  estimated_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
  final_cost numeric(12, 2) CHECK (final_cost IS NULL OR final_cost >= 0),
  status text NOT NULL DEFAULT 'Received'
    CHECK (status IN (
      'Received',
      'Inspection Pending',
      'Diagnosed',
      'Estimate Sent',
      'Awaiting Approval',
      'Approved',
      'In Progress',
      'Waiting for Parts',
      'Quality Check',
      'Ready for Pickup',
      'Delivered',
      'Cancelled'
    )),
  priority text NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  received_at timestamptz NOT NULL DEFAULT now(),
  expected_completion_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, repair_number)
);

CREATE INDEX IF NOT EXISTS idx_repair_jobs_business_id
  ON public.repair_jobs (business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repair_jobs_customer_id
  ON public.repair_jobs (customer_id);

CREATE INDEX IF NOT EXISTS idx_repair_jobs_technician_id
  ON public.repair_jobs (assigned_technician_id);

CREATE INDEX IF NOT EXISTS idx_repair_jobs_status
  ON public.repair_jobs (business_id, status);

CREATE TABLE IF NOT EXISTS public.job_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by_name text NOT NULL DEFAULT 'Staff',
  old_status text,
  new_status text NOT NULL
    CHECK (new_status IN (
      'Received',
      'Inspection Pending',
      'Diagnosed',
      'Estimate Sent',
      'Awaiting Approval',
      'Approved',
      'In Progress',
      'Waiting for Parts',
      'Quality Check',
      'Ready for Pickup',
      'Delivered',
      'Cancelled'
    )),
  description text NOT NULL DEFAULT '',
  visible_to_customer boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_updates_job_id
  ON public.job_updates (repair_job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_updates_business_id
  ON public.job_updates (business_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 2. Helper Functions (SECURITY DEFINER, pinned search_path)
-- ---------------------------------------------------------------------------

-- Check whether auth.uid() is linked to a given technician row inside a business
CREATE OR REPLACE FUNCTION public.is_assigned_technician(
  target_business_id uuid,
  target_technician_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT target_technician_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.technicians t
    WHERE t.id = target_technician_id
      AND t.business_id = target_business_id
      AND t.user_id = auth.uid()
      AND t.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_assigned_technician(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assigned_technician(uuid, uuid) TO authenticated;

-- Check whether auth.uid() can access a specific repair job
CREATE OR REPLACE FUNCTION public.can_access_repair_job(
  target_business_id uuid,
  target_job_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    public.has_business_role(target_business_id, ARRAY['owner'])
    OR EXISTS (
      SELECT 1
      FROM public.repair_jobs rj
      LEFT JOIN public.technicians t
        ON t.id = rj.assigned_technician_id
       AND t.business_id = rj.business_id
      WHERE rj.id = target_job_id
        AND rj.business_id = target_business_id
        AND public.is_business_member(target_business_id)
        AND (rj.assigned_technician_id IS NULL OR t.user_id = auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.can_access_repair_job(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_repair_job(uuid, uuid) TO authenticated;

-- Collision-free per-business repair ID generator (e.g. RP-2026-0001)
CREATE OR REPLACE FUNCTION public.generate_repair_number(p_business_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_year integer := EXTRACT(YEAR FROM now())::integer;
  v_seq integer;
BEGIN
  -- When called directly over RPC by a signed-in client, enforce membership.
  IF auth.uid() IS NOT NULL AND NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Forbidden: caller is not a member of this business workspace.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.business_repair_counters (business_id, year, last_seq)
  VALUES (p_business_id, v_year, 1)
  ON CONFLICT (business_id, year)
  DO UPDATE SET last_seq = public.business_repair_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN 'RP-' || v_year::text || '-' || lpad(v_seq::text, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.generate_repair_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_repair_number(uuid) TO authenticated;

-- Auto-assign repair_number on INSERT if omitted
CREATE OR REPLACE FUNCTION public.trg_set_repair_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.repair_number IS NULL OR trim(NEW.repair_number) = '' THEN
    NEW.repair_number := public.generate_repair_number(NEW.business_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_repair_number_before_insert ON public.repair_jobs;
CREATE TRIGGER set_repair_number_before_insert
  BEFORE INSERT ON public.repair_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_repair_number();

-- Atomic status-transition RPC: updates repair_jobs AND inserts job_updates in one transaction
CREATE OR REPLACE FUNCTION public.transition_repair_job_status(
  p_job_id uuid,
  p_new_status text,
  p_description text DEFAULT '',
  p_updated_by_name text DEFAULT 'Staff',
  p_visible_to_customer boolean DEFAULT true
)
RETURNS public.repair_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_job public.repair_jobs;
  v_old_status text;
  v_completed_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_job
  FROM public.repair_jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repair job not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.can_access_repair_job(v_job.business_id, v_job.id) THEN
    RAISE EXCEPTION 'Forbidden: you do not have permission to update this job.'
      USING ERRCODE = '42501';
  END IF;

  v_old_status := v_job.status;
  v_completed_at := CASE
    WHEN p_new_status IN ('Ready for Pickup', 'Delivered') AND v_job.completed_at IS NULL THEN now()
    ELSE v_job.completed_at
  END;

  UPDATE public.repair_jobs
  SET
    status = p_new_status,
    completed_at = v_completed_at
  WHERE id = p_job_id
  RETURNING * INTO v_job;

  INSERT INTO public.job_updates (
    business_id,
    repair_job_id,
    updated_by,
    updated_by_name,
    old_status,
    new_status,
    description,
    visible_to_customer
  )
  VALUES (
    v_job.business_id,
    v_job.id,
    v_user_id,
    COALESCE(NULLIF(trim(p_updated_by_name), ''), 'Staff'),
    v_old_status,
    p_new_status,
    COALESCE(NULLIF(trim(p_description), ''), 'Status updated to ' || p_new_status || '.'),
    COALESCE(p_visible_to_customer, true)
  );

  RETURN v_job;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_repair_job_status(uuid, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_repair_job_status(uuid, text, text, text, boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Row Level Security Policies
-- ---------------------------------------------------------------------------

ALTER TABLE public.business_repair_counters ENABLE ROW LEVEL SECURITY;
-- No direct client policies on business_repair_counters; accessed solely via RPC/trigger.

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_updates ENABLE ROW LEVEL SECURITY;

-- CUSTOMERS --
DROP POLICY IF EXISTS customers_select_member ON public.customers;
CREATE POLICY customers_select_member
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

DROP POLICY IF EXISTS customers_insert_member ON public.customers;
CREATE POLICY customers_insert_member
  ON public.customers
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_business_member(business_id));

DROP POLICY IF EXISTS customers_update_member ON public.customers;
CREATE POLICY customers_update_member
  ON public.customers
  FOR UPDATE
  TO authenticated
  USING (public.is_business_member(business_id))
  WITH CHECK (public.is_business_member(business_id));

DROP POLICY IF EXISTS customers_delete_owner ON public.customers;
CREATE POLICY customers_delete_owner
  ON public.customers
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- TECHNICIANS --
DROP POLICY IF EXISTS technicians_select_member ON public.technicians;
CREATE POLICY technicians_select_member
  ON public.technicians
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

DROP POLICY IF EXISTS technicians_insert_owner ON public.technicians;
CREATE POLICY technicians_insert_owner
  ON public.technicians
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS technicians_update_owner ON public.technicians;
CREATE POLICY technicians_update_owner
  ON public.technicians
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS technicians_delete_owner ON public.technicians;
CREATE POLICY technicians_delete_owner
  ON public.technicians
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- REPAIR JOBS --
DROP POLICY IF EXISTS repair_jobs_select_authorized ON public.repair_jobs;
CREATE POLICY repair_jobs_select_authorized
  ON public.repair_jobs
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR (
      public.is_business_member(business_id)
      AND (
        assigned_technician_id IS NULL
        OR public.is_assigned_technician(business_id, assigned_technician_id)
      )
    )
  );

DROP POLICY IF EXISTS repair_jobs_insert_member ON public.repair_jobs;
CREATE POLICY repair_jobs_insert_member
  ON public.repair_jobs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_business_member(business_id));

DROP POLICY IF EXISTS repair_jobs_update_authorized ON public.repair_jobs;
CREATE POLICY repair_jobs_update_authorized
  ON public.repair_jobs
  FOR UPDATE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_assigned_technician(business_id, assigned_technician_id)
  )
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_assigned_technician(business_id, assigned_technician_id)
  );

DROP POLICY IF EXISTS repair_jobs_delete_owner ON public.repair_jobs;
CREATE POLICY repair_jobs_delete_owner
  ON public.repair_jobs
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- JOB UPDATES --
DROP POLICY IF EXISTS job_updates_select_authorized ON public.job_updates;
CREATE POLICY job_updates_select_authorized
  ON public.job_updates
  FOR SELECT
  TO authenticated
  USING (public.can_access_repair_job(business_id, repair_job_id));

DROP POLICY IF EXISTS job_updates_insert_authorized ON public.job_updates;
CREATE POLICY job_updates_insert_authorized
  ON public.job_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_access_repair_job(business_id, repair_job_id)
    AND (updated_by IS NULL OR updated_by = auth.uid())
  );
