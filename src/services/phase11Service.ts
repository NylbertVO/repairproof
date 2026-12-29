import {
  SEED_ADMIN_BUSINESSES,
  SEED_PLATFORM_SETTINGS,
  SEED_SUBSCRIPTION_PAYMENTS,
  SEED_SUBSCRIPTION_PLANS,
  SEED_SUPPORT_TICKETS,
} from '../data/phase11Seed';
import { supabase } from '../lib/supabase';
import type { Database } from '../types/database';
import type {
  AccountStatus,
  AdminBusinessSummary,
  BusinessSubscriptionInfo,
  PlanId,
  PlatformSettings,
  SubscriptionPayment,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
  SupportTicket,
  SupportTicketStatus,
} from '../types';
import {
  sanitizeSafeHttpOrDataImageUrl,
  validateUtrReference,
} from '../utils/phase11Helpers';

const LOCAL_SETTINGS_KEY = 'repairproof_phase11_platform_settings_v1';
const LOCAL_PLANS_KEY = 'repairproof_phase11_plans_v1';
const LOCAL_PAYMENTS_KEY = 'repairproof_phase11_payments_v1';
const LOCAL_TICKETS_KEY = 'repairproof_phase11_tickets_v1';
const LOCAL_BIZ_KEY = 'repairproof_phase11_businesses_v1';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42883' ||
    code === '42P01' ||
    code === '42703' ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function normalizeStatus(raw: unknown): AccountStatus {
  const v = String(raw ?? 'active');
  if (
    v === 'active' ||
    v === 'pending_review' ||
    v === 'paused' ||
    v === 'suspended' ||
    v === 'rejected'
  ) {
    return v;
  }
  return 'active';
}

function normalizePlanId(raw: unknown): PlanId {
  const v = String(raw ?? 'free');
  if (v === 'free' || v === 'starter' || v === 'pro' || v === 'enterprise') return v;
  return 'free';
}

