import type { RepairJob } from '../types';
import type {
  DbPurchasePaymentStatus,
  DbReminderStatus,
  DbReminderType,
} from '../types/database';
import { getPaymentBalance } from './repairLogic';

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  return dt.toISOString().slice(0, 10);
}

export function calculateCashVariance(
  openingCash: number,
  cashCollected: number,
  cashExpenses: number,
  actualClosingCash: number
): { expectedCash: number; variance: number } {
  const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
  const open = Math.max(0, round2(openingCash));
  const collected = Math.max(0, round2(cashCollected));
  const expenses = Math.max(0, round2(cashExpenses));
  const actual = Math.max(0, round2(actualClosingCash));
  const expectedCash = round2(open + collected - expenses);
  const variance = round2(actual - expectedCash);
  return { expectedCash, variance };
}

export function derivePurchasePaymentStatus(
  totalAmount: number,
  amountPaid: number
): DbPurchasePaymentStatus {
  const total = Math.max(0, Number.isFinite(totalAmount) ? totalAmount : 0);
  const paid = Math.max(0, Number.isFinite(amountPaid) ? amountPaid : 0);
  if (total <= 0 || paid >= total - 0.005) return 'paid';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

export function formatPurchaseStatusLabel(status: DbPurchasePaymentStatus): 'Paid' | 'Partial' | 'Pending' {
  if (status === 'paid') return 'Paid';
  if (status === 'partial') return 'Partial';
  return 'Pending';
}

export function getPurchaseBalanceDue(totalAmount: number, amountPaid: number): number {
  const total = Math.max(0, Number.isFinite(totalAmount) ? totalAmount : 0);
  const paid = Math.max(0, Number.isFinite(amountPaid) ? amountPaid : 0);
  return Math.max(0, Math.round((total - paid) * 100) / 100);
}

export type ReminderBucket = 'upcoming' | 'overdue' | 'completed';

export function getReminderBucket(
  status: DbReminderStatus,
  dueDateIso: string,
  todayIso: string = getTodayIsoDate()
): ReminderBucket {
  if (status === 'completed' || status === 'dismissed') return 'completed';
  const normalizedDue = dueDateIso.slice(0, 10);
  if (normalizedDue < todayIso.slice(0, 10)) return 'overdue';
  return 'upcoming';
}

export function sanitizeIndianPhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function buildReminderWhatsAppUrl(phone: string, message: string): string | null {
  const normalized = sanitizeIndianPhoneForWhatsApp(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
}

export function buildHealthCheckupDraft(params: {
  deviceName: string;
  repairId: string;
  customerName: string;
  businessName: string;
  daysFromNow: number;
  baseDateIso?: string;
}): {
  reminderType: DbReminderType;
  title: string;
  message: string;
  dueDate: string;
} {
  const dueDate = addDaysToIsoDate(params.baseDateIso ?? getTodayIsoDate(), params.daysFromNow);
  const isBattery = params.daysFromNow === 30;
  const label =
    params.daysFromNow === 30
      ? '30-Day Post-Repair Checkup'
      : params.daysFromNow === 90
        ? '90-Day Health Checkup'
        : `${params.daysFromNow}-Day Service Checkup`;

  return {
    reminderType: isBattery ? 'battery_check' : 'service_due',
    title: `${label} — ${params.deviceName}`,
    message: `Hi ${params.customerName}, this is ${params.businessName}. It's time for a complimentary ${label.toLowerCase()} for your ${params.deviceName} (Repair #${params.repairId}). Reply to book a quick counter check!`,
    dueDate,
  };
}

export function computePendingBalanceFromJobs(jobs: RepairJob[]): number {
  let total = 0;
  for (const job of jobs) {
    if (job.status === 'Cancelled') continue;
    const { balance } = getPaymentBalance(job);
    if (balance > 0) total += balance;
  }
  return Math.round(total * 100) / 100;
}

export function slugifyBranchName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'branch'}-${suffix}`;
}

export function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as { code?: string; message?: string };
  const code = obj.code ?? '';
  const msg = (obj.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === '42703' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}
