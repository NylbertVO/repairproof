import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RepairJob } from '../types';
import {
  addDaysToIsoDate,
  buildHealthCheckupDraft,
  buildReminderWhatsAppUrl,
  calculateCashVariance,
  computePendingBalanceFromJobs,
  derivePurchasePaymentStatus,
  formatPurchaseStatusLabel,
  getPurchaseBalanceDue,
  getReminderBucket,
  sanitizeIndianPhoneForWhatsApp,
  slugifyBranchName,
} from './phase10Helpers';

describe('phase10Helpers', () => {
  it('calculates expected cash and cash variance accurately', () => {
    assert.deepEqual(calculateCashVariance(2000, 4500, 500, 6000), {
      expectedCash: 6000,
      variance: 0,
    });
    assert.deepEqual(calculateCashVariance(1000, 3000, 200, 3550), {
      expectedCash: 3800,
      variance: -250,
    });
    assert.deepEqual(calculateCashVariance(1000, 1000, 0, 2150.5), {
      expectedCash: 2000,
      variance: 150.5,
    });
  });

  it('derives purchase payment status, display label, and balance due', () => {
    assert.equal(derivePurchasePaymentStatus(5000, 5000), 'paid');
    assert.equal(derivePurchasePaymentStatus(5000, 2500), 'partial');
    assert.equal(derivePurchasePaymentStatus(5000, 0), 'unpaid');
    assert.equal(formatPurchaseStatusLabel('paid'), 'Paid');
    assert.equal(formatPurchaseStatusLabel('partial'), 'Partial');
    assert.equal(formatPurchaseStatusLabel('unpaid'), 'Pending');
    assert.equal(getPurchaseBalanceDue(5000, 1800), 3200);
    assert.equal(getPurchaseBalanceDue(5000, 6000), 0);
  });

  it('buckets reminders into upcoming, overdue, and completed', () => {
    assert.equal(getReminderBucket('pending', '2026-12-20', '2026-12-29'), 'overdue');
    assert.equal(getReminderBucket('sent', '2026-12-29', '2026-12-29'), 'upcoming');
    assert.equal(getReminderBucket('pending', '2027-01-05', '2026-12-29'), 'upcoming');
    assert.equal(getReminderBucket('completed', '2026-12-01', '2026-12-29'), 'completed');
    assert.equal(getReminderBucket('dismissed', '2026-12-01', '2026-12-29'), 'completed');
  });

  it('formats Indian WhatsApp phone numbers and pre-filled reminder links', () => {
    assert.equal(sanitizeIndianPhoneForWhatsApp('98765 43210'), '919876543210');
    assert.equal(sanitizeIndianPhoneForWhatsApp('09876543210'), '919876543210');
    assert.equal(sanitizeIndianPhoneForWhatsApp('+91 98765-43210'), '919876543210');
    const url = buildReminderWhatsAppUrl('9876543210', 'Hi! Checkup due.');
    assert.equal(url, 'https://wa.me/919876543210?text=Hi!%20Checkup%20due.');
    assert.equal(buildReminderWhatsAppUrl('', 'Hi'), null);
  });

  it('builds health checkup reminder drafts and adds dates safely', () => {
    assert.equal(addDaysToIsoDate('2026-12-29', 30), '2027-01-28');
    const draft = buildHealthCheckupDraft({
      deviceName: 'iPhone 15 Pro',
      repairId: 'RP-2026-0042',
      customerName: 'Riya',
      businessName: 'ApexCare Lab',
      daysFromNow: 90,
      baseDateIso: '2026-12-29',
    });
    assert.equal(draft.dueDate, '2027-03-29');
    assert.equal(draft.reminderType, 'service_due');
    assert.ok(draft.title.includes('90-Day Health Checkup'));
    assert.ok(draft.message.includes('RP-2026-0042'));
  });

  it('computes pending balance strictly across non-cancelled repair jobs', () => {
    const jobs = [
      {
        status: 'Ready for Pickup',
        finalCost: 5000,
        estimatedCost: 5000,
        approval: { totalAmount: 5000 },
        payments: [{ amount: 2000 }],
      },
      {
        status: 'Cancelled',
        finalCost: 3000,
        estimatedCost: 3000,
        approval: { totalAmount: 3000 },
        payments: [],
      },
    ] as unknown as RepairJob[];
    assert.equal(computePendingBalanceFromJobs(jobs), 3000);
  });

  it('creates clean unique slugs for branches', () => {
    const slug = slugifyBranchName('Koramangala 4th Block!');
    assert.match(slug, /^koramangala-4th-block-[a-z0-9]+$/);
  });
});