function mapSettingsRow(row: Record<string, unknown>): PlatformSettings {
  return {
    id: Number(row.id ?? 1),
    paymentQrUrl: sanitizeSafeHttpOrDataImageUrl(
      typeof row.payment_qr_url === 'string' ? row.payment_qr_url : null
    ),
    upiId: typeof row.upi_id === 'string' ? row.upi_id : null,
    supportPhone: typeof row.support_phone === 'string' ? row.support_phone : null,
    supportWhatsapp: typeof row.support_whatsapp === 'string' ? row.support_whatsapp : null,
    supportEmail: typeof row.support_email === 'string' ? row.support_email : null,
    paymentInstructions: String(
      row.payment_instructions ?? SEED_PLATFORM_SETTINGS.paymentInstructions
    ),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapPlanRow(row: Record<string, unknown>): SubscriptionPlan {
  return {
    id: normalizePlanId(row.id),
    name: String(row.name ?? 'Free'),
    priceInr: Math.max(0, Number(row.price_inr ?? 0)),
    monthlyJobLimit:
      row.monthly_job_limit === null || row.monthly_job_limit === undefined
        ? null
        : Math.max(1, Number(row.monthly_job_limit)),
    features: Array.isArray(row.features) ? row.features.map(String) : [],
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapPaymentRow(row: Record<string, unknown>): SubscriptionPayment {
  const biz = row.businesses as Record<string, unknown> | null | undefined;
  const st = String(row.status ?? 'pending');
  return {
    id: String(row.id ?? ''),
    businessId: String(row.business_id ?? ''),
    businessName: biz && typeof biz.name === 'string' ? biz.name : undefined,
    planId: normalizePlanId(row.plan_id),
    amountInr: Math.max(0, Number(row.amount_inr ?? 0)),
    utrReference: String(row.utr_reference ?? ''),
    paymentNote: typeof row.payment_note === 'string' ? row.payment_note : null,
    status: (st === 'approved' || st === 'rejected' ? st : 'pending') as SubscriptionPaymentStatus,
    adminRemark: typeof row.admin_remark === 'string' ? row.admin_remark : null,
    periodStart: typeof row.period_start === 'string' ? row.period_start : null,
    periodEnd: typeof row.period_end === 'string' ? row.period_end : null,
    submittedBy: typeof row.submitted_by === 'string' ? row.submitted_by : null,
    reviewedBy: typeof row.reviewed_by === 'string' ? row.reviewed_by : null,
    reviewedAt: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapTicketRow(row: Record<string, unknown>): SupportTicket {
  const biz = row.businesses as Record<string, unknown> | null | undefined;
  const st = String(row.status ?? 'open');
  return {
    id: String(row.id ?? ''),
    businessId: String(row.business_id ?? ''),
    businessName: biz && typeof biz.name === 'string' ? biz.name : undefined,
    userId: typeof row.user_id === 'string' ? row.user_id : null,
    subject: String(row.subject ?? ''),
    message: String(row.message ?? ''),
    status: (st === 'in_progress' || st === 'resolved' ? st : 'open') as SupportTicketStatus,
    adminReply: typeof row.admin_reply === 'string' ? row.admin_reply : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function checkIsPlatformAdmin(): Promise<{
  isAdmin: boolean;
  isFallback: boolean;
}> {
  if (!supabase) return { isAdmin: false, isFallback: true };
  const { data, error } = await supabase.rpc('is_platform_admin');
  if (error) {
    if (isMissingSchemaError(error)) {
      return { isAdmin: false, isFallback: true };
    }
    return { isAdmin: false, isFallback: false };
  }
  return { isAdmin: Boolean(data), isFallback: false };
}

export async function fetchPlatformSettings(): Promise<{
  settings: PlatformSettings;
  isFallback: boolean;
}> {
  if (!supabase) {
    return { settings: readJson(LOCAL_SETTINGS_KEY, SEED_PLATFORM_SETTINGS), isFallback: true };
  }
  const { data, error } = await supabase
    .from('platform_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return { settings: readJson(LOCAL_SETTINGS_KEY, SEED_PLATFORM_SETTINGS), isFallback: true };
    }
    throw new Error(error.message);
  }
  if (!data) {
    return { settings: readJson(LOCAL_SETTINGS_KEY, SEED_PLATFORM_SETTINGS), isFallback: true };
  }
  return { settings: mapSettingsRow(data as Record<string, unknown>), isFallback: false };
}

export async function savePlatformSettings(
  patch: Omit<PlatformSettings, 'id' | 'updatedAt'>,
  isFallbackMode: boolean
): Promise<{ settings: PlatformSettings; isFallback: boolean }> {
  const safeQr = sanitizeSafeHttpOrDataImageUrl(patch.paymentQrUrl);
  const now = new Date().toISOString();
  const saveLocal = () => {
    const next: PlatformSettings = {
      id: 1,
      paymentQrUrl: safeQr,
      upiId: patch.upiId?.trim() || null,
      supportPhone: patch.supportPhone?.trim() || null,
      supportWhatsapp: patch.supportWhatsapp?.trim() || null,
      supportEmail: patch.supportEmail?.trim() || null,
      paymentInstructions:
        patch.paymentInstructions.trim() || SEED_PLATFORM_SETTINGS.paymentInstructions,
      updatedAt: now,
    };
    writeJson(LOCAL_SETTINGS_KEY, next);
    return { settings: next, isFallback: true };
  };

  if (!supabase || isFallbackMode) return saveLocal();

  const { data, error } = await supabase
    .from('platform_settings')
    .update({
      payment_qr_url: safeQr,
      upi_id: patch.upiId?.trim() || null,
      support_phone: patch.supportPhone?.trim() || null,
      support_whatsapp: patch.supportWhatsapp?.trim() || null,
      support_email: patch.supportEmail?.trim() || null,
      payment_instructions:
        patch.paymentInstructions.trim() || SEED_PLATFORM_SETTINGS.paymentInstructions,
      updated_at: now,
    })
    .eq('id', 1)
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) return saveLocal();
    throw new Error(error.message);
  }
  return { settings: mapSettingsRow(data as Record<string, unknown>), isFallback: false };
}

export async function listSubscriptionPlans(): Promise<{
  plans: SubscriptionPlan[];
  isFallback: boolean;
}> {
  if (!supabase) {
    return { plans: readJson(LOCAL_PLANS_KEY, SEED_SUBSCRIPTION_PLANS), isFallback: true };
  }
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { plans: readJson(LOCAL_PLANS_KEY, SEED_SUBSCRIPTION_PLANS), isFallback: true };
    }
    throw new Error(error.message);
  }
  if (!data || data.length === 0) {
    return { plans: readJson(LOCAL_PLANS_KEY, SEED_SUBSCRIPTION_PLANS), isFallback: true };
  }
  return {
    plans: data.map((row) => mapPlanRow(row as Record<string, unknown>)),
    isFallback: false,
  };
}

export async function updateSubscriptionPlan(
  plan: SubscriptionPlan,
  isFallbackMode: boolean
): Promise<{ plan: SubscriptionPlan; isFallback: boolean }> {
  const saveLocal = () => {
    const current = readJson<SubscriptionPlan[]>(LOCAL_PLANS_KEY, SEED_SUBSCRIPTION_PLANS);
    const next = current.map((p) => (p.id === plan.id ? plan : p));
    writeJson(LOCAL_PLANS_KEY, next);
    return { plan, isFallback: true };
  };

  if (!supabase || isFallbackMode) return saveLocal();

  const { data, error } = await supabase
    .from('subscription_plans')
    .update({
      name: plan.name.trim(),
      price_inr: Math.max(0, Math.round(plan.priceInr)),
      monthly_job_limit:
        plan.monthlyJobLimit === null ? null : Math.max(1, Math.round(plan.monthlyJobLimit)),
      features: plan.features,
      is_active: plan.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', plan.id)
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) return saveLocal();
    throw new Error(error.message);
  }
  return { plan: mapPlanRow(data as Record<string, unknown>), isFallback: false };
}

export async function fetchBusinessSubscriptionInfo(
  businessId: string | null,
  fallbackJobsCount = 0
): Promise<{ info: BusinessSubscriptionInfo; isFallback: boolean }> {
  const defaultInfo: BusinessSubscriptionInfo = {
    accountStatus: 'active',
    planTier: 'free',
    monthlyJobLimit: 30,
    subscriptionExpiresAt: null,
    isVerified: false,
    isFeatured: false,
    jobsUsedThisMonth: fallbackJobsCount,
  };

  if (!supabase || !businessId) {
    const localBusinesses = readJson<AdminBusinessSummary[]>(LOCAL_BIZ_KEY, []);
    const match = businessId ? localBusinesses.find((b) => b.id === businessId) : null;
    if (match) {
      return {
        isFallback: true,
        info: {
          accountStatus: match.accountStatus,
          planTier: match.planTier,
          monthlyJobLimit: match.monthlyJobLimit,
          subscriptionExpiresAt: match.subscriptionExpiresAt,
          isVerified: match.isVerified,
          isFeatured: match.isFeatured,
          jobsUsedThisMonth: fallbackJobsCount,
        },
      };
    }
    return { info: defaultInfo, isFallback: true };
  }

  const { data, error } = await supabase
    .from('businesses')
    .select(
      'account_status, plan_tier, monthly_job_limit, subscription_expires_at, is_verified, is_featured'
    )
    .eq('id', businessId)
    .maybeSingle();

  if (error || !data) {
    return { info: defaultInfo, isFallback: true };
  }

  let jobsUsed = fallbackJobsCount;
  const { data: countData, error: countErr } = await supabase.rpc(
    'get_business_monthly_job_count',
    { p_business_id: businessId }
  );
  if (!countErr && typeof countData === 'number') {
    jobsUsed = countData;
  }

  const r = data as Record<string, unknown>;
  return {
    isFallback: false,
    info: {
      accountStatus: normalizeStatus(r.account_status),
      planTier: normalizePlanId(r.plan_tier),
      monthlyJobLimit:
        r.monthly_job_limit === null || r.monthly_job_limit === undefined
          ? null
          : Number(r.monthly_job_limit),
      subscriptionExpiresAt:
        typeof r.subscription_expires_at === 'string' ? r.subscription_expires_at : null,
      isVerified: Boolean(r.is_verified),
      isFeatured: Boolean(r.is_featured),
      jobsUsedThisMonth: jobsUsed,
    },
  };
}

export async function listBusinessSubscriptionPayments(
  businessId: string | null
): Promise<{ payments: SubscriptionPayment[]; isFallback: boolean }> {
  const localFilter = () =>
    readJson<SubscriptionPayment[]>(LOCAL_PAYMENTS_KEY, SEED_SUBSCRIPTION_PAYMENTS).filter(
      (p) => !businessId || p.businessId === businessId
    );

  if (!supabase || !businessId) {
    return { payments: localFilter(), isFallback: true };
  }

  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) return { payments: localFilter(), isFallback: true };
    throw new Error(error.message);
  }
  return {
    payments: (data ?? []).map((r) => mapPaymentRow(r as Record<string, unknown>)),
    isFallback: false,
  };
}

export async function submitSubscriptionPayment(input: {
  businessId: string | null;
  businessName?: string;
  userId?: string | null;
  planId: PlanId;
  amountInr: number;
  utrReference: string;
  paymentNote?: string;
  isFallbackMode: boolean;
}): Promise<{ payment: SubscriptionPayment; isFallback: boolean }> {
  const err = validateUtrReference(input.utrReference);
  if (err) throw new Error(err);

  const cleanUtr = input.utrReference.trim().replace(/\s+/g, '');
  const cleanNote = input.paymentNote?.trim() || null;

  const saveLocal = () => {
    const payment: SubscriptionPayment = {
      id: `spay-${Date.now().toString(36)}`,
      businessId: input.businessId ?? 'preview-business',
      businessName: input.businessName,
      planId: input.planId,
      amountInr: Math.max(0, Math.round(input.amountInr)),
      utrReference: cleanUtr,
      paymentNote: cleanNote,
      status: 'pending',
      adminRemark: null,
      periodStart: null,
      periodEnd: null,
      submittedBy: input.userId ?? null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date().toISOString(),
    };
    const existing = readJson<SubscriptionPayment[]>(
      LOCAL_PAYMENTS_KEY,
      SEED_SUBSCRIPTION_PAYMENTS
    );
    writeJson(LOCAL_PAYMENTS_KEY, [payment, ...existing]);
    return { payment, isFallback: true };
  };

  if (!supabase || !input.businessId || input.isFallbackMode) return saveLocal();

  const { data, error } = await supabase
    .from('subscription_payments')
    .insert({
      business_id: input.businessId,
      plan_id: input.planId,
      amount_inr: Math.max(0, Math.round(input.amountInr)),
      utr_reference: cleanUtr,
      payment_note: cleanNote,
      status: 'pending',
      submitted_by: input.userId ?? null,
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) return saveLocal();
    throw new Error(error.message);
  }
  return { payment: mapPaymentRow(data as Record<string, unknown>), isFallback: false };
}

export async function listBusinessSupportTickets(
  businessId: string | null
): Promise<{ tickets: SupportTicket[]; isFallback: boolean }> {
  const localFilter = () =>
    readJson<SupportTicket[]>(LOCAL_TICKETS_KEY, SEED_SUPPORT_TICKETS).filter(
      (t) => !businessId || t.businessId === businessId
    );

  if (!supabase || !businessId) {
    return { tickets: localFilter(), isFallback: true };
  }

  const { data, error } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) return { tickets: localFilter(), isFallback: true };
    throw new Error(error.message);
  }
  return {
    tickets: (data ?? []).map((r) => mapTicketRow(r as Record<string, unknown>)),
    isFallback: false,
  };
}

