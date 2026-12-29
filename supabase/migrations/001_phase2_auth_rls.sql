-- RepairProof Phase 2: Multi-tenant Businesses, Memberships, Auth Helpers & Strict RLS
-- Run this script in your Supabase SQL Editor (or via Supabase CLI migration).
-- Security notes:
--   1. Never expose SUPABASE_SERVICE_ROLE_KEY in frontend code.
--   2. All client-supplied business_id/role values are ignored on workspace creation.
--   3. SECURITY DEFINER functions pin search_path = public, pg_temp and validate auth.uid().

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  logo_url text,
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'technician')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_business_members_user_id
  ON public.business_members (user_id);

CREATE INDEX IF NOT EXISTS idx_business_members_business_id
  ON public.business_members (business_id);

-- ---------------------------------------------------------------------------
-- 2. RLS Helper Functions (SECURITY DEFINER to prevent recursive RLS checks)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_business_member(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = target_business_id
      AND bm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_business_role(
  target_business_id uuid,
  allowed_roles text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = target_business_id
      AND bm.user_id = auth.uid()
      AND bm.role = ANY (allowed_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.is_business_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_member(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.has_business_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_business_role(uuid, text[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Row Level Security Policies
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;

-- Businesses: members can read only businesses they belong to.
DROP POLICY IF EXISTS businesses_select_member ON public.businesses;
CREATE POLICY businesses_select_member
  ON public.businesses
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(id));

-- Businesses: only verified owners can update their own workspace settings.
DROP POLICY IF EXISTS businesses_update_owner ON public.businesses;
CREATE POLICY businesses_update_owner
  ON public.businesses
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(id, ARRAY['owner']));

-- Direct client INSERT/DELETE on businesses are intentionally blocked.
-- Workspaces must be created atomically through create_business_workspace().

-- Business Members: users can see their own membership row OR any colleague in a shared business.
DROP POLICY IF EXISTS business_members_select_member ON public.business_members;
CREATE POLICY business_members_select_member
  ON public.business_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_business_member(business_id)
  );

-- Business Members: only verified owners can add members to their workspace.
DROP POLICY IF EXISTS business_members_insert_owner ON public.business_members;
CREATE POLICY business_members_insert_owner
  ON public.business_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND role IN ('owner', 'technician')
  );

-- Business Members: only verified owners can update member roles within their workspace.
DROP POLICY IF EXISTS business_members_update_owner ON public.business_members;
CREATE POLICY business_members_update_owner
  ON public.business_members
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner'])
    AND role IN ('owner', 'technician')
  );

-- Business Members: only verified owners can remove members from their workspace
-- (preventing accidental removal of the caller's own last owner record).
DROP POLICY IF EXISTS business_members_delete_owner ON public.business_members;
CREATE POLICY business_members_delete_owner
  ON public.business_members
  FOR DELETE
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    AND user_id <> auth.uid()
  );

-- ---------------------------------------------------------------------------
-- 4. Atomic Workspace Creation RPC (SECURITY DEFINER)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_business_workspace(
  p_name text,
  p_phone text DEFAULT '',
  p_email text DEFAULT '',
  p_address text DEFAULT ''
)
RETURNS public.businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_name text;
  v_base_slug text;
  v_slug text;
  v_attempt integer := 0;
  v_business public.businesses;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create a business workspace.'
      USING ERRCODE = '28000';
  END IF;

  v_clean_name := trim(COALESCE(p_name, ''));
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 120 THEN
    RAISE EXCEPTION 'Business name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  -- Check if user already owns/belongs to a workspace created via signup
  -- (idempotent safety for retried confirmation flows).
  SELECT b.*
  INTO v_business
  FROM public.businesses b
  INNER JOIN public.business_members bm ON bm.business_id = b.id
  WHERE bm.user_id = v_user_id
    AND bm.role = 'owner'
  ORDER BY bm.created_at ASC
  LIMIT 1;

  IF FOUND THEN
    RETURN v_business;
  END IF;

  v_base_slug := lower(regexp_replace(v_clean_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_base_slug := trim(BOTH '-' FROM v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'repair-shop';
  END IF;

  v_slug := v_base_slug;
  LOOP
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.businesses WHERE slug = v_slug
    );
    v_attempt := v_attempt + 1;
    v_slug := v_base_slug || '-' || substr(encode(gen_random_bytes(3), 'hex'), 1, 5);
    IF v_attempt > 10 THEN
      v_slug := v_base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
      EXIT;
    END IF;
  END LOOP;

  INSERT INTO public.businesses (name, slug, phone, email, address, currency)
  VALUES (
    v_clean_name,
    v_slug,
    trim(COALESCE(p_phone, '')),
    trim(COALESCE(p_email, '')),
    trim(COALESCE(p_address, '')),
    'INR'
  )
  RETURNING * INTO v_business;

  -- Role is strictly enforced server-side as 'owner' for auth.uid().
  INSERT INTO public.business_members (business_id, user_id, role)
  VALUES (v_business.id, v_user_id, 'owner');

  RETURN v_business;
END;
$$;

REVOKE ALL ON FUNCTION public.create_business_workspace(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business_workspace(text, text, text, text) TO authenticated;
