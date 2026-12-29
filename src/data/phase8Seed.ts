import type { Brand, PublicRepairShop, RepairBooking } from '../types';

/**
 * Fallback Indian Smartphone & Laptop brand catalog mirroring migration 006.
 * Used strictly when remote Supabase tables are not yet migrated.
 */
export const SEED_BRANDS: Brand[] = [
  // Both Smartphone & Laptop
  { id: 'br-apple', name: 'Apple', category: 'both', logoSlug: 'apple', isActive: true },
  { id: 'br-samsung', name: 'Samsung', category: 'both', logoSlug: 'samsung', isActive: true },
  { id: 'br-xiaomi', name: 'Xiaomi', category: 'both', logoSlug: 'xiaomi', isActive: true },
  { id: 'br-asus', name: 'ASUS', category: 'both', logoSlug: 'asus', isActive: true },
  { id: 'br-lenovo', name: 'Lenovo', category: 'both', logoSlug: 'lenovo', isActive: true },
  { id: 'br-huawei', name: 'Huawei', category: 'both', logoSlug: 'huawei', isActive: true },
  { id: 'br-honor', name: 'Honor', category: 'both', logoSlug: 'honor', isActive: true },
  { id: 'br-infinix', name: 'Infinix', category: 'both', logoSlug: 'infinix', isActive: true },
  { id: 'br-realme', name: 'realme', category: 'both', logoSlug: 'realme', isActive: true },

  // Smartphones
  { id: 'br-oneplus', name: 'OnePlus', category: 'smartphone', logoSlug: 'oneplus', isActive: true },
  { id: 'br-redmi', name: 'Redmi', category: 'smartphone', logoSlug: 'redmi', isActive: true },
  { id: 'br-poco', name: 'POCO', category: 'smartphone', logoSlug: 'poco', isActive: true },
  { id: 'br-vivo', name: 'vivo', category: 'smartphone', logoSlug: 'vivo', isActive: true },
  { id: 'br-iqoo', name: 'iQOO', category: 'smartphone', logoSlug: 'iqoo', isActive: true },
  { id: 'br-oppo', name: 'OPPO', category: 'smartphone', logoSlug: 'oppo', isActive: true },
  { id: 'br-motorola', name: 'Motorola', category: 'smartphone', logoSlug: 'motorola', isActive: true },
  { id: 'br-google-pixel', name: 'Google Pixel', category: 'smartphone', logoSlug: 'google-pixel', isActive: true },
  { id: 'br-nothing', name: 'Nothing', category: 'smartphone', logoSlug: 'nothing', isActive: true },
  { id: 'br-nokia', name: 'Nokia', category: 'smartphone', logoSlug: 'nokia', isActive: true },
  { id: 'br-tecno', name: 'Tecno', category: 'smartphone', logoSlug: 'tecno', isActive: true },
  { id: 'br-sony', name: 'Sony', category: 'smartphone', logoSlug: 'sony', isActive: true },
  { id: 'br-lava', name: 'Lava', category: 'smartphone', logoSlug: 'lava', isActive: true },
  { id: 'br-micromax', name: 'Micromax', category: 'smartphone', logoSlug: 'micromax', isActive: true },
  { id: 'br-htc', name: 'HTC', category: 'smartphone', logoSlug: 'htc', isActive: true },

  // Laptops
  { id: 'br-dell', name: 'Dell', category: 'laptop', logoSlug: 'dell', isActive: true },
  { id: 'br-hp', name: 'HP', category: 'laptop', logoSlug: 'hp', isActive: true },
  { id: 'br-acer', name: 'Acer', category: 'laptop', logoSlug: 'acer', isActive: true },
  { id: 'br-msi', name: 'MSI', category: 'laptop', logoSlug: 'msi', isActive: true },
  { id: 'br-surface', name: 'Microsoft Surface', category: 'laptop', logoSlug: 'microsoft-surface', isActive: true },
  { id: 'br-lg-gram', name: 'LG Gram', category: 'laptop', logoSlug: 'lg-gram', isActive: true },
  { id: 'br-razer', name: 'Razer', category: 'laptop', logoSlug: 'razer', isActive: true },
  { id: 'br-gigabyte', name: 'Gigabyte', category: 'laptop', logoSlug: 'gigabyte', isActive: true },
  { id: 'br-chuwi', name: 'Chuwi', category: 'laptop', logoSlug: 'chuwi', isActive: true },
  { id: 'br-avita', name: 'Avita', category: 'laptop', logoSlug: 'avita', isActive: true },
  { id: 'br-vaio', name: 'Vaio', category: 'laptop', logoSlug: 'vaio', isActive: true },
  { id: 'br-toshiba', name: 'Toshiba', category: 'laptop', logoSlug: 'toshiba', isActive: true },
  { id: 'br-fujitsu', name: 'Fujitsu', category: 'laptop', logoSlug: 'fujitsu', isActive: true },
  { id: 'br-panasonic', name: 'Panasonic', category: 'laptop', logoSlug: 'panasonic', isActive: true },
  { id: 'br-alienware', name: 'Alienware', category: 'laptop', logoSlug: 'alienware', isActive: true },
];