export async function createSupportTicket(input: {
  businessId: string | null;
  businessName?: string;
  userId?: string | null;
  subject: string;
  message: string;
  isFallbackMode: boolean;
}): Promise<{ ticket: SupportTicket; isFallback: boolean }> {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (subject.length < 3) throw new Error('Subject must be at least 3 characters.');
  if (message.length < 5) throw new Error('Message must be at least 5 characters.');

  const saveLocal = () => {
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: `tkt-${Date.now().toString(36)}`,
      businessId: input.businessId ?? 'preview-business',
      businessName: input.businessName,
      userId: input.userId ?? null,
      subject,
      message,
      status: 'open',
      adminReply: null,
      createdAt: now,
      updatedAt: now,
    };
    const existing = readJson<SupportTicket[]>(LOCAL_TICKETS_KEY, SEED_SUPPORT_TICKETS);
    writeJson(LOCAL_TICKETS_KEY, [ticket, ...existing]);
    return { ticket, isFallback: true };
  };

  if (!supabase || !input.businessId || input.isFallbackMode) return saveLocal();

  const { data, error } = await supabase
    .from('support_tickets')
    .insert({
      business_id: input.businessId,
      user_id: input.userId ?? null,
      subject,
      message,
      status: 'open',
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) return saveLocal();
    throw new Error(error.message);
  }
  return { ticket: mapTicketRow(data as Record<string, unknown>), isFallback: false };
}

