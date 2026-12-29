import type { Brand, BrandCategory, PublicRepairShop } from '../types';

export const DROPOFF_TIME_SLOTS = [
  '10:00 AM - 12:00 PM',
  '12:00 PM - 2:00 PM',
  '2:00 PM - 4:00 PM',
  '4:00 PM - 6:00 PM',
  '6:00 PM - 8:00 PM',
] as const;

export const RADIUS_OPTIONS_KM = [5, 10, 25, 50] as const;

export const CITY_COORDINATES: Record<string, { lat: number; lng: number; label: string }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  bangalore: { lat: 12.9716, lng: 77.5946, label: 'Bengaluru' },
  indiranagar: { lat: 12.9716, lng: 77.6412, label: 'Indiranagar, Bengaluru' },
  koramangala: { lat: 12.9352, lng: 77.6245, label: 'Koramangala, Bengaluru' },
  whitefield: { lat: 12.9698, lng: 77.7499, label: 'Whitefield, Bengaluru' },
  mumbai: { lat: 19.076, lng: 72.8777, label: 'Mumbai' },
  bandra: { lat: 19.0607, lng: 72.8362, label: 'Bandra West, Mumbai' },
  delhi: { lat: 28.6139, lng: 77.209, label: 'New Delhi' },
  'new delhi': { lat: 28.6139, lng: 77.209, label: 'New Delhi' },
  'nehru place': { lat: 28.5494, lng: 77.2519, label: 'Nehru Place, New Delhi' },
  hyderabad: { lat: 17.385, lng: 78.4867, label: 'Hyderabad' },
  madhapur: { lat: 17.4483, lng: 78.3915, label: 'Madhapur, Hyderabad' },
  chennai: { lat: 13.0827, lng: 80.2707, label: 'Chennai' },
  pune: { lat: 18.5204, lng: 73.8567, label: 'Pune' },
  kolkata: { lat: 22.5726, lng: 88.3639, label: 'Kolkata' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad' },
  jaipur: { lat: 26.9124, lng: 75.7873, label: 'Jaipur' },
  kochi: { lat: 9.9312, lng: 76.2673, label: 'Kochi' },
  '560038': { lat: 12.9716, lng: 77.6412, label: '560038 · Indiranagar' },
  '560034': { lat: 12.9352, lng: 77.6245, label: '560034 · Koramangala' },
  '560066': { lat: 12.9698, lng: 77.7499, label: '560066 · Whitefield' },
  '400050': { lat: 19.0607, lng: 72.8362, label: '400050 · Bandra West' },
  '110019': { lat: 28.5494, lng: 77.2519, label: '110019 · Nehru Place' },
  '500081': { lat: 17.4483, lng: 78.3915, label: '500081 · HITEC City' },
};

/**
 * Great-circle Haversine distance in kilometers (rounded to 2 decimals).
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 100) / 100;
}

/**
 * Format distance label for shop cards (e.g. "1.8 km away" or "350 m away").
 */
export function formatDistanceKm(distanceKm: number | null | undefined): string | null {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return null;
  }
  if (distanceKm < 1) {
    return `${Math.max(50, Math.round(distanceKm * 1000))} m away`;
  }
  return `${distanceKm.toFixed(1)} km away`;
}

/**
 * Filter master brands by category tab ('all' | 'smartphone' | 'laptop') and search text.
 */
export function filterBrands(
  brands: Brand[],
  category: 'all' | 'smartphone' | 'laptop',
  searchQuery: string
): Brand[] {
  const q = searchQuery.trim().toLowerCase();
  return brands.filter((brand) => {
    if (!brand.isActive) return false;
    const matchesCategory =
      category === 'all' || brand.category === category || brand.category === 'both';
    const matchesQuery = q === '' || brand.name.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });
}

/**
 * Filter shops by device type, brand name, city/pincode query, and optional coordinates + radius.
 */