function pickBrands(names: string[]) {
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  return SEED_BRANDS.filter((b) => wanted.has(b.name.toLowerCase())).map((b) => ({
    id: b.id,
    name: b.name,
    category: b.category,
    logoSlug: b.logoSlug,
  }));
}

/**
 * Preview directory of verified Indian smartphone & laptop repair shops.
 * Shown only when migration 006 has not been applied to the active Supabase database.
 */
export const SEED_PUBLIC_SHOPS: PublicRepairShop[] = [
  {
    id: 'shop-deccan-precision',
    name: 'Deccan Precision Repairs',
    phone: '+91 98450 41209',
    addressLine: 'Shop 14, 1st Floor, Tech Plaza, 100 Feet Road, Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    latitude: 12.9716,
    longitude: 77.6412,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=12.9716,77.6412',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Apple', 'Samsung', 'OnePlus', 'Google Pixel', 'Nothing',
      'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer',
    ]),
  },
  {
    id: 'shop-koramangala-silicon',
    name: 'SiliconBench Mobile & Mac Lab',
    phone: '+91 99002 68144',
    addressLine: '2nd Floor, 80 Feet Road, 4th Block, Koramangala',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560034',
    latitude: 12.9352,
    longitude: 77.6245,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=12.9352,77.6245',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Apple', 'Samsung', 'Xiaomi', 'Redmi', 'POCO', 'vivo', 'iQOO', 'OPPO', 'Motorola',
      'Dell', 'Lenovo', 'MSI', 'Razer',
    ]),
  },
  {
    id: 'shop-whitefield-logic',
    name: 'Eastside LogicCare Diagnostics',
    phone: '+91 97401 33092',
    addressLine: 'Unit 9, Brookefield Arcade, ITPL Main Road, Whitefield',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560066',
    latitude: 12.9698,
    longitude: 77.7499,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=12.9698,77.7499',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'Microsoft Surface', 'LG Gram', 'Alienware',
      'Apple', 'Samsung', 'OnePlus',
    ]),
  },
  {
    id: 'shop-bandra-circuit',
    name: 'CircuitHouse Care — Bandra West',
    phone: '+91 98204 77105',
    addressLine: '16th Road, Near Pali Naka, Bandra West',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400050',
    latitude: 19.0607,
    longitude: 72.8362,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=19.0607,72.8362',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Apple', 'Samsung', 'OnePlus', 'Google Pixel', 'Nothing', 'OPPO', 'vivo', 'realme',
      'Dell', 'HP', 'ASUS',
    ]),
  },
  {
    id: 'shop-nehruplace-lab',
    name: 'Capital MicroSolder Lab',
    phone: '+91 98112 50428',
    addressLine: 'B-24, Meghdoot Building, Nehru Place',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110019',
    latitude: 28.5494,
    longitude: 77.2519,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=28.5494,77.2519',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'MSI', 'Gigabyte', 'Alienware', 'Apple',
      'Samsung', 'Xiaomi', 'OnePlus', 'realme', 'Infinix',
    ]),
  },
  {
    id: 'shop-hitech-repair',
    name: 'CyberTowers Device Proof',
    phone: '+91 98490 61233',
    addressLine: 'Plot 18, Madhapur Main Road, HITEC City',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    latitude: 17.4483,
    longitude: 78.3915,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=17.4483,78.3915',
    distanceKm: null,
    supportedBrands: pickBrands([
      'Apple', 'Samsung', 'OnePlus', 'iQOO', 'vivo', 'Motorola', 'Google Pixel',
      'Dell', 'HP', 'Lenovo', 'ASUS',
    ]),
  },
];

export const SEED_OWNER_BOOKINGS: RepairBooking[] = [
  {
    id: 'bk-preview-01a2b3',
    businessId: 'shop-deccan-precision',
    shopName: 'Deccan Precision Repairs',
    customerName: 'Rohan Kulkarni',
    customerPhone: '+91 98455 11220',
    customerEmail: 'rohan.k@example.in',
    deviceType: 'smartphone',
    brandName: 'OnePlus',
    model: 'OnePlus 12R',
    reportedIssue: 'Cracked outer OLED glass after drop; touch responds on upper half only.',
    preferredDropoffDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    preferredDropoffSlot: '10:00 AM - 12:00 PM',
    status: 'Pending',
    convertedRepairJobId: null,
    createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  },
  {
    id: 'bk-preview-04c5d6',
    businessId: 'shop-deccan-precision',
    shopName: 'Deccan Precision Repairs',
    customerName: 'Ananya Nair',
    customerPhone: '+91 97412 88014',
    customerEmail: 'ananya.nair@example.in',
    deviceType: 'laptop',
    brandName: 'Dell',
    model: 'Dell Inspiron 15 5530',
    reportedIssue: 'USB-C port loose and battery draining from 100% to 15% in 45 minutes.',
    preferredDropoffDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    preferredDropoffSlot: '2:00 PM - 4:00 PM',
    status: 'Confirmed',
    convertedRepairJobId: null,
    createdAt: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

export const DEFAULT_LOCAL_BRAND_IDS = [
  'br-apple',
  'br-samsung',
  'br-oneplus',
  'br-google-pixel',
  'br-nothing',
  'br-xiaomi',
  'br-dell',
  'br-hp',
  'br-lenovo',
  'br-asus',
  'br-acer',
];