/* --------------------- Super Admin Operations --------------------- */

export async function adminListBusinesses(): Promise<{
  businesses: AdminBusinessSummary[];
  isFallback: boolean;
}> {
  if (!supabase) {
    return { businesses: readJson(LOCAL_BIZ_KEY, SEED_ADMIN_BUSINESSES), isFallback: true };
  }
  const { data, error } = await supabase
    .from('businesses')
    .select(
      'id, name, city, phone, email, account_status, plan_tier, monthly_job_limit, subscription_expires_at, is_verified, is_featured, created_at'
    )
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { businesses: readJson(LOCAL_BIZ_KEY, SEED_ADMIN_BUSINESSES), isFallback: true };
    }
    throw new Error(error.message);
  }

  const baseBusinesses: AdminBusinessSummary[] = (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      name: String(r.name ?? 'Unnamed Shop'),
      city: String(r.city ?? ''),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      accountStatus: normalizeStatus(r.account_status),
      planTier: normalizePlanId(r.plan_tier),
      monthlyJobLimit:
        r.monthly_job_limit === null || r.monthly_job_limit === undefined
          ? null
          : Number(r.monthly_job_limit),
      subscriptionExpiresAt:
        typeof r.subscription_expires_at === 'string' ? r.subscription_expires_at : null,
      isVerified: Boolean(r.is_verified),
      isFeatured: Boolean(r.is_featured),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    };
  });

  if (baseBusinesses.length === 0) {
    return { businesses: [], isFallback: false };
  }

  const client = supabase;

  // Fetch authoritative monthly job counts via SECURITY DEFINER RPC (permits is_platform_admin())
  const monthlyEntries = await Promise.all(
    baseBusinesses.map(async (biz): Promise<[string, number]> => {
      try {
        const { data: countVal, error: countErr } = await client.rpc(
          'get_business_monthly_job_count',
          { p_business_id: biz.id }
        );
        if (!countErr && typeof countVal === 'number') {
          return [biz.id, countVal];
        }
      } catch {
        // ignore single-shop RPC failure
      }
      return [biz.id, 0];
    })
  );
  const monthlyMap = new Map<string, number>(monthlyEntries);

  // Best-effort single aggregated query for all-time job counts across shops
  const allTimeMap = new Map<string, number>();
  let allTimeQuerySucceeded = false;
  try {
    const { data: jobRows, error: jobsErr } = await client
      .from('repair_jobs')
      .select('business_id');
    if (!jobsErr && Array.isArray(jobRows)) {
      allTimeQuerySucceeded = true;
      for (const jr of jobRows) {
        const bizId = String((jr as Record<string, unknown>).business_id ?? '');
        if (bizId) {
          allTimeMap.set(bizId, (allTimeMap.get(bizId) ?? 0) + 1);
        }
      }
    }
  } catch {
    // ignore if RLS blocks direct SELECT on repair_jobs for platform admin
  }

  const businesses: AdminBusinessSummary[] = baseBusinesses.map((biz) => {
    const monthlyUsed = monthlyMap.get(biz.id) ?? 0;
    const rawAllTime = allTimeQuerySucceeded ? allTimeMap.get(biz.id) ?? 0 : null;
    // Never show an inaccurate lower all-time count when RLS hides another shop's repair_jobs rows
    const totalJobsAllTime =
      rawAllTime === null || (rawAllTime === 0 && monthlyUsed > 0) ? null : rawAllTime;
    return {
      ...biz,
      monthlyJobsUsed: monthlyUsed,
      totalJobsAllTime,
    };
  });

  return { businesses, isFallback: false };
}

