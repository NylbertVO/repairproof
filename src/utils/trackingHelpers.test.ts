import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ESTIMATE_PRESETS,
  buildWhatsAppShareUrl,
  bytesToBase64Url,
  computeEstimateVersionTotal,
  generateRawTrackingToken,
  getNextEstimateVersion,
  getTokenStatus,
  isTokenActive,
} from './trackingHelpers';

describe('trackingHelpers', () => {
  it('encodes bytes to URL-safe unpadded Base64', () => {
    const sample = new Uint8Array([251, 255, 190, 239, 1]);
    const encoded = bytesToBase64Url(sample);
    assert.ok(!encoded.includes('+'));
    assert.ok(!encoded.includes('/'));
    assert.ok(!encoded.includes('='));
    assert.equal(encoded, '-_--7wE');
  });

  it('generates unique 256-bit+ CSPRNG tracking tokens', () => {
    const a = generateRawTrackingToken();
    const b = generateRawTrackingToken();
    assert.notEqual(a, b);
    assert.ok(a.length >= 43, `Expected >=43 base64url chars, got ${a.length}`);
    assert.match(a, /^[A-Za-z0-9_-]+$/);
    // Even if a caller passes a smaller value, enforce at least 32 bytes entropy
    const forcedMin = generateRawTrackingToken(8);
    assert.ok(forcedMin.length >= 43);
  });

  it('computes estimate version totals accurately in INR', () => {
    const total = computeEstimateVersionTotal([
      { id: '1', description: 'OLED Display', type: 'part', quantity: 1, unitPrice: 12500 },
      { id: '2', description: 'Seal & Adhesive', type: 'part', quantity: 2, unitPrice: 250 },
      { id: '3', description: 'Labor', type: 'labor', quantity: 1, unitPrice: 900 },
      { id: '4', description: 'Invalid negative', type: 'labor', quantity: -1, unitPrice: 500 },
    ]);
    assert.equal(total, 13900);
  });

  it('returns strictly incrementing estimate versions', () => {
    assert.equal(getNextEstimateVersion([]), 1);
    assert.equal(
      getNextEstimateVersion([
        { estimateVersion: 1 },
        { estimateVersion: 3 },
        { estimateVersion: 2 },
      ]),
      4
    );
  });

  it('evaluates tracking token lifecycle states accurately', () => {
    const now = '2026-12-27T12:00:00.000Z';
    const activeToken = { expiresAt: '2027-01-26T12:00:00.000Z', revokedAt: null };
    const expiredToken = { expiresAt: '2026-12-26T12:00:00.000Z', revokedAt: null };
    const revokedToken = {
      expiresAt: '2027-01-26T12:00:00.000Z',
      revokedAt: '2026-12-27T10:00:00.000Z',
    };

    assert.equal(getTokenStatus(activeToken, now), 'active');
    assert.equal(isTokenActive(activeToken, now), true);

    assert.equal(getTokenStatus(expiredToken, now), 'expired');
    assert.equal(isTokenActive(expiredToken, now), false);

    assert.equal(getTokenStatus(revokedToken, now), 'revoked');
    assert.equal(isTokenActive(revokedToken, now), false);
  });

  it('builds WhatsApp share URLs with Indian country code and encoded message', () => {
    const url = buildWhatsAppShareUrl(
      '98765 43210',
      'RP-2026-0042',
      'https://repairproof.app/track/abc123',
      'Apex Phone & Laptop Lab'
    );
    assert.ok(url.startsWith('https://wa.me/919876543210?text='));
    const decoded = decodeURIComponent(url.split('text=')[1]);
    assert.ok(decoded.includes('RP-2026-0042'));
    assert.ok(decoded.includes('https://repairproof.app/track/abc123'));
    assert.ok(decoded.includes('Apex Phone & Laptop Lab'));
  });

  it('provides strictly smartphone & laptop repair estimate presets', () => {
    assert.ok(ESTIMATE_PRESETS.length >= 7);
    const labels = ESTIMATE_PRESETS.map((p) => p.label.toLowerCase()).join(' ');
    assert.ok(labels.includes('screen'));
    assert.ok(labels.includes('battery'));
    assert.ok(labels.includes('logic board'));
    assert.ok(!labels.includes('refrigerator'));
    assert.ok(!labels.includes('washing'));
  });
});
