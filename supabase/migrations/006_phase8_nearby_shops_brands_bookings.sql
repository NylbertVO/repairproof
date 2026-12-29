-- RepairProof Phase 8:
-- Nearest Repair Shop Discovery, Pre-seeded Smartphone & Laptop Brand Catalog,
-- Owner Brand Selection, and Customer Self-Service Drop-Off Booking.
-- Idempotent migration — safe to run repeatedly in Supabase SQL Editor or via CLI.
-- Prerequisites: 001_phase2_auth_rls.sql .. 005_phase6_receipts_warranties_location_customer_portal.sql.
-- Security guarantees:
--   1. Never store or expose device passwords, PINs, or unlock codes anywhere.
--   2. Never expose private owner emails, GST/UPI/financial fields, or customer records via discovery RPCs.
--   3. All SECURITY DEFINER functions pin search_path = public, pg_temp and validate caller permissions.
--   4. Public booking creation validates listed shop status and forces initial status = 'Pending'.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Extend businesses with public listing toggle
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS is_listed_publicly boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_businesses_public_coords
  ON public.businesses (is_listed_publicly, latitude, longitude)
  WHERE is_listed_publicly = true AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Master Brands Catalog (pre-seeded Indian smartphone & laptop market)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  category text NOT NULL CHECK (category IN ('smartphone', 'laptop', 'both')),
  logo_slug text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_brands_category_active
  ON public.brands (category, is_active);

-- Deduplicated seed: brands making both smartphones & laptops use category = 'both'.
INSERT INTO public.brands (name, category, logo_slug, is_active) VALUES
  -- Both Smartphone & Laptop
  ('Apple', 'both', 'apple', true),
  ('Samsung', 'both', 'samsung', true),
  ('Xiaomi', 'both', 'xiaomi', true),
  ('ASUS', 'both', 'asus', true),
  ('Lenovo', 'both', 'lenovo', true),
  ('Huawei', 'both', 'huawei', true),
  ('Honor', 'both', 'honor', true),
  ('Infinix', 'both', 'infinix', true),
  ('realme', 'both', 'realme', true),

  -- Smartphones Only
  ('OnePlus', 'smartphone', 'oneplus', true),
  ('Redmi', 'smartphone', 'redmi', true),
  ('POCO', 'smartphone', 'poco', true),
  ('vivo', 'smartphone', 'vivo', true),
  ('iQOO', 'smartphone', 'iqoo', true),
  ('OPPO', 'smartphone', 'oppo', true),
  ('Motorola', 'smartphone', 'motorola', true),
  ('Google Pixel', 'smartphone', 'google-pixel', true),
  ('Nothing', 'smartphone', 'nothing', true),
  ('Nokia', 'smartphone', 'nokia', true),
  ('Tecno', 'smartphone', 'tecno', true),
  ('Sony', 'smartphone', 'sony', true),
  ('Lava', 'smartphone', 'lava', true),
  ('Micromax', 'smartphone', 'micromax', true),
  ('HTC', 'smartphone', 'htc', true),

  -- Laptops Only
  ('Dell', 'laptop', 'dell', true),
  ('HP', 'laptop', 'hp', true),
  ('Acer', 'laptop', 'acer', true),
  ('MSI', 'laptop', 'msi', true),
  ('Microsoft Surface', 'laptop', 'microsoft-surface', true),
  ('LG Gram', 'laptop', 'lg-gram', true),
  ('Razer', 'laptop', 'razer', true),
  ('Gigabyte', 'laptop', 'gigabyte', true),
  ('Chuwi', 'laptop', 'chuwi', true),
  ('Avita', 'laptop', 'avita', true),
  ('Vaio', 'laptop', 'vaio', true),
  ('Toshiba', 'laptop', 'toshiba', true),
  ('Fujitsu', 'laptop', 'fujitsu', true),
  ('Panasonic', 'laptop', 'panasonic', true),
  ('Alienware', 'laptop', 'alienware', true)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. business_brands Join Table
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.business_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, brand_id)
);

CREATE INDEX IF NOT EXISTS idx_business_brands_business_id
  ON public.business_brands (business_id);

CREATE INDEX IF NOT EXISTS idx_business_brands_brand_id
  ON public.business_brands (brand_id);