export async function adminUpdateBusiness(
  businessId: string,
  patch: Partial<
    Pick<
      AdminBusinessSummary,
      | 'accountStatus'
      | 'planTier'
      | 'monthlyJobLimit'
      | 'subscriptionExpiresAt'
      | 'isVerified'
      | 'isFeatured'
    >
  >,
  isFallbackMode: boolean
): Promise<void> {
  if (!supabase || isFallbackMode) {
    const current = readJson<AdminBusinessSummary[]>(LOCAL_BIZ_KEY, SEED_ADMIN_BUSINESSES);
    writeJson(
      LOCAL_BIZ_KEY,
      current.map((b) => (b.id === businessId ? { ...b, ...patch } : b))
    );
    return;
  }

  const dbPatch: Database['public']['Tables']['businesses']['Update'] = {};
  if (patch.accountStatus !== undefined) dbPatch.account_status = patch.accountStatus;
  if (patch.planTier !== undefined) dbPatch.plan_tier = patch.planTier;
  if (patch.monthlyJobLimit !== undefined) dbPatch.monthly_job_limit = patch.monthlyJobLimit;
  if (patch.subscriptionExpiresAt !== undefined)
    dbPatch.subscription_expires_at = patch.subscriptionExpiresAt;
  if (patch.isVerified !== undefined) dbPatch.is_verified = patch.isVerified;
  if (patch.isFeatured !== undefined) dbPatch.is_featured = patch.isFeatured;

  const { error } = await supabase.from('businesses').update(dbPatch).eq('id', businessId);
  if (error) throw new Error(error.message);
}

