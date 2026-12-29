import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEED_BRANDS, SEED_PUBLIC_SHOPS } from '../data/phase8Seed';
import {
  DROPOFF_TIME_SLOTS,
  filterBrands,
  filterBrandsForDeviceType,
  filterLocalShops,
  formatBookingReference,
  formatDistanceKm,
  haversineDistanceKm,
  lookupCityCoordinates,
  validateBookingInput,
} from './phase8Helpers';

describe('phase8Helpers', () => {
  it('computes accurate Haversine distance between Indiranagar and Koramangala', () => {
    const km = haversineDistanceKm(12.9716, 77.6412, 12.9352, 77.6245);
    assert.ok(km > 3.5 && km < 5.5, `Expected ~4.4km, got ${km}`);
    assert.equal(haversineDistanceKm(12.9716, 77.6412, 12.9716, 77.6412), 0);
  });

  it('formats distance labels cleanly in meters and kilometers', () => {
    assert.equal(formatDistanceKm(0.45), '450 m away');
    assert.equal(formatDistanceKm(1.84), '1.8 km away');
    assert.equal(formatDistanceKm(null), null);
    assert.equal(formatDistanceKm(-2), null);
  });

  it('deduplicates major brands making both phones and laptops', () => {
    const names = SEED_BRANDS.map((b) => b.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, 'Expected zero duplicate brand names');
    const apple = SEED_BRANDS.find((b) => b.name === 'Apple');
    assert.equal(apple?.category, 'both');
    const dell = SEED_BRANDS.find((b) => b.name === 'Dell');
    assert.equal(dell?.category, 'laptop');
    const oneplus = SEED_BRANDS.find((b) => b.name === 'OnePlus');
    assert.equal(oneplus?.category, 'smartphone');
  });

  it('filters brands by category tab and instant search query', () => {
    const laptops = filterBrands(SEED_BRANDS, 'laptop', '');
    assert.ok(laptops.some((b) => b.name === 'Dell'));
    assert.ok(laptops.some((b) => b.name === 'Apple'));
    assert.ok(!laptops.some((b) => b.name === 'OnePlus'));

    const search = filterBrands(SEED_BRANDS, 'all', 'pix');
    assert.equal(search.length, 1);
    assert.equal(search[0].name, 'Google Pixel');
  });

  it('filters nearby shops by coordinates, radius, brand, and sorts nearest first', () => {
    const nearby = filterLocalShops(SEED_PUBLIC_SHOPS, {
      userCoords: { lat: 12.9716, lng: 77.6412 },
      radiusKm: 20,
      brand: 'Dell',
      category: 'laptop',
    });
    assert.ok(nearby.length >= 2);
    assert.equal(nearby[0].id, 'shop-deccan-precision');
    assert.ok((nearby[0].distanceKm ?? 99) <= (nearby[1].distanceKm ?? 99));
  });

  it('returns empty array when no shop matches tight radius or brand', () => {
    const none = filterLocalShops(SEED_PUBLIC_SHOPS, {
      userCoords: { lat: 9.9312, lng: 76.2673 }, // Kochi
      radiusKm: 5,
    });
    assert.equal(none.length, 0);
  });

  it('filters a shop supported brands strictly for chosen booking device type', () => {
    const shop = SEED_PUBLIC_SHOPS[0];
    const phoneOnly = filterBrandsForDeviceType(shop.supportedBrands, 'smartphone');
    assert.ok(phoneOnly.some((b) => b.name === 'OnePlus'));
    assert.ok(!phoneOnly.some((b) => b.name === 'Dell'));
  });

  it('formats short booking references and validates drop-off inputs', () => {
    assert.equal(formatBookingReference('f47ac10b-58cc-4372-a567-0e02b2c3d479'), 'BK-C3D479');

    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    assert.equal(
      validateBookingInput({
        deviceType: 'smartphone',
        brandName: 'Apple',
        model: 'iPhone 15',
        reportedIssue: 'Screen cracked and flicker on lower half',
        preferredDropoffDate: tomorrow,
        preferredDropoffSlot: DROPOFF_TIME_SLOTS[0],
        customerName: 'Kavya Rao',
        customerPhone: '+91 98450 98450',
        customerEmail: 'kavya@example.in',
      }),
      null
    );

    const badDate = validateBookingInput({
      deviceType: 'laptop',
      brandName: 'Dell',
      model: 'XPS 15',
      reportedIssue: 'Battery swollen',
      preferredDropoffDate: '2020-01-01',
      preferredDropoffSlot: DROPOFF_TIME_SLOTS[1],
      customerName: 'Kavya',
      customerPhone: '9845098450',
    });
    assert.ok(badDate !== null);

    const coord = lookupCityCoordinates('560038');
    assert.equal(coord?.lat, 12.9716);
  });
});