-- ---------------------------------------------------------------------------
-- 4. repair_bookings Table (Customer Self-Service Drop-Off Requests)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.repair_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) BETWEEN 2 AND 120),
  customer_phone text NOT NULL CHECK (char_length(trim(customer_phone)) BETWEEN 7 AND 30),
  customer_email text,
  device_type text NOT NULL CHECK (device_type IN ('smartphone', 'laptop')),
  brand_name text NOT NULL CHECK (char_length(trim(brand_name)) BETWEEN 1 AND 80),
  model text NOT NULL CHECK (char_length(trim(model)) BETWEEN 1 AND 120),
  reported_issue text NOT NULL CHECK (char_length(trim(reported_issue)) BETWEEN 3 AND 1000),
  preferred_dropoff_date date NOT NULL,
  preferred_dropoff_slot text NOT NULL CHECK (char_length(trim(preferred_dropoff_slot)) BETWEEN 3 AND 60),
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Confirmed', 'Checked In', 'Cancelled')),
  converted_repair_job_id uuid REFERENCES public.repair_jobs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_repair_bookings_business_status
  ON public.repair_bookings (business_id, status, preferred_dropoff_date ASC);

CREATE INDEX IF NOT EXISTS idx_repair_bookings_customer_user
  ON public.repair_bookings (customer_user_id, created_at DESC)
  WHERE customer_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repair_bookings_customer_email_lower
  ON public.repair_bookings (lower(customer_email))
  WHERE customer_email IS NOT NULL AND customer_email <> '';

-- ---------------------------------------------------------------------------
-- 5. Grants & Strict Row Level Security Policies
-- ---------------------------------------------------------------------------

GRANT SELECT ON TABLE public.brands TO anon, authenticated;
GRANT SELECT ON TABLE public.business_brands TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.business_brands TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.repair_bookings TO authenticated;
REVOKE ALL ON TABLE public.repair_bookings FROM anon;

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_bookings ENABLE ROW LEVEL SECURITY;

-- brands: public read-only catalog
DROP POLICY IF EXISTS brands_select_public ON public.brands;
CREATE POLICY brands_select_public
  ON public.brands
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- business_brands: public can read supported brands ONLY for publicly listed shops
-- (and authenticated members can read their own shop's brands even when unlisted).
DROP POLICY IF EXISTS business_brands_select_public_or_member ON public.business_brands;
CREATE POLICY business_brands_select_public_or_member
  ON public.business_brands
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_brands.business_id
        AND b.is_listed_publicly = true
    )
    OR (
      auth.uid() IS NOT NULL
      AND public.is_business_member(business_brands.business_id)
    )
  );

DROP POLICY IF EXISTS business_brands_insert_owner ON public.business_brands;
CREATE POLICY business_brands_insert_owner
  ON public.business_brands
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

DROP POLICY IF EXISTS business_brands_delete_owner ON public.business_brands;
CREATE POLICY business_brands_delete_owner
  ON public.business_brands
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']));

-- repair_bookings: owners view/update their shop's bookings;
-- customers view strictly their own bookings (by auth.uid() or verified email).
DROP POLICY IF EXISTS repair_bookings_select_owner_or_customer ON public.repair_bookings;
CREATE POLICY repair_bookings_select_owner_or_customer
  ON public.repair_bookings
  FOR SELECT
  TO authenticated
  USING (
    public.has_business_role(business_id, ARRAY['owner'])
    OR customer_user_id = auth.uid()
    OR (
      public.is_verified_email_user()
      AND customer_email IS NOT NULL
      AND customer_email <> ''
      AND lower(customer_email) = lower(COALESCE(auth.jwt()->>'email', ''))
    )
  );

-- Authenticated customers can insert their own booking only as 'Pending' for a listed shop.
DROP POLICY IF EXISTS repair_bookings_insert_authenticated ON public.repair_bookings;
CREATE POLICY repair_bookings_insert_authenticated
  ON public.repair_bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'Pending'
    AND converted_repair_job_id IS NULL
    AND (customer_user_id IS NULL OR customer_user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = repair_bookings.business_id
        AND b.is_listed_publicly = true
    )
  );

DROP POLICY IF EXISTS repair_bookings_update_owner ON public.repair_bookings;
CREATE POLICY repair_bookings_update_owner
  ON public.repair_bookings
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner']));

-- ---------------------------------------------------------------------------
-- 6. Safe Public Discovery RPC: find_nearby_repair_shops (Haversine formula)
-- ---------------------------------------------------------------------------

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
  supported_brands jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH shop_distances AS (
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
      ), '[]'::jsonb) AS supported_brands
    FROM public.businesses b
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
  ORDER BY sd.distance_km ASC, sd.name ASC
  LIMIT 60;
