import { supabase } from '../lib/supabase';
import type {
  BusinessReportPayload,
  CustomerPortalRepair,
  EstimateItem,
  EstimateVersion,
  PaymentMethod,
  PortalPaymentSummary,
  PortalWarrantyInfo,
  RepairStatus,
} from '../types';
import { fromDbPhotoCategory } from '../utils/evidenceHelpers';
import type { ReportDateRange } from '../utils/phase6Helpers';

function parseLineItems(raw: unknown): EstimateItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry, idx) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const t = obj.type;
    return {
      id: typeof obj.id === 'string' ? obj.id : `li-${idx + 1}`,
      description: typeof obj.description === 'string' ? obj.description : 'Repair item',
      type: t === 'labor' || t === 'diagnostic' ? t : 'part',
      quantity: Math.max(1, Number(obj.quantity) || 1),
      unitPrice: Math.max(0, Number(obj.unit_price ?? obj.unitPrice) || 0),
    };
  });
}

export function mapPaymentSummaryFromRpc(raw: unknown): PortalPaymentSummary | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const rawPayments = Array.isArray(obj.payments) ? obj.payments : [];
  const statusStr = String(obj.payment_status ?? 'Unpaid');
  return {
    totalBillable: Number(obj.total_billable) || 0,
    totalPaid: Number(obj.total_paid) || 0,
    balanceDue: Number(obj.balance_due) || 0,
    paymentStatus:
      statusStr === 'Paid' || statusStr === 'Partial' ? statusStr : 'Unpaid',
    payments: rawPayments.map((p, idx) => {
      const entry = (p ?? {}) as Record<string, unknown>;
      return {
        id: typeof entry.id === 'string' ? entry.id : `pm-${idx}`,
        amount: Number(entry.amount) || 0,
        method: String(entry.method ?? 'UPI'),
        status: String(entry.status ?? 'Paid'),
        referenceNote:
          typeof entry.reference_note === 'string' ? entry.reference_note : undefined,
        paidAt:
          typeof entry.paid_at === 'string' ? entry.paid_at : new Date().toISOString(),
      };
    }),
  };
}

export function mapWarrantyFromRpc(raw: unknown): PortalWarrantyInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    id: String(obj.id ?? ''),
    durationDays: Number(obj.duration_days) || 0,
    startDate: String(obj.start_date ?? ''),
    expiryDate: String(obj.expiry_date ?? ''),
    coveredComponents: String(obj.covered_components ?? ''),
    exclusions: typeof obj.exclusions === 'string' ? obj.exclusions : undefined,
    terms: typeof obj.terms === 'string' ? obj.terms : undefined,
    status: obj.status === 'active' ? 'active' : 'expired',
  };
}

/**
 * Record a payment in Supabase `payments` table (owner-only RLS enforced).
 */
