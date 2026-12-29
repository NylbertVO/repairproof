-- RepairProof Phase 9 (Operational Pro Upgrade):
-- Spare Parts Inventory, Job Parts Deduction RPC, Warranty Claim Linking,
-- Verified Customer Reviews & Ratings, and Updated Public Discovery RPCs.
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: 001_phase2_auth_rls.sql .. 006_phase8_nearby_shops_brands_bookings.sql.
-- Security guarantees:
--   1. Never store or expose device passwords, PINs, or unlock codes anywhere.
--   2. Zero direct anonymous SELECT/INSERT/UPDATE/DELETE grants on spare_parts or job_parts_used.
--   3. All SECURITY DEFINER RPCs pin search_path = public, pg_temp and verify authorization.
--   4. Atomic FOR UPDATE row lock prevents negative stock races in use_spare_part_on_job.
--   5. submit_job_review strictly validates SHA-256 tracking token, Delivered status, and uniqueness.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. spare_parts Inventory Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.spare_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sku text,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 140),
  category text NOT NULL
    CHECK (category IN (
      'Screen',
      'Battery',
      'Charging Port',
      'SSD/RAM',
      'Motherboard',
      'Body/Hinge',
      'Accessory',
      'Other'
    )),
  compatible_brands text[] NOT NULL DEFAULT '{}'::text[],
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  unit_cost numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  selling_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_spare_parts_business_category
  ON public.spare_parts (business_id, category);

CREATE INDEX IF NOT EXISTS idx_spare_parts_business_low_stock
  ON public.spare_parts (business_id, stock_qty, low_stock_threshold);

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_spare_parts_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_spare_parts_updated_at ON public.spare_parts;
CREATE TRIGGER trg_spare_parts_updated_at
  BEFORE UPDATE ON public.spare_parts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_spare_parts_updated_at();

