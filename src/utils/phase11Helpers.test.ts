import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentUri,
  buildWhatsAppSupportUrl,
  computeUsagePercent,
  countJobsInCurrentMonth,
  formatLimitStatusLabel,
  formatPlanLimitLabel,
  getLimitStatus,
  getRestrictionCopy,
  isJobLimitReached,
  isRestrictedAccountStatus,
  isSubscriptionExpired,
  parseFeaturesText,
  sanitizeSafeHttpOrDataImageUrl,
  validateUtrReference,
} from './phase11Helpers.ts';

describe('phase11Helpers', () => {
  it('identifies restricted account statuses accurately', () => {
    assert.equal(isRestrictedAccountStatus('paused'), true);
    assert.equal(isRestrictedAccountStatus('suspended'), true);
    assert.equal(isRestrictedAccountStatus('rejected'), true);
    assert.equal(isRestrictedAccountStatus('active'), false);
    assert.equal(isRestrictedAccountStatus('pending_review'), false);
    assert.match(getRestrictionCopy('paused').title, /paused/i);
    assert.equal(
      getRestrictionCopy('paused').description,
      'Your shop is paused due to pending subscription payment. Please complete payment to resume creating jobs.'
    );
  });

  it('counts current month jobs and enforces monthly limits', () => {
    const now = new Date('2026-12-28T12:00:00Z');
    const jobs = [
      { createdAt: '2026-12-02T10:00:00Z' },
      { createdAt: '2026-12-27T23:59:00Z' },
      { createdAt: '2026-11-30T10:00:00Z' },
    ];
    assert.equal(countJobsInCurrentMonth(jobs, now), 2);
    assert.equal(isJobLimitReached(30, 30), true);
    assert.equal(isJobLimitReached(29, 30), false);
    assert.equal(isJobLimitReached(500, null), false);
    assert.equal(computeUsagePercent(15, 30), 50);
    assert.equal(computeUsagePercent(45, 30), 100);
    assert.equal(computeUsagePercent(10, null), 0);
    assert.equal(getLimitStatus(10, 30), 'ok');
    assert.equal(getLimitStatus(24, 30), 'near_limit');
    assert.equal(getLimitStatus(30, 30), 'limit_reached');
    assert.equal(getLimitStatus(42, 30), 'limit_reached');
    assert.equal(getLimitStatus(500, null), 'ok');
    assert.equal(formatLimitStatusLabel('ok'), 'OK');
    assert.equal(formatLimitStatusLabel('near_limit'), 'Near Limit');
    assert.equal(formatLimitStatusLabel('limit_reached'), 'Limit Reached');
    assert.equal(isSubscriptionExpired('2026-12-20T00:00:00Z', now), true);
    assert.equal(isSubscriptionExpired('2027-01-20T00:00:00Z', now), false);
    assert.equal(isSubscriptionExpired(null, now), false);
    assert.equal(formatPlanLimitLabel(null), 'Unlimited jobs / mo');
    assert.equal(formatPlanLimitLabel(150), '150 jobs / mo');
  });

  it('validates UTR / transaction references safely', () => {
    assert.equal(validateUtrReference('436389012345'), null);
    assert.equal(validateUtrReference('UTR-987654'), null);
    assert.match(validateUtrReference('123') ?? '', /at least 6/i);
    assert.match(validateUtrReference('BAD<script>') ?? '', /only contain/i);
  });

  it('sanitizes QR image URLs and builds safe WhatsApp & UPI links', () => {
    assert.equal(sanitizeSafeHttpOrDataImageUrl('https://cdn.example.com/qr.png'), 'https://cdn.example.com/qr.png');
    assert.equal(sanitizeSafeHttpOrDataImageUrl('javascript:alert(1)'), null);
    assert.equal(
      sanitizeSafeHttpOrDataImageUrl('data:image/png;base64,iVBORw0KGgo='),
      'data:image/png;base64,iVBORw0KGgo='
    );
    assert.equal(
      buildWhatsAppSupportUrl('9876543210', 'Need help'),
      'https://wa.me/919876543210?text=Need%20help'
    );
    assert.equal(buildWhatsAppSupportUrl('123'), null);
    assert.match(buildUpiPaymentUri('repairproof@upi', 999) ?? '', /^upi:\/\/pay\?pa=repairproof%40upi/);
  });

  it('parses newline-separated plan features cleanly', () => {
    assert.deepEqual(parseFeaturesText('Line 1\n\n  Line 2  \nLine 3'), [
      'Line 1',
      'Line 2',
      'Line 3',
    ]);
  });
});