export async function recordDbPayment(
  businessId: string,
  repairJobId: string,
  payload: {
    amount: number;
    method: PaymentMethod;
    referenceNote?: string;
    status?: 'Pending' | 'Partial' | 'Paid' | 'Refunded';
  }
) {
  if (!supabase) throw new Error('Supabase not configured');
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('payments')
    .insert({
      business_id: businessId,
      repair_job_id: repairJobId,
      amount: payload.amount,
      method: payload.method,
      status: payload.status ?? 'Paid',
      reference_note: payload.referenceNote?.trim() || null,
      recorded_by: userData.user?.id ?? null,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Upsert warranty certificate in Supabase `warranties` table (owner-only RLS enforced).
 */
export async function upsertDbWarranty(
  businessId: string,
  repairJobId: string,
  payload: {
    durationDays: number;
    startDate: string;
    expiryDate: string;
    coveredComponents: string;
    exclusions?: string;
    terms?: string;
  }
) {
  if (!supabase) throw new Error('Supabase not configured');
  const { data, error } = await supabase
    .from('warranties')
    .upsert(
      {
        business_id: businessId,
        repair_job_id: repairJobId,
        duration_days: Math.max(0, Math.floor(payload.durationDays)),
        start_date: payload.startDate.slice(0, 10),
        expiry_date: payload.expiryDate.slice(0, 10),
        covered_components: payload.coveredComponents.trim(),
        exclusions: payload.exclusions?.trim() || null,
        terms: payload.terms?.trim() || null,
      },
      { onConflict: 'repair_job_id' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Fetch authenticated customer's repair jobs via `get_my_customer_repairs()` RPC.
 */
export async function fetchMyCustomerRepairs(): Promise<{
  status: 'ok' | 'rpc_missing' | 'error';
  repairs: CustomerPortalRepair[];
  error?: string;
}> {
  if (!supabase) {
    return { status: 'rpc_missing', repairs: [] };
  }

  const { data, error } = await supabase.rpc('get_my_customer_repairs');
  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      msg.includes('could not find the function') ||
      msg.includes('does not exist')
    ) {
      return { status: 'rpc_missing', repairs: [] };
    }
    return { status: 'error', repairs: [], error: error.message };
  }

  const rows = Array.isArray(data) ? data : [];
  const repairs: CustomerPortalRepair[] = rows.map((raw) => {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const biz = (obj.business ?? {}) as Record<string, unknown>;
    const job = (obj.job ?? {}) as Record<string, unknown>;
    const latestRaw = (obj.latest_approval ?? null) as Record<string, unknown> | null;
    const updatesRaw = Array.isArray(obj.updates) ? obj.updates : [];
    const photosRaw = Array.isArray(obj.photos) ? obj.photos : [];

    const latestApproval: EstimateVersion | null = latestRaw
      ? {
          id: String(latestRaw.id ?? ''),
          jobId: String(obj.repair_job_id ?? ''),
          estimateVersion: Number(latestRaw.estimate_version) || 1,
          lineItems: parseLineItems(latestRaw.line_items),
          estimatedAmount: Number(latestRaw.estimated_amount) || 0,
          decision:
            latestRaw.decision === 'approved' || latestRaw.decision === 'rejected'
              ? latestRaw.decision
              : 'pending',
          customerNote:
            typeof latestRaw.customer_note === 'string'
              ? latestRaw.customer_note
              : undefined,
          decidedAt:
            typeof latestRaw.decided_at === 'string' ? latestRaw.decided_at : undefined,
          createdAt:
            typeof latestRaw.created_at === 'string'
              ? latestRaw.created_at
              : new Date().toISOString(),
        }
      : null;

    return {
      repairJobId: String(obj.repair_job_id ?? ''),
      customerName: typeof obj.customer_name === 'string' ? obj.customer_name : 'Customer',
      business: {
        name: String(biz.name ?? 'RepairProof Service Center'),
        phone: String(biz.phone ?? ''),
        logoUrl: typeof biz.logo_url === 'string' ? biz.logo_url : null,
        address: String(biz.address_line ?? biz.address ?? ''),
        city: typeof biz.city === 'string' ? biz.city : undefined,
        state: typeof biz.state === 'string' ? biz.state : undefined,
        pincode: typeof biz.pincode === 'string' ? biz.pincode : undefined,
        latitude: typeof biz.latitude === 'number' ? biz.latitude : null,
        longitude: typeof biz.longitude === 'number' ? biz.longitude : null,
        googleMapsUrl:
          typeof biz.google_maps_url === 'string' ? biz.google_maps_url : null,
        gstNumber: typeof biz.gst_number === 'string' ? biz.gst_number : null,
        taxRatePercent: Number(biz.tax_rate_percent) || 0,
      },
      job: {
        repairNumber: String(job.repair_number ?? ''),
        deviceType: job.device_type === 'Laptop' ? 'Laptop' : 'Smartphone',
        deviceName: String(job.device_name ?? 'Device'),
        brand: String(job.brand ?? ''),
        model: String(job.model ?? ''),
        reportedIssue: String(job.reported_issue ?? ''),
        accessoriesReceived: Array.isArray(job.accessories_received)
          ? job.accessories_received.map(String)
          : [],
        status: (typeof job.status === 'string' ? job.status : 'Received') as RepairStatus,
        estimatedCost: Number(job.estimated_cost) || 0,
        finalCost: typeof job.final_cost === 'number' ? job.final_cost : null,
        expectedCompletionAt:
          typeof job.expected_completion_at === 'string'
            ? job.expected_completion_at
            : null,
        createdAt:
          typeof job.created_at === 'string'
            ? job.created_at
            : new Date().toISOString(),
      },
      latestApproval,
      updates: updatesRaw.map((u, idx) => {
        const entry = (u ?? {}) as Record<string, unknown>;
        return {
          id: typeof entry.id === 'string' ? entry.id : `upd-${idx}`,
          status: (typeof entry.status === 'string'
            ? entry.status
            : 'Received') as RepairStatus,
          note: String(entry.note ?? ''),
          createdAt:
            typeof entry.created_at === 'string'
              ? entry.created_at
              : new Date().toISOString(),
        };
      }),
      photos: photosRaw.map((p, idx) => {
        const entry = (p ?? {}) as Record<string, unknown>;
        return {
          id: typeof entry.id === 'string' ? entry.id : `ph-${idx}`,
          category: fromDbPhotoCategory(String(entry.category ?? 'before')),
          description: String(entry.description ?? 'Bench evidence photo'),
          mimeType: typeof entry.mime_type === 'string' ? entry.mime_type : null,
          createdAt:
            typeof entry.created_at === 'string'
              ? entry.created_at
              : new Date().toISOString(),
        };
      }),
      paymentSummary: mapPaymentSummaryFromRpc(obj.payment_summary),
      warranty: mapWarrantyFromRpc(obj.warranty),
    };
  });

  return { status: 'ok', repairs };
}

/**
 * Submit an estimate decision directly from the logged-in customer portal.
 */
export async function submitCustomerAccountEstimateDecision(
  repairJobId: string,
  estimateVersion: number,
  decision: 'approved' | 'rejected',
  customerNote?: string
) {
  if (!supabase) {
    return { status: 'error', message: 'Supabase is not configured.' };
  }
  const { data, error } = await supabase.rpc('customer_submit_estimate_decision', {
    p_repair_job_id: repairJobId,
    p_estimate_version: estimateVersion,
    p_decision: decision,
    p_customer_note: customerNote?.trim() || null,
  });
  if (error || !data || typeof data !== 'object') {
    return { status: 'error', message: error?.message ?? 'Unable to record decision.' };
  }
  const obj = data as Record<string, unknown>;
  return {
    status: String(obj.status ?? 'error'),
    message: typeof obj.message === 'string' ? obj.message : undefined,
    decidedAt: typeof obj.decided_at === 'string' ? obj.decided_at : undefined,
    newJobStatus:
      typeof obj.new_job_status === 'string'
        ? (obj.new_job_status as RepairStatus)
        : undefined,
  };
}

/**
 * Fetch owner-only SQL-aggregated business reports via `get_business_reports`.
 */
export async function fetchSqlBusinessReports(
  businessId: string,
  range: ReportDateRange
): Promise<{ status: 'ok' | 'rpc_missing' | 'error'; data?: BusinessReportPayload; error?: string }> {
  if (!supabase) return { status: 'rpc_missing' };
  const days = range === '7d' ? 7 : range === '30d' ? 30 : null;
  const { data, error } = await supabase.rpc('get_business_reports', {
    p_business_id: businessId,
    p_days: days,
  });
  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      msg.includes('could not find the function') ||
      msg.includes('does not exist')
    ) {
      return { status: 'rpc_missing' };
    }
    return { status: 'error', error: error.message };
  }
  const obj = (data ?? {}) as Record<string, unknown>;
  const mapArr = <T,>(val: unknown, fn: (item: Record<string, unknown>) => T): T[] =>
    Array.isArray(val) ? val.map((x) => fn((x ?? {}) as Record<string, unknown>)) : [];

  return {
    status: 'ok',
    data: {
      totalJobs: Number(obj.total_jobs) || 0,
      completedJobs: Number(obj.completed_jobs) || 0,
      pendingJobs: Number(obj.pending_jobs) || 0,
      cancelledJobs: Number(obj.cancelled_jobs) || 0,
      totalRevenue: Number(obj.total_revenue) || 0,
      pendingPayments: Number(obj.pending_payments) || 0,
      avgTurnaroundHours: Number(obj.avg_turnaround_hours) || 0,
      statusCounts: mapArr(obj.status_counts, (s) => ({
        status: String(s.status ?? ''),
        count: Number(s.count) || 0,
      })),
      paymentMethods: mapArr(obj.payment_methods, (pm) => ({
        method: String(pm.method ?? ''),
        amount: Number(pm.amount) || 0,
        count: Number(pm.count) || 0,
      })),
      categories: mapArr(obj.categories, (c) => ({
        category: String(c.category ?? ''),
        count: Number(c.count) || 0,
        value: Number(c.value) || 0,
      })),
      technicianWorkload: mapArr(obj.technician_workload, (t) => ({
        technicianId: String(t.technician_id ?? ''),
        name: String(t.name ?? ''),
        specialization: String(t.specialization ?? ''),
        assigned: Number(t.assigned) || 0,
        active: Number(t.active) || 0,
        waitingParts: Number(t.waiting_parts) || 0,
        completed: Number(t.completed) || 0,
        collected: Number(t.collected) || 0,
      })),
    },
  };
}