export async function adminListSubscriptionPayments(): Promise<{
  payments: SubscriptionPayment[];
  isFallback: boolean;
}> {
  if (!supabase) {
    return {
      payments: readJson(LOCAL_PAYMENTS_KEY, SEED_SUBSCRIPTION_PAYMENTS),
      isFallback: true,
    };
  }
  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*, businesses(name)')
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return {
        payments: readJson(LOCAL_PAYMENTS_KEY, SEED_SUBSCRIPTION_PAYMENTS),
        isFallback: true,
      };
    }
    throw new Error(error.message);
  }
  return {
    payments: (data ?? []).map((r) => mapPaymentRow(r as Record<string, unknown>)),
    isFallback: false,
  };
}

export async function adminApprovePayment(
  paymentId: string,
  days = 30,
  isFallbackMode = false
): Promise<void> {
  if (!supabase || isFallbackMode) {
    const payments = readJson<SubscriptionPayment[]>(
      LOCAL_PAYMENTS_KEY,
      SEED_SUBSCRIPTION_PAYMENTS
    );
    const plans = readJson<SubscriptionPlan[]>(LOCAL_PLANS_KEY, SEED_SUBSCRIPTION_PLANS);
    const businesses = readJson<AdminBusinessSummary[]>(LOCAL_BIZ_KEY, SEED_ADMIN_BUSINESSES);
    const target = payments.find((p) => p.id === paymentId);
    if (!target) throw new Error('Payment not found.');
    const plan = plans.find((pl) => pl.id === target.planId);
    const periodStart = new Date().toISOString().slice(0, 10);
    const expiry = new Date(Date.now() + days * 86_400_000);
    writeJson(
      LOCAL_PAYMENTS_KEY,
      payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'approved',
              periodStart,
              periodEnd: expiry.toISOString().slice(0, 10),
              reviewedAt: new Date().toISOString(),
            }
          : p
      )
    );
    writeJson(
      LOCAL_BIZ_KEY,
      businesses.map((b) =>
        b.id === target.businessId
          ? {
              ...b,
              planTier: target.planId,
              monthlyJobLimit: plan?.monthlyJobLimit ?? b.monthlyJobLimit,
              accountStatus: 'active',
              subscriptionExpiresAt: expiry.toISOString(),
            }
          : b
      )
    );
    return;
  }

  const { error } = await supabase.rpc('approve_subscription_payment', {
    p_payment_id: paymentId,
    p_days: days,
  });
  if (error) throw new Error(error.message);
}

