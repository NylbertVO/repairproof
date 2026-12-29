import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  WARRANTY_PRESETS,
  buildDirectionsUrl,
  buildOsmEmbedUrl,
  computeAverageTurnaroundHours,
  computeWarrantyExpiryDate,
  deriveWarrantyState,
  filterJobsByDateRange,
  formatTurnaroundDisplay,
} from './phase6Helpers';
import { INITIAL_JOBS } from '../data/mockData';

describe('phase6Helpers', () => {
  it('computes warranty expiry date accurately across month boundaries', () => {
    assert.equal(computeWarrantyExpiryDate('2026-12-01', 30), '2026-12-31');
    assert.equal(computeWarrantyExpiryDate('2026-12-18', 90), '2027-03-18');
    assert.equal(computeWarrantyExpiryDate('2026-12-27', 0), '2026-12-27');
  });

  it('derives active vs expired warranty status properly', () => {
    assert.equal(deriveWarrantyState('2027-03-18', 90, '2026-12-27T10:00:00.000Z'), 'active');
    assert.equal(deriveWarrantyState('2026-12-20', 90, '2026-12-27T10:00:00.000Z'), 'expired');
    assert.equal(deriveWarrantyState('2027-03-18', 0, '2026-12-27T10:00:00.000Z'), 'expired');
  });

  it('builds safe Google Maps directions URLs and blocks javascript: schemes', () => {
    assert.equal(
      buildDirectionsUrl({ googleMapsUrl: 'https://maps.app.goo.gl/abc123' }),
      'https://maps.app.goo.gl/abc123'
    );
    assert.equal(
      buildDirectionsUrl({
        googleMapsUrl: 'javascript:alert(1)',
        latitude: 12.9716,
        longitude: 77.5946,
      }),
      'https://www.google.com/maps/dir/?api=1&destination=12.9716,77.5946'
    );
    const addrUrl = buildDirectionsUrl({
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      pincode: '560038',
    });
    assert.ok(addrUrl?.startsWith('https://www.google.com/maps/search/?api=1&query='));
    assert.equal(buildDirectionsUrl({}), null);
  });

  it('builds valid OpenStreetMap embed URLs only for valid lat/lng bounds', () => {
    const url = buildOsmEmbedUrl(12.9716, 77.5946);
    assert.ok(url?.startsWith('https://www.openstreetmap.org/export/embed.html?bbox='));
    assert.ok(url?.includes('marker=12.97160%2C77.59460'));
    assert.equal(buildOsmEmbedUrl(999, 77), null);
    assert.equal(buildOsmEmbedUrl(null, null), null);
  });

  it('filters jobs by report date range and computes turnaround hours', () => {
    const now = '2026-12-27T12:00:00.000Z';
    const last7 = filterJobsByDateRange(INITIAL_JOBS, '7d', now);
    const all = filterJobsByDateRange(INITIAL_JOBS, 'all', now);
    assert.ok(last7.length <= all.length);
    assert.equal(all.length, INITIAL_JOBS.length);

    const hours = computeAverageTurnaroundHours(INITIAL_JOBS);
    assert.ok(hours > 0);
    assert.equal(formatTurnaroundDisplay(18.5), '18.5 hrs');
    assert.equal(formatTurnaroundDisplay(72), '3 days');
  });

  it('keeps warranty presets scoped strictly to phone and laptop repairs', () => {
    assert.ok(WARRANTY_PRESETS.length >= 4);
    const text = WARRANTY_PRESETS.map((w) => w.label.toLowerCase()).join(' ');
    assert.ok(text.includes('phone screen'));
    assert.ok(text.includes('battery'));
    assert.ok(text.includes('motherboard'));
    assert.ok(text.includes('laptop hinge'));
  });
});
