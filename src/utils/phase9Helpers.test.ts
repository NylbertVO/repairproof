import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWarrantyClaimNote,
  computeShopRatingSummary,
  countLowStockParts,
  filterSpareParts,
  formatRatingBadge,
  isLowStock,
  isOutOfStock,
  isWarrantyActiveForClaim,
  parseCompatibleBrands,
  sanitizeScannedCode,
  validateSparePartInput,
} from './phase9Helpers.ts';
import type { SparePart } from '../types/index.ts';

const sampleParts: SparePart[] = [
  {
    id: '1',
    businessId: 'b1',
    sku: 'SCR-IP15',
    name: 'iPhone 15 OLED Display',
    category: 'Screen',
    compatibleBrands: ['Apple'],
    stockQty: 2,
    lowStockThreshold: 3,
    unitCost: 8000,
    sellingPrice: 12000,
    updatedAt: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: '2',
    businessId: 'b1',
    sku: 'BAT-DELL-65',
    name: 'Dell 65W Battery',
    category: 'Battery',
    compatibleBrands: ['Dell'],
    stockQty: 6,
    lowStockThreshold: 2,
    unitCost: 2200,
    sellingPrice: 3900,
    updatedAt: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: '3',
    businessId: 'b1',
    sku: 'PRT-USBC',
    name: 'USB-C Charging Port',
    category: 'Charging Port',
    compatibleBrands: ['OnePlus', 'Samsung'],
    stockQty: 0,
    lowStockThreshold: 4,
    unitCost: 350,
    sellingPrice: 1099,
    updatedAt: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
  },
];

describe('phase9Helpers', () => {
  it('detects low stock and out-of-stock parts accurately', () => {
    assert.equal(isLowStock(sampleParts[0]), true);
    assert.equal(isLowStock(sampleParts[1]), false);
    assert.equal(isLowStock(sampleParts[2]), true);
    assert.equal(isOutOfStock(sampleParts[2]), true);
    assert.equal(isOutOfStock(sampleParts[0]), false);
    assert.equal(countLowStockParts(sampleParts), 2);
  });

  it('filters spare parts by query, category, and lowStockOnly', () => {
    assert.equal(filterSpareParts(sampleParts, { query: 'apple' }).length, 1);
    assert.equal(filterSpareParts(sampleParts, { category: 'Battery' })[0].id, '2');
    assert.equal(filterSpareParts(sampleParts, { lowStockOnly: true }).length, 2);
    assert.equal(
      filterSpareParts(sampleParts, { query: 'usb', category: 'Charging Port', lowStockOnly: true }).length,
      1
    );
  });

  it('validates spare part input and parses compatible brands', () => {
    assert.equal(
      validateSparePartInput({
        name: 'NVMe 512GB SSD',
        category: 'SSD/RAM',
        compatibleBrands: ['Dell', 'HP'],
        stockQty: 5,
        lowStockThreshold: 2,
        unitCost: 2800,
        sellingPrice: 4800,
      }),
      null
    );
    assert.match(
      validateSparePartInput({
        name: 'X',
        category: 'Screen',
        compatibleBrands: [],
        stockQty: 1,
        lowStockThreshold: 1,
        unitCost: 100,
        sellingPrice: 200,
      }) ?? '',
      /at least 2/i
    );
    assert.match(
      validateSparePartInput({
        name: 'Good Part',
        category: 'Battery',
        compatibleBrands: [],
        stockQty: -1,
        lowStockThreshold: 1,
        unitCost: 100,
        sellingPrice: 200,
      }) ?? '',
      /whole number/i
    );
    assert.deepEqual(parseCompatibleBrands('Apple, Samsung, apple, OnePlus , '), [
      'Apple',
      'Samsung',
      'OnePlus',
    ]);
  });

  it('computes and formats shop rating summaries', () => {
    const summary = computeShopRatingSummary([{ rating: 5 }, { rating: 4 }, { rating: 5 }]);
    assert.equal(summary.reviewCount, 3);
    assert.equal(summary.avgRating, 4.7);

    const combined = computeShopRatingSummary([{ rating: 5 }], { avgRating: 4.0, reviewCount: 3 });
    assert.equal(combined.reviewCount, 4);
    assert.equal(combined.avgRating, 4.3);

    assert.equal(formatRatingBadge(4.8, 24), '4.8 ★ (24 reviews)');
    assert.equal(formatRatingBadge(5.0, 1), '5.0 ★ (1 review)');
    assert.equal(formatRatingBadge(0, 0), 'New');
  });

  it('evaluates warranty eligibility and formats warranty claim notes', () => {
    const now = new Date('2026-12-28T10:00:00Z');
    assert.equal(
      isWarrantyActiveForClaim({ durationDays: 90, endDate: '2027-01-10', status: 'active' }, now),
      true
    );
    assert.equal(
      isWarrantyActiveForClaim({ durationDays: 90, endDate: '2026-12-01', status: 'active' }, now),
      false
    );
    assert.equal(
      isWarrantyActiveForClaim({ durationDays: 0, endDate: '2027-01-10', status: 'active' }, now),
      false
    );
    assert.equal(
      isWarrantyActiveForClaim({ durationDays: 90, endDate: '2027-01-10', status: 'pending-delivery' }, now),
      false
    );
    assert.equal(
      buildWarrantyClaimNote('RP-2026-0001'),
      'Warranty Claim linked to RP-2026-0001'
    );
    assert.equal(
      buildWarrantyClaimNote('RP-2026-0001', 'Touch ghosting'),
      'Warranty Claim linked to RP-2026-0001 — Touch ghosting'
    );
  });

  it('sanitizes scanned IMEI/Serial barcodes safely', () => {
    assert.equal(sanitizeScannedCode('  356789012345678\r\n '), '356789012345678');
    assert.equal(sanitizeScannedCode('C02\u0007XYZ\t1234'), 'C02XYZ 1234');
    assert.equal(sanitizeScannedCode('A'.repeat(100)).length, 64);
  });
});
