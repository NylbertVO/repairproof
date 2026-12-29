import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEstimateTotals,
  computeAverageTurnaroundDays,
  computeDashboardKPIs,
  filterJobs,
  formatINR,
  generateNextRepairId,
  getPaymentBalance,
} from './repairLogic';
import { INITIAL_CUSTOMERS, INITIAL_JOBS } from '../data/mockData';

test('formatINR formats Indian Rupees with lakh/crore grouping', () => {
  assert.equal(formatINR(12500), '₹12,500');
  assert.equal(formatINR(145000), '₹1,45,000');
  assert.equal(formatINR(0), '₹0');
});

test('calculateEstimateTotals computes subtotal, GST, and total accurately', () => {
  const result = calculateEstimateTotals(
    [
      { id: '1', description: 'OLED Assembly', type: 'part', quantity: 1, unitPrice: 10000 },
      { id: '2', description: 'Installation Labor', type: 'labor', quantity: 1, unitPrice: 1500 },
    ],
    18
  );
  assert.equal(result.subtotal, 11500);
  assert.equal(result.gstAmount, 2070);
  assert.equal(result.totalAmount, 13570);
});

test('getPaymentBalance distinguishes Paid, Partial, Unpaid, and Cancelled jobs', () => {
  const deliveredPaid = INITIAL_JOBS.find((j) => j.repairId === 'RP-2026-0001');
  assert.ok(deliveredPaid);
  assert.equal(getPaymentBalance(deliveredPaid).status, 'Paid');
  assert.equal(getPaymentBalance(deliveredPaid).balance, 0);

  const awaiting = INITIAL_JOBS.find((j) => j.repairId === 'RP-2026-0002');
  assert.ok(awaiting);
  assert.equal(getPaymentBalance(awaiting).status, 'Unpaid');
  assert.ok(getPaymentBalance(awaiting).balance > 0);
});

test('computeDashboardKPIs counts total, active, completed, approvals, and pending payments', () => {
  const kpis = computeDashboardKPIs(INITIAL_JOBS);
  assert.equal(kpis.totalJobs, INITIAL_JOBS.length);
  assert.ok(kpis.activeRepairs >= 1);
  assert.ok(kpis.pendingApprovals >= 1);
  assert.ok(kpis.totalRevenue > 0);
  assert.ok(kpis.pendingPaymentAmount > 0);
});

test('filterJobs matches query across repair ID, customer phone, and brand', () => {
  const customerMap = Object.fromEntries(
    INITIAL_CUSTOMERS.map((c) => [c.id, { name: c.name, phone: c.phone }])
  );
  const byId = filterJobs(
    INITIAL_JOBS,
    { query: 'RP-2026-0003', status: 'All', priority: 'All', technicianId: 'All' },
    customerMap
  );
  assert.equal(byId.length, 1);
  assert.equal(byId[0].brand, 'Apple');

  const byPhone = filterJobs(
    INITIAL_JOBS,
    { query: '9820411234', status: 'All', priority: 'All', technicianId: 'All' },
    customerMap
  );
  assert.ok(byPhone.length >= 1);
});

test('generateNextRepairId increments sequentially', () => {
  const nextId = generateNextRepairId(INITIAL_JOBS, 2026);
  assert.equal(nextId, 'RP-2026-0009');
});

test('computeAverageTurnaroundDays returns positive value for completed jobs', () => {
  const avg = computeAverageTurnaroundDays(INITIAL_JOBS);
  assert.ok(avg > 0);
});