export async function adminRejectPayment(
  paymentId: string,
  remark: string,
  isFallbackMode = false
): Promise<void> {
  if (!supabase || isFallbackMode) {
    const payments = readJson<SubscriptionPayment[]>(
      LOCAL_PAYMENTS_KEY,
      SEED_SUBSCRIPTION_PAYMENTS
    );
    writeJson(
      LOCAL_PAYMENTS_KEY,
      payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'rejected',
              adminRemark: remark.trim() || null,
              reviewedAt: new Date().toISOString(),
            }
          : p
      )
    );
    return;
  }

  const { error } = await supabase.rpc('reject_subscription_payment', {
    p_payment_id: paymentId,
    p_remark: remark.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function adminListSupportTickets(): Promise<{
  tickets: SupportTicket[];
  isFallback: boolean;
}> {
  if (!supabase) {
    return { tickets: readJson(LOCAL_TICKETS_KEY, SEED_SUPPORT_TICKETS), isFallback: true };
  }
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, businesses(name)')
    .order('updated_at', { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { tickets: readJson(LOCAL_TICKETS_KEY, SEED_SUPPORT_TICKETS), isFallback: true };
    }
    throw new Error(error.message);
  }
  return {
    tickets: (data ?? []).map((r) => mapTicketRow(r as Record<string, unknown>)),
    isFallback: false,
  };
}

export async function adminUpdateSupportTicket(
  ticketId: string,
  patch: { status: SupportTicketStatus; adminReply: string | null },
  isFallbackMode: boolean
): Promise<void> {
  const now = new Date().toISOString();
  if (!supabase || isFallbackMode) {
    const tickets = readJson<SupportTicket[]>(LOCAL_TICKETS_KEY, SEED_SUPPORT_TICKETS);
    writeJson(
      LOCAL_TICKETS_KEY,
      tickets.map((t) =>
        t.id === ticketId
          ? { ...t, status: patch.status, adminReply: patch.adminReply, updatedAt: now }
          : t
      )
    );
    return;
  }

  const { error } = await supabase
    .from('support_tickets')
    .update({
      status: patch.status,
      admin_reply: patch.adminReply?.trim() || null,
      updated_at: now,
    })
    .eq('id', ticketId);
  if (error) throw new Error(error.message);
}