$$;

REVOKE ALL ON FUNCTION public.find_nearby_repair_shops(double precision, double precision, double precision, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_nearby_repair_shops(double precision, double precision, double precision, text, text) TO anon, authenticated;

-- Companion safe search RPC for manual City/Pincode/Shop Name lookup (no private fields exposed)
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
  supported_brands jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
    ), '[]'::jsonb) AS supported_brands
  FROM public.businesses b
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
  ORDER BY b.name ASC
  LIMIT 60;
$$;

REVOKE ALL ON FUNCTION public.search_public_repair_shops(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_public_repair_shops(text, text, text) TO anon, authenticated;

-- Public single-shop profile helper for /shops/:shopId/book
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
-- 7. Safe Self-Service Booking RPC (supports guest & signed-in customers)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_repair_booking(
  p_business_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_device_type text,
  p_brand_name text,
  p_model text,
  p_reported_issue text,
  p_preferred_dropoff_date date,
  p_preferred_dropoff_slot text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_business record;
  v_booking public.repair_bookings;
  v_clean_device text := lower(trim(COALESCE(p_device_type, '')));
  v_clean_name text := trim(COALESCE(p_customer_name, ''));
  v_clean_phone text := trim(COALESCE(p_customer_phone, ''));
  v_clean_email text := NULLIF(lower(trim(COALESCE(p_customer_email, ''))), '');
  v_clean_brand text := trim(COALESCE(p_brand_name, ''));
  v_clean_model text := trim(COALESCE(p_model, ''));
  v_clean_issue text := trim(COALESCE(p_reported_issue, ''));
  v_clean_slot text := trim(COALESCE(p_preferred_dropoff_slot, ''));
BEGIN
  IF v_clean_device NOT IN ('smartphone', 'laptop') THEN
    RAISE EXCEPTION 'Device type must be smartphone or laptop.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 120 THEN
    RAISE EXCEPTION 'Please enter a valid customer name.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_phone) < 7 OR char_length(v_clean_phone) > 30 THEN
    RAISE EXCEPTION 'Please enter a valid contact phone number.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_brand) < 1 OR char_length(v_clean_model) < 1 THEN
    RAISE EXCEPTION 'Device brand and model are required.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_issue) < 3 THEN
    RAISE EXCEPTION 'Please describe the issue briefly.' USING ERRCODE = '22023';
  END IF;

  IF p_preferred_dropoff_date IS NULL OR p_preferred_dropoff_date < current_date THEN
    RAISE EXCEPTION 'Preferred drop-off date must be today or in the future.' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_slot) < 3 THEN
    RAISE EXCEPTION 'Please select a preferred drop-off slot.' USING ERRCODE = '22023';
  END IF;

  SELECT id, name, phone, address_line, address, city, state, pincode, latitude, longitude, google_maps_url
    INTO v_business
    FROM public.businesses
   WHERE id = p_business_id
     AND is_listed_publicly = true
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repair shop not found or not currently accepting online bookings.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.repair_bookings (
    business_id,
    customer_user_id,
    customer_name,
    customer_phone,
    customer_email,
    device_type,
    brand_name,
    model,
    reported_issue,
    preferred_dropoff_date,
    preferred_dropoff_slot,
    status
  )
  VALUES (
    v_business.id,
    auth.uid(),
    v_clean_name,
    v_clean_phone,
    v_clean_email,
    v_clean_device,
    v_clean_brand,
    v_clean_model,
    left(v_clean_issue, 1000),
    p_preferred_dropoff_date,
    left(v_clean_slot, 60),
    'Pending'
  )
  RETURNING * INTO v_booking;

  RETURN jsonb_build_object(
    'id', v_booking.id,
    'reference_code', 'BK-' || upper(substr(replace(v_booking.id::text, '-', ''), 1, 6)),
    'status', v_booking.status,
    'preferred_dropoff_date', v_booking.preferred_dropoff_date,
    'preferred_dropoff_slot', v_booking.preferred_dropoff_slot,
    'created_at', v_booking.created_at,
    'shop', jsonb_build_object(
      'id', v_business.id,
      'name', v_business.name,
      'phone', COALESCE(v_business.phone, ''),
      'address_line', COALESCE(NULLIF(v_business.address_line, ''), NULLIF(v_business.address, ''), ''),
      'city', COALESCE(v_business.city, ''),
      'state', COALESCE(v_business.state, ''),
      'pincode', COALESCE(v_business.pincode, ''),
      'latitude', v_business.latitude,
      'longitude', v_business.longitude,
      'google_maps_url', CASE
        WHEN v_business.google_maps_url IS NOT NULL AND v_business.google_maps_url ~* '^https?://'
          THEN v_business.google_maps_url
        WHEN v_business.latitude IS NOT NULL AND v_business.longitude IS NOT NULL
          THEN 'https://www.google.com/maps/dir/?api=1&destination=' || v_business.latitude::text || ',' || v_business.longitude::text
        ELSE NULL
      END
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_repair_booking(uuid, text, text, text, text, text, text, text, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_repair_booking(uuid, text, text, text, text, text, text, text, date, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Owner-Only Conversion RPC: convert_booking_to_job
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.convert_booking_to_job(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_booking public.repair_bookings;
  v_customer_id uuid;
  v_job public.repair_jobs;
  v_device_label text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000';
  END IF;

  SELECT *
    INTO v_booking
    FROM public.repair_bookings
   WHERE id = p_booking_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drop-off booking not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_business_role(v_booking.business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Forbidden: only workspace owners can check in bookings.' USING ERRCODE = '42501';
  END IF;

  -- Idempotency: if already converted, return the linked repair job.
  IF v_booking.converted_repair_job_id IS NOT NULL THEN
    SELECT *
      INTO v_job
      FROM public.repair_jobs
     WHERE id = v_booking.converted_repair_job_id
       AND business_id = v_booking.business_id;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'repair_job_id', v_job.id,
        'repair_number', v_job.repair_number,
        'customer_id', v_job.customer_id,
        'status', 'Checked In',
        'already_converted', true
      );
    END IF;
  END IF;

  -- Find existing customer by phone within this business, or create a new customer row.
  SELECT id
    INTO v_customer_id
    FROM public.customers
   WHERE business_id = v_booking.business_id
     AND regexp_replace(phone, '\D', '', 'g') = regexp_replace(v_booking.customer_phone, '\D', '', 'g')
   ORDER BY created_at ASC
   LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      business_id,
      name,
      phone,
      email,
      auth_user_id
    )
    VALUES (
      v_booking.business_id,
      v_booking.customer_name,
      v_booking.customer_phone,
      COALESCE(v_booking.customer_email, ''),
      v_booking.customer_user_id
    )
    RETURNING id INTO v_customer_id;
  ELSIF v_booking.customer_user_id IS NOT NULL THEN
    UPDATE public.customers
       SET auth_user_id = COALESCE(auth_user_id, v_booking.customer_user_id)
     WHERE id = v_customer_id
       AND business_id = v_booking.business_id;
  END IF;

  v_device_label := CASE WHEN v_booking.device_type = 'laptop' THEN 'Laptop' ELSE 'Smartphone' END;

  -- Trigger set_repair_number_before_insert auto-generates collision-free RP-YYYY-XXXX ID.
  INSERT INTO public.repair_jobs (
    business_id,
    customer_id,
    repair_number,
    device_type,
    device_name,
    brand,
    model,
    reported_issue,
    physical_condition,
    accessories_received,
    diagnosis,
    estimated_cost,
    status,
    priority,
    received_at
  )
  VALUES (
    v_booking.business_id,
    v_customer_id,
    '',
    v_device_label,
    trim(v_booking.brand_name || ' ' || v_booking.model),
    v_booking.brand_name,
    v_booking.model,
    v_booking.reported_issue,
    'Checked in from online drop-off booking.',
    ARRAY['Device Only']::text[],
    'Pending bench inspection.',
    0,
    'Received',
    'Medium',
    now()
  )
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
    v_booking.business_id,
    v_job.id,
    v_user_id,
    'Intake Desk',
    NULL,
    'Received',
    'Checked in from customer drop-off booking (slot ' || v_booking.preferred_dropoff_date::text || ' · ' || v_booking.preferred_dropoff_slot || ').',
    true
  );

  UPDATE public.repair_bookings
     SET status = 'Checked In',
         converted_repair_job_id = v_job.id
   WHERE id = v_booking.id;

  RETURN jsonb_build_object(
    'repair_job_id', v_job.id,
    'repair_number', v_job.repair_number,
    'customer_id', v_customer_id,
    'status', 'Checked In',
    'already_converted', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.convert_booking_to_job(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_booking_to_job(uuid) TO authenticated;
