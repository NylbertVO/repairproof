import type {
  DashboardKPIs,
  EstimateItem,
  Payment,
  PaymentStatus,
  RepairJob,
  RepairPriority,
  RepairStatus,
  Technician,
} from '../types';

export function formatINR(amount: number, includeDecimals = false): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(safeAmount);
}

export function formatShortDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

export function calculateEstimateTotals(
  items: EstimateItem[],
  gstRate: number
): { subtotal: number; gstAmount: number; totalAmount: number } {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
    0
  );
  const safeRate = Math.max(0, gstRate);
  const gstAmount = Math.round((subtotal * safeRate) / 100);
  const totalAmount = subtotal + gstAmount;
  return { subtotal, gstAmount, totalAmount };
}

export function getPaidAmount(payments: Payment[]): number {
  return payments.reduce((sum, p) => sum + Math.max(0, p.amount), 0);
}

export function getJobBillableAmount(job: RepairJob): number {
  if (job.finalCost && job.finalCost > 0) return job.finalCost;
  if (job.approval && job.approval.totalAmount > 0) return job.approval.totalAmount;
  return job.estimatedCost;
}

export function getPaymentBalance(job: RepairJob): {
  billable: number;
  paid: number;
  balance: number;
  status: PaymentStatus;
} {
  const billable = job.status === 'Cancelled' ? 0 : getJobBillableAmount(job);
  const paid = getPaidAmount(job.payments);
  const balance = Math.max(0, billable - paid);
  let status: PaymentStatus = 'Unpaid';
  if (billable === 0 || (paid >= billable && billable > 0)) {
    status = 'Paid';
  } else if (paid > 0) {
    status = 'Partial';
  }
  return { billable, paid, balance, status };
}

export function isActiveRepairStatus(status: RepairStatus): boolean {
  return status !== 'Delivered' && status !== 'Cancelled';
}

export function computeDashboardKPIs(jobs: RepairJob[]): DashboardKPIs {
  let activeRepairs = 0;
  let completed = 0;
  let pendingApprovals = 0;
  let pendingPayments = 0;
  let totalRevenue = 0;
  let pendingPaymentAmount = 0;

  for (const job of jobs) {
    if (isActiveRepairStatus(job.status)) {
      activeRepairs += 1;
    }
    if (job.status === 'Delivered' || job.status === 'Ready for Pickup') {
      completed += 1;
    }
    if (
      job.status === 'Awaiting Approval' ||
      job.status === 'Estimate Sent' ||
      (job.approval.status === 'pending' && job.status !== 'Cancelled' && job.status !== 'Delivered')
    ) {
      if (job.status === 'Awaiting Approval' || job.status === 'Estimate Sent') {
        pendingApprovals += 1;
      }
    }

    const { paid, balance } = getPaymentBalance(job);
    totalRevenue += paid;
    if (job.status !== 'Cancelled' && balance > 0) {
      pendingPayments += 1;
      pendingPaymentAmount += balance;
    }
  }

  return {
    totalJobs: jobs.length,
    activeRepairs,
    completed,
    pendingApprovals,
    pendingPayments,
    totalRevenue,
    pendingPaymentAmount,
  };
}

export interface TechnicianWorkload {
  technician: Technician;
  activeCount: number;
  awaitingPartsCount: number;
  readyOrDeliveredCount: number;
  totalAssigned: number;
  revenueHandled: number;
}

export function computeTechnicianWorkloads(
  technicians: Technician[],
  jobs: RepairJob[]
): TechnicianWorkload[] {
  return technicians.map((technician) => {
    const assigned = jobs.filter((job) => job.technicianId === technician.id);
    const activeCount = assigned.filter((j) => isActiveRepairStatus(j.status)).length;
    const awaitingPartsCount = assigned.filter((j) => j.status === 'Waiting for Parts').length;
    const readyOrDeliveredCount = assigned.filter(
      (j) => j.status === 'Ready for Pickup' || j.status === 'Delivered'
    ).length;
    const revenueHandled = assigned.reduce((sum, j) => sum + getPaidAmount(j.payments), 0);
    return {
      technician,
      activeCount,
      awaitingPartsCount,
      readyOrDeliveredCount,
      totalAssigned: assigned.length,
      revenueHandled,
    };
  });
}

export function computeAverageTurnaroundDays(jobs: RepairJob[]): number {
  const finished = jobs.filter((j) => j.completedAt);
  if (finished.length === 0) return 0;
  const totalDays = finished.reduce((sum, job) => {
    const start = new Date(job.createdAt).getTime();
    const end = new Date(job.completedAt as string).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) return sum;
    return sum + (end - start) / (1000 * 60 * 60 * 24);
  }, 0);
  return Math.round((totalDays / finished.length) * 10) / 10;
}

export interface JobFilters {
  query: string;
  status: RepairStatus | 'All';
  priority: RepairPriority | 'All';
  technicianId: string | 'All';
}

export function filterJobs(
  jobs: RepairJob[],
  filters: JobFilters,
  customerMap: Record<string, { name: string; phone: string }>
): RepairJob[] {
  const normalizedQuery = filters.query.trim().toLowerCase();
  return jobs.filter((job) => {
    if (filters.status !== 'All' && job.status !== filters.status) return false;
    if (filters.priority !== 'All' && job.priority !== filters.priority) return false;
    if (filters.technicianId !== 'All') {
      if (filters.technicianId === 'unassigned') {
        if (job.technicianId !== null) return false;
      } else if (job.technicianId !== filters.technicianId) {
        return false;
      }
    }
    if (normalizedQuery.length > 0) {
      const customer = customerMap[job.customerId];
      const haystack = [
        job.repairId,
        job.deviceName,
        job.brand,
        job.model,
        job.serialOrImei,
        job.reportedIssue,
        customer?.name ?? '',
        customer?.phone ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }
    return true;
  });
}

export function generateNextRepairId(existingJobs: RepairJob[], year = 2026): string {
  const prefix = `RP-${year}-`;
  let maxSeq = 0;
  for (const job of existingJobs) {
    if (job.repairId.startsWith(prefix)) {
      const seq = Number.parseInt(job.repairId.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateTrackingToken(repairId: string): string {
  const cleanId = repairId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const suffix = Math.random().toString(36).slice(2, 6);
  return `trk-${cleanId}-${suffix}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  date.setDate(date.getDate() + days);
  return date.toISOString();
}