-- ---------------------------------------------------------------------------
-- 2. job_parts_used Join Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.job_parts_used (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  spare_part_id uuid NOT NULL REFERENCES public.spare_parts(id) ON DELETE RESTRICT,
  qty_used integer NOT NULL CHECK (qty_used > 0),
  unit_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_parts_used_business_job
  ON public.job_parts_used (business_id, repair_job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_job_parts_used_part
  ON public.job_parts_used (spare_part_id);

-- ---------------------------------------------------------------------------
-- 3. Extend repair_jobs with Warranty Claim Linking
-- ---------------------------------------------------------------------------

ALTER TABLE public.repair_jobs
  ADD COLUMN IF NOT EXISTS is_warranty_claim boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_repair_job_id uuid REFERENCES public.repair_jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS warranty_claim_reason text;

CREATE INDEX IF NOT EXISTS idx_repair_jobs_parent_claim
  ON public.repair_jobs (parent_repair_job_id)
  WHERE parent_repair_job_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. shop_reviews Table (Verified Customer Reviews & Ratings)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.shop_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL UNIQUE REFERENCES public.repair_jobs(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback text CHECK (feedback IS NULL OR char_length(feedback) <= 1000),
  customer_display_name text NOT NULL CHECK (char_length(trim(customer_display_name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_reviews_business_created
  ON public.shop_reviews (business_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 5. Grants & Strict Row Level Security Policies
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.spare_parts TO authenticated;
REVOKE ALL ON TABLE public.spare_parts FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.job_parts_used TO authenticated;
REVOKE ALL ON TABLE public.job_parts_used FROM anon;

GRANT SELECT ON TABLE public.shop_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.shop_reviews TO authenticated;

ALTER TABLE public.spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_parts_used ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_reviews ENABLE ROW LEVEL SECURITY;

-- spare_parts: business members can read; owners can insert/update/delete.
DROP POLICY IF EXISTS spare_parts_select_member ON public.spare_parts;
CREATE POLICY spare_parts_select_member
  ON public.spare_parts
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

DROP POLICY IF EXISTS spare_parts_insert_owner ON public.spare_parts;
CREATE POLICY spare_parts_insert_owner
  ON public.spare_parts
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS spare_parts_update_owner ON public.spare_parts;
CREATE POLICY spare_parts_update_owner
  ON public.spare_parts
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS spare_parts_delete_owner ON public.spare_parts;
CREATE POLICY spare_parts_delete_owner
  ON public.spare_parts
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- job_parts_used: owners & assigned technicians can read;
-- writes are strictly owner or assigned technician via RPC (and policy enforced).
DROP POLICY IF EXISTS job_parts_used_select_authorized ON public.job_parts_used;
CREATE POLICY job_parts_used_select_authorized
  ON public.job_parts_used
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR public.is_job_assigned_to_current_user(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_parts_used_insert_authorized ON public.job_parts_used;
CREATE POLICY job_parts_used_insert_authorized
  ON public.job_parts_used
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      public.has_business_role(business_id, ARRAY['owner'])
      OR public.is_job_assigned_to_current_user(business_id, repair_job_id)
    )
    AND public.job_belongs_to_business(business_id, repair_job_id)
  );

DROP POLICY IF EXISTS job_parts_used_delete_owner ON public.job_parts_used;
CREATE POLICY job_parts_used_delete_owner
  ON public.job_parts_used
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- shop_reviews: public read only for publicly listed businesses (or own business members).
DROP POLICY IF EXISTS shop_reviews_select_public_or_member ON public.shop_reviews;
CREATE POLICY shop_reviews_select_public_or_member
  ON public.shop_reviews
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = shop_reviews.business_id
        AND b.is_listed_publicly = true
    )
    OR (
      auth.uid() IS NOT NULL
      AND public.is_business_member(shop_reviews.business_id)
    )
  );

-- Owners cannot fabricate arbitrary reviews; inserts go through submit_job_review RPC.
DROP POLICY IF EXISTS shop_reviews_delete_owner ON public.shop_reviews;
CREATE POLICY shop_reviews_delete_owner
  ON public.shop_reviews
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- ---------------------------------------------------------------------------
-- 6. Atomic SECURITY DEFINER RPC: use_spare_part_on_job
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.use_spare_part_on_job(
  p_business_id uuid,
  p_job_id uuid,
  p_part_id uuid,
  p_qty integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_part public.spare_parts;
  v_usage public.job_parts_used;
  v_new_stock integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
  END IF;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity used must be greater than zero.' USING ERRCODE = '22023';
  END IF;

  IF NOT (
    public.has_business_role(p_business_id, ARRAY['owner'])
    OR public.is_job_assigned_to_current_user(p_business_id, p_job_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: only the owner or assigned technician can attach parts to this job.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.job_belongs_to_business(p_business_id, p_job_id) THEN
    RAISE EXCEPTION 'Repair job not found in this business.' USING ERRCODE = 'P0002';
  END IF;

  -- Lock the spare part row to guarantee atomic stock decrement.
  SELECT *
    INTO v_part
    FROM public.spare_parts
   WHERE id = p_part_id
     AND business_id = p_business_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Spare part not found in inventory.' USING ERRCODE = 'P0002';
  END IF;

  IF v_part.stock_qty < p_qty THEN
    RAISE EXCEPTION 'Insufficient stock for %. Available: %, requested: %.',
      v_part.name, v_part.stock_qty, p_qty
      USING ERRCODE = '22023';
  END IF;

  v_new_stock := v_part.stock_qty - p_qty;

  UPDATE public.spare_parts
     SET stock_qty = v_new_stock,
         updated_at = now()
   WHERE id = v_part.id;

  INSERT INTO public.job_parts_used (
    business_id,
    repair_job_id,
    spare_part_id,
    qty_used,
    unit_price
  )
  VALUES (
    p_business_id,
    p_job_id,
    v_part.id,
    p_qty,
    v_part.selling_price
  )
  RETURNING * INTO v_usage;

  RETURN jsonb_build_object(
    'usage_id', v_usage.id,
    'spare_part_id', v_part.id,
    'part_name', v_part.name,
    'sku', v_part.sku,
    'category', v_part.category,
    'qty_used', v_usage.qty_used,
    'unit_price', v_usage.unit_price,
    'remaining_stock', v_new_stock,
    'low_stock_threshold', v_part.low_stock_threshold,
    'is_low_stock', (v_new_stock <= v_part.low_stock_threshold),
    'created_at', v_usage.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.use_spare_part_on_job(uuid, uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_spare_part_on_job(uuid, uuid, uuid, integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Public SECURITY DEFINER RPC: submit_job_review
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.submit_job_review(
  p_token text,
  p_rating integer,
  p_feedback text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hash text;
  v_token record;
  v_job record;
  v_customer_name text;
  v_display_name text;
  v_clean_feedback text;
  v_review public.shop_reviews;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RETURN jsonb_build_object('status', 'invalid', 'message', 'Tracking link is invalid.');
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RETURN jsonb_build_object('status', 'invalid_rating', 'message', 'Rating must be between 1 and 5 stars.');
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

  SELECT id, business_id, customer_id, status
    INTO v_job
    FROM public.repair_jobs
   WHERE id = v_token.repair_job_id
     AND business_id = v_token.business_id
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid', 'message', 'Repair record not found.');
  END IF;

  IF v_job.status <> 'Delivered' THEN
    RETURN jsonb_build_object('status', 'not_delivered', 'message', 'Reviews can be submitted once the repair is marked Delivered.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.shop_reviews WHERE repair_job_id = v_job.id
  ) THEN
    RETURN jsonb_build_object('status', 'already_reviewed', 'message', 'A verified review has already been submitted for this repair.');
  END IF;

  SELECT name INTO v_customer_name
    FROM public.customers
   WHERE id = v_job.customer_id
     AND business_id = v_job.business_id
   LIMIT 1;

  -- Privacy-safe display name (e.g., "Aarav S.")
  v_display_name := CASE
    WHEN v_customer_name IS NULL OR trim(v_customer_name) = '' THEN 'Verified Customer'
    WHEN position(' ' IN trim(v_customer_name)) > 0 THEN
      split_part(trim(v_customer_name), ' ', 1) || ' ' || upper(left(split_part(trim(v_customer_name), ' ', 2), 1)) || '.'
    ELSE left(trim(v_customer_name), 40)
  END;

  v_clean_feedback := NULLIF(left(trim(COALESCE(p_feedback, '')), 1000), '');

  INSERT INTO public.shop_reviews (
    business_id,
    repair_job_id,
    rating,
    feedback,
    customer_display_name
  )
  VALUES (
    v_job.business_id,
    v_job.id,
    p_rating,
    v_clean_feedback,
    v_display_name
  )
  RETURNING * INTO v_review;

  RETURN jsonb_build_object(
    'status', 'ok',
    'review', jsonb_build_object(
      'id', v_review.id,
      'rating', v_review.rating,
      'feedback', v_review.feedback,
      'customer_display_name', v_review.customer_display_name,
      'created_at', v_review.created_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_job_review(text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_job_review(text, integer, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Update Public Shop Discovery RPCs to include avg_rating & review_count
--    (DROP first because RETURNS TABLE signature changed)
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
      COALESCE(sr.review_count, 0)::integer AS review_count
    FROM public.businesses b
    LEFT JOIN shop_ratings sr ON sr.business_id = b.id
    WHERE b.is_listed_publicly = true
      AND b.latitude IS NOT NULL
      AND b.longitude IS NOT NULL
      AND p_lat IS NOT NULL
      AND p_lng IS NOT NULL
      AND p_lat BETWEEN -90 AND 90
      AND p_lng BETWEEN -180 AND 180
  )
  SELECT sd.*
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
  ORDER BY sd.distance_km ASC, sd.avg_rating DESC, sd.name ASC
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
  ORDER BY COALESCE(sr.avg_rating, 0) DESC, b.name ASC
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
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_shop_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_shop_detail(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 9. Update get_tracking_portal_data to include existing review & claim flag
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
  v_review jsonb;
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
    created_at,
    is_warranty_claim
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

  SELECT to_jsonb(r)
    INTO v_review
    FROM (
      SELECT
        id,
        rating,
        feedback,
        customer_display_name,
        created_at
      FROM public.shop_reviews
      WHERE repair_job_id = v_token.repair_job_id
        AND business_id = v_token.business_id
      LIMIT 1
    ) r;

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
      'created_at', v_job.created_at,
      'is_warranty_claim', COALESCE(v_job.is_warranty_claim, false)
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
    'warranty', v_warranty,
    'review', v_review
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_tracking_portal_data(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_tracking_portal_data(text) TO anon, authenticated;
