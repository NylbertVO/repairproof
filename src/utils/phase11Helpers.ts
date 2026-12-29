import type { AccountStatus, SubscriptionPlan } from '../types';

export function isRestrictedAccountStatus(status?: AccountStatus | null): boolean {
  return status === 'paused' || status === 'suspended' || status === 'rejected';
}

export function getRestrictionCopy(status: AccountStatus): {
  title: string;
  description: string;
} {
  switch (status) {
    case 'paused':
      return {
        title: 'Shop Paused — Payment Required',
        description:
          'Your shop is paused due to pending subscription payment. Please complete payment to resume creating jobs.',
      };
    case 'suspended':
      return {
        title: 'Your shop account has been suspended',
        description:
          'Workspace operations and public shop visibility are temporarily disabled by the platform administrator. Please contact support to resolve this issue.',
      };
    case 'rejected':
      return {
        title: 'Shop verification was rejected',
        description:
          'Your shop onboarding application was declined. Reach out to our platform team via Support to clarify details or resubmit for approval.',
      };
    case 'pending_review':
      return {
        title: 'Pending platform review',
        description: 'Your shop account is awaiting approval from the platform team.',
      };
    default:
      return {
        title: 'Account active',
        description: 'Your workspace is active and visible to customers.',
      };
  }
}

export function countJobsInCurrentMonth(
  jobs: Array<{ createdAt: string }>,
  now: Date = new Date()
): number {
  const year = now.getFullYear();
  const month = now.getMonth();
  return jobs.filter((job) => {
    const dt = new Date(job.createdAt);
    if (Number.isNaN(dt.getTime())) return false;
    return dt.getFullYear() === year && dt.getMonth() === month;
  }).length;
}

export function isJobLimitReached(
  jobsUsedThisMonth: number,
  monthlyJobLimit: number | null | undefined
): boolean {
  if (monthlyJobLimit === null || monthlyJobLimit === undefined) return false;
  return jobsUsedThisMonth >= monthlyJobLimit;
}

export function computeUsagePercent(
  jobsUsedThisMonth: number,
  monthlyJobLimit: number | null | undefined
): number {
  if (monthlyJobLimit === null || monthlyJobLimit === undefined || monthlyJobLimit <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((jobsUsedThisMonth / monthlyJobLimit) * 100));
}

export type UsageLimitStatus = 'ok' | 'near_limit' | 'limit_reached';

export function getLimitStatus(
  jobsUsedThisMonth: number,
  monthlyJobLimit: number | null | undefined
): UsageLimitStatus {
  if (monthlyJobLimit === null || monthlyJobLimit === undefined) return 'ok';
  if (monthlyJobLimit <= 0 || jobsUsedThisMonth >= monthlyJobLimit) return 'limit_reached';
  if (jobsUsedThisMonth / monthlyJobLimit >= 0.8) return 'near_limit';
  return 'ok';
}

export function formatLimitStatusLabel(status: UsageLimitStatus): string {
  if (status === 'limit_reached') return 'Limit Reached';
  if (status === 'near_limit') return 'Near Limit';
  return 'OK';
}

export function isSubscriptionExpired(
  expiresAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!expiresAt) return false;
  const dt = new Date(expiresAt);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() < now.getTime();
}

export function formatPlanLimitLabel(monthlyJobLimit: number | null | undefined): string {
  if (monthlyJobLimit === null || monthlyJobLimit === undefined) {
    return 'Unlimited jobs / mo';
  }
  return `${monthlyJobLimit} jobs / mo`;
}

export function validateUtrReference(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (cleaned.length < 6) {
    return 'UTR / Transaction ID must be at least 6 characters.';
  }
  if (cleaned.length > 64) {
    return 'UTR / Transaction ID cannot exceed 64 characters.';
  }
  if (!/^[A-Za-z0-9\-_]+$/.test(cleaned)) {
    return 'UTR / Transaction ID can only contain letters, numbers, hyphens, or underscores.';
  }
  return null;
}

export function sanitizeSafeHttpOrDataImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) return trimmed;
  return null;
}

export function buildWhatsAppSupportUrl(
  rawWhatsapp: string | null | undefined,
  message?: string
): string | null {
  if (!rawWhatsapp) return null;
  const digits = rawWhatsapp.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${text}`;
}

export function buildUpiPaymentUri(
  upiId: string | null | undefined,
  amountInr: number,
  payeeName = 'RepairProof',
  note = 'RepairProof Subscription'
): string | null {
  if (!upiId || !upiId.trim()) return null;
  const cleanId = upiId.trim();
  const safeAmount = Math.max(0, Math.round(amountInr));
  return `upi://pay?pa=${encodeURIComponent(cleanId)}&pn=${encodeURIComponent(payeeName)}&am=${safeAmount}&cu=INR&tn=${encodeURIComponent(note)}`;
}

export function parseFeaturesText(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function findPlanById(plans: SubscriptionPlan[], planId: string): SubscriptionPlan | undefined {
  return plans.find((p) => p.id === planId);
}