export function filterLocalShops(
  shops: PublicRepairShop[],
  options: {
    query?: string;
    category?: 'all' | 'smartphone' | 'laptop';
    brand?: string;
    userCoords?: { lat: number; lng: number } | null;
    radiusKm?: number;
  }
): PublicRepairShop[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const brandFilter = (options.brand ?? '').trim().toLowerCase();
  const category = options.category ?? 'all';
  const radiusKm = Math.max(1, options.radiusKm ?? 25);

  const enriched = shops.map((shop) => {
    const distanceKm =
      options.userCoords &&
      typeof shop.latitude === 'number' &&
      typeof shop.longitude === 'number'
        ? haversineDistanceKm(
            options.userCoords.lat,
            options.userCoords.lng,
            shop.latitude,
            shop.longitude
          )
        : null;
    return { ...shop, distanceKm };
  });

  return enriched
    .filter((shop) => {
      if (options.userCoords && shop.distanceKm !== null && shop.distanceKm > radiusKm) {
        return false;
      }
      if (!options.userCoords && q) {
        const hay = [shop.name, shop.addressLine, shop.city, shop.state, shop.pincode]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (brandFilter) {
        const hasBrand = shop.supportedBrands.some(
          (b) => b.name.toLowerCase() === brandFilter
        );
        if (!hasBrand) return false;
      }
      if (category === 'smartphone' || category === 'laptop') {
        const supportsCategory = shop.supportedBrands.some(
          (b) => b.category === category || b.category === 'both'
        );
        if (!supportsCategory) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return a.name.localeCompare(b.name);
    });
}

/**
 * Filter a shop's supported brands strictly to the chosen device category in Step 1 of booking.
 */
export function filterBrandsForDeviceType(
  brands: Array<{ id: string; name: string; category: BrandCategory }>,
  deviceType: 'smartphone' | 'laptop'
) {
  return brands.filter((b) => b.category === deviceType || b.category === 'both');
}

/**
 * Produce a short human-friendly booking reference code from a booking UUID.
 */
export function formatBookingReference(bookingId: string): string {
  const compact = bookingId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `BK-${compact.slice(-6).padStart(6, '0')}`;
}

/**
 * Resolve a manual city or Indian pincode input to approximate coordinates if known.
 */
export function lookupCityCoordinates(
  rawQuery: string
): { lat: number; lng: number; label: string } | null {
  const key = rawQuery.trim().toLowerCase();
  if (!key) return null;
  if (CITY_COORDINATES[key]) return CITY_COORDINATES[key];
  const partial = Object.entries(CITY_COORDINATES).find(
    ([k]) => k.includes(key) || key.includes(k)
  );
  return partial ? partial[1] : null;
}

/**
 * Validate customer drop-off booking input before submission.
 */
export function validateBookingInput(input: {
  deviceType: 'smartphone' | 'laptop';
  brandName: string;
  model: string;
  reportedIssue: string;
  preferredDropoffDate: string;
  preferredDropoffSlot: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
}): string | null {
  if (input.deviceType !== 'smartphone' && input.deviceType !== 'laptop') {
    return 'Please select Smartphone or Laptop.';
  }
  if (!input.brandName.trim()) {
    return 'Please select a device brand.';
  }
  if (input.model.trim().length < 2) {
    return 'Please enter your device model (e.g., iPhone 15 or Dell Inspiron 15).';
  }
  if (input.reportedIssue.trim().length < 5) {
    return 'Please briefly describe the issue you are facing.';
  }
  const today = new Date().toISOString().slice(0, 10);
  if (!input.preferredDropoffDate || input.preferredDropoffDate < today) {
    return 'Please pick today or a future drop-off date.';
  }
  if (!input.preferredDropoffSlot.trim()) {
    return 'Please choose a preferred drop-off time slot.';
  }
  if (input.customerName.trim().length < 2) {
    return 'Please enter your full name.';
  }
  const digits = input.customerPhone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Please enter a valid contact phone number.';
  }
  const email = (input.customerEmail ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address or leave it blank.';
  }
  return null;
}
