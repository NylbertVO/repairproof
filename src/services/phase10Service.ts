import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { RepairJob } from '../types';
import type {
  DbBusiness,
  DbDailyClosing,
  DbPaymentMethod,
  DbPurchasePaymentStatus,
  DbReminderChannel,
  DbReminderStatus,
  DbReminderType,
  DbServiceReminder,
  DbSupplier,
  DbSupplierPurchase,
} from '../types/database';
import {
  calculateCashVariance,
  computePendingBalanceFromJobs,
  derivePurchasePaymentStatus,
  getTodayIsoDate,
  isSchemaMissingError,
  slugifyBranchName,
} from '../utils/phase10Helpers';

export interface DaybookSummary {
  date: string;
  payments: {
    count: number;
    totalCollected: number;
    totalRefunded: number;
    cash: number;
    upi: number;
    card: number;
    bankTransfer: number;
    other: number;
  };
  supplierPurchases: {
    count: number;
    totalAmount: number;
    totalPaid: number;
    cashPaid: number;
  };
  jobs: {
    received: number;
    completed: number;
    delivered: number;
  };
  pendingBalance: number;
  expectedCashMovement: number;
  netCollected: number;
  dailyClosing: DbDailyClosing | null;
}

export interface ServiceReminderView extends DbServiceReminder {
  customerName?: string;
  customerPhone?: string;
  repairNumber?: string;
  deviceName?: string;
}

const LS_KEYS = {
  closings: 'repairproof_phase10_daily_closings_v1',
  suppliers: 'repairproof_phase10_suppliers_v1',
  purchases: 'repairproof_phase10_supplier_purchases_v1',
  reminders: 'repairproof_phase10_reminders_v1',
};

function readLocal<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, rows: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // ignore storage quota errors
  }
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function buildLocalDaybookSummary(
  businessId: string,
  dateIso: string,
  jobs: RepairJob[]
): DaybookSummary {
  let cash = 0;
  let upi = 0;
  let card = 0;
  let bankTransfer = 0;
  let other = 0;
  let count = 0;

  for (const job of jobs) {
    for (const p of job.payments) {
      if (p.paidAt.slice(0, 10) !== dateIso) continue;
      count += 1;
      if (p.method === 'Cash') cash += p.amount;
      else if (p.method === 'UPI') upi += p.amount;
      else if (p.method === 'Card') card += p.amount;
      else if (p.method === 'Bank Transfer') bankTransfer += p.amount;
      else other += p.amount;
    }
  }

  const totalCollected = cash + upi + card + bankTransfer + other;
  const purchases = readLocal<DbSupplierPurchase>(LS_KEYS.purchases, []).filter(
    (p) => p.business_id === businessId && p.purchase_date === dateIso
  );
  const purchasesTotal = purchases.reduce((sum, p) => sum + toNum(p.total_amount), 0);
  const purchasesPaid = purchases.reduce((sum, p) => sum + toNum(p.amount_paid), 0);
  const cashPaid = purchases
    .filter((p) => p.payment_method === 'Cash')
    .reduce((sum, p) => sum + toNum(p.amount_paid), 0);

  const closings = readLocal<DbDailyClosing>(LS_KEYS.closings, []);
  const existing =
    closings.find((c) => c.business_id === businessId && c.closing_date === dateIso) ?? null;

  return {
    date: dateIso,
    payments: {
      count,
      totalCollected,
      totalRefunded: 0,
      cash,
      upi,
      card,
      bankTransfer,
      other,
    },
    supplierPurchases: {
      count: purchases.length,
      totalAmount: purchasesTotal,
      totalPaid: purchasesPaid,
      cashPaid,
    },
    jobs: {
      received: jobs.filter((j) => j.createdAt.slice(0, 10) === dateIso).length,
      completed: jobs.filter((j) => j.status === 'Ready for Pickup' || j.status === 'Delivered').length,
      delivered: jobs.filter((j) => j.status === 'Delivered').length,
    },
    pendingBalance: computePendingBalanceFromJobs(jobs),
    expectedCashMovement: cash - cashPaid,
    netCollected: totalCollected - purchasesPaid,
    dailyClosing: existing,
  };
}

// ---------------------------------------------------------------------------
// 1. Day-Book / Cash Counter Closing
// ---------------------------------------------------------------------------

export async function fetchDaybookSummary(
  businessId: string,
  dateIso: string,
  jobsFallback: RepairJob[]
): Promise<{ summary: DaybookSummary; isFallback: boolean; error: string | null }> {
  const pendingBalance = computePendingBalanceFromJobs(jobsFallback);
  if (!isSupabaseConfigured || !supabase || !businessId) {
    return {
      summary: buildLocalDaybookSummary(businessId || 'local', dateIso, jobsFallback),
      isFallback: true,
      error: null,
    };
  }

  const { data, error } = await supabase.rpc('get_daybook_summary', {
    p_business_id: businessId,
    p_date: dateIso,
  });

  if (error) {
    if (isSchemaMissingError(error)) {
      return {
        summary: buildLocalDaybookSummary(businessId, dateIso, jobsFallback),
        isFallback: true,
        error: null,
      };
    }
    return {
      summary: buildLocalDaybookSummary(businessId, dateIso, jobsFallback),
      isFallback: false,
      error: error.message,
    };
  }

  const raw = (data ?? {}) as Record<string, unknown>;
  const pay = (raw.payments ?? {}) as Record<string, unknown>;
  const sup = (raw.supplier_purchases ?? {}) as Record<string, unknown>;
  const jobStats = (raw.jobs ?? {}) as Record<string, unknown>;
  const closing = (raw.daily_closing ?? null) as DbDailyClosing | null;

  return {
    summary: {
      date: String(raw.date ?? dateIso),
      payments: {
        count: toNum(pay.count),
        totalCollected: toNum(pay.total_collected),
        totalRefunded: toNum(pay.total_refunded),
        cash: toNum(pay.cash),
        upi: toNum(pay.upi),
        card: toNum(pay.card),
        bankTransfer: toNum(pay.bank_transfer),
        other: toNum(pay.other),
      },
      supplierPurchases: {
        count: toNum(sup.count),
        totalAmount: toNum(sup.total_amount),
        totalPaid: toNum(sup.total_paid),
        cashPaid: toNum(sup.cash_paid),
      },
      jobs: {
        received: toNum(jobStats.received),
        completed: toNum(jobStats.completed),
        delivered: toNum(jobStats.delivered),
      },
      pendingBalance,
      expectedCashMovement: toNum(raw.expected_cash_movement),
      netCollected: toNum(raw.net_collected),
      dailyClosing: closing
        ? {
            ...closing,
            opening_cash: toNum(closing.opening_cash),
            cash_collected: toNum(closing.cash_collected),
            upi_collected: toNum(closing.upi_collected),
            card_collected: toNum(closing.card_collected),
            bank_transfer_collected: toNum(closing.bank_transfer_collected),
            other_collected: toNum(closing.other_collected),
            total_expenses: toNum(closing.total_expenses),
            expected_closing_cash: toNum(closing.expected_closing_cash),
            actual_closing_cash: toNum(closing.actual_closing_cash),
            cash_variance: toNum(closing.cash_variance),
          }
        : null,
    },
    isFallback: false,
    error: null,
  };
}

export async function listDailyClosings(
  businessId: string
): Promise<{ rows: DbDailyClosing[]; isFallback: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !businessId) {
    const rows = readLocal<DbDailyClosing>(LS_KEYS.closings, [])
      .filter((r) => r.business_id === (businessId || 'local'))
      .sort((a, b) => b.closing_date.localeCompare(a.closing_date));
    return { rows, isFallback: true, error: null };
  }

  const { data, error } = await supabase
    .from('daily_closings')
    .select('*')
    .eq('business_id', businessId)
    .order('closing_date', { ascending: false })
    .limit(60);

  if (error) {
    if (isSchemaMissingError(error)) {
      const rows = readLocal<DbDailyClosing>(LS_KEYS.closings, [])
        .filter((r) => r.business_id === businessId)
        .sort((a, b) => b.closing_date.localeCompare(a.closing_date));
      return { rows, isFallback: true, error: null };
    }
    return { rows: [], isFallback: false, error: error.message };
  }

  return {
    rows: (data ?? []).map((c) => ({
      ...c,
      opening_cash: toNum(c.opening_cash),
      cash_collected: toNum(c.cash_collected),
      upi_collected: toNum(c.upi_collected),
      card_collected: toNum(c.card_collected),
      bank_transfer_collected: toNum(c.bank_transfer_collected),
      other_collected: toNum(c.other_collected),
      total_expenses: toNum(c.total_expenses),
      expected_closing_cash: toNum(c.expected_closing_cash),
      actual_closing_cash: toNum(c.actual_closing_cash),
      cash_variance: toNum(c.cash_variance),
    })),
    isFallback: false,
    error: null,
  };
}

export async function saveDailyClosing(input: {
  businessId: string;
  userId: string | null;
  closingDate: string;
  openingCash: number;
  cashCollected: number;
  upiCollected: number;
  cardCollected: number;
  bankTransferCollected: number;
  otherCollected: number;
  totalExpenses: number;
  actualClosingCash: number;
  notes?: string;
  isFallbackMode?: boolean;
}): Promise<DbDailyClosing> {
  const { expectedCash, variance } = calculateCashVariance(
    input.openingCash,
    input.cashCollected,
    input.totalExpenses,
    input.actualClosingCash
  );
  const now = new Date().toISOString();

  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const biz = input.businessId || 'local';
    const existing = readLocal<DbDailyClosing>(LS_KEYS.closings, []);
    const idx = existing.findIndex(
      (r) => r.business_id === biz && r.closing_date === input.closingDate
    );
    const saved: DbDailyClosing = {
      id: idx >= 0 ? existing[idx].id : `dc-${Date.now()}`,
      business_id: biz,
      closing_date: input.closingDate,
      opening_cash: input.openingCash,
      cash_collected: input.cashCollected,
      upi_collected: input.upiCollected,
      card_collected: input.cardCollected,
      bank_transfer_collected: input.bankTransferCollected,
      other_collected: input.otherCollected,
      total_expenses: input.totalExpenses,
      expected_closing_cash: expectedCash,
      actual_closing_cash: input.actualClosingCash,
      cash_variance: variance,
      notes: input.notes?.trim() || null,
      closed_by: input.userId,
      closed_at: now,
      created_at: idx >= 0 ? existing[idx].created_at : now,
      updated_at: now,
    };
    const next = [...existing];
    if (idx >= 0) next[idx] = saved;
    else next.unshift(saved);
    writeLocal(LS_KEYS.closings, next);
    return saved;
  }

  const { data, error } = await supabase
    .from('daily_closings')
    .upsert(
      {
        business_id: input.businessId,
        closing_date: input.closingDate,
        opening_cash: input.openingCash,
        cash_collected: input.cashCollected,
        upi_collected: input.upiCollected,
        card_collected: input.cardCollected,
        bank_transfer_collected: input.bankTransferCollected,
        other_collected: input.otherCollected,
        total_expenses: input.totalExpenses,
        expected_closing_cash: expectedCash,
        actual_closing_cash: input.actualClosingCash,
        cash_variance: variance,
        notes: input.notes?.trim() || null,
        closed_by: input.userId,
        closed_at: now,
      },
      { onConflict: 'business_id,closing_date' }
    )
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------------------
// 2. Suppliers & Supplier Purchases
// ---------------------------------------------------------------------------

export async function listSuppliers(
  businessId: string
): Promise<{ rows: DbSupplier[]; isFallback: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !businessId) {
    const rows = readLocal<DbSupplier>(LS_KEYS.suppliers, []).filter(
      (s) => s.business_id === (businessId || 'local')
    );
    return { rows, isFallback: true, error: null };
  }

  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .eq('business_id', businessId)
    .order('name', { ascending: true });

  if (error) {
    if (isSchemaMissingError(error)) {
      const rows = readLocal<DbSupplier>(LS_KEYS.suppliers, []).filter(
        (s) => s.business_id === businessId
      );
      return { rows, isFallback: true, error: null };
    }
    return { rows: [], isFallback: false, error: error.message };
  }

  return { rows: data ?? [], isFallback: false, error: null };
}

export async function saveSupplier(input: {
  id?: string;
  businessId: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstNumber?: string;
  address?: string;
  notes?: string;
  isActive?: boolean;
  isFallbackMode?: boolean;
}): Promise<DbSupplier> {
  const now = new Date().toISOString();
  const payload = {
    name: input.name.trim(),
    contact_person: input.contactPerson?.trim() || null,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    gst_number: input.gstNumber?.trim().toUpperCase() || null,
    address: input.address?.trim() || null,
    notes: input.notes?.trim() || null,
    is_active: input.isActive !== false,
  };

  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const biz = input.businessId || 'local';
    const existing = readLocal<DbSupplier>(LS_KEYS.suppliers, []);
    if (input.id) {
      const next = existing.map((s) =>
        s.id === input.id ? { ...s, ...payload, updated_at: now } : s
      );
      writeLocal(LS_KEYS.suppliers, next);
      return next.find((s) => s.id === input.id)!;
    }
    const created: DbSupplier = {
      id: `sup-${Date.now()}`,
      business_id: biz,
      ...payload,
      created_at: now,
      updated_at: now,
    };
    writeLocal(LS_KEYS.suppliers, [created, ...existing]);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('suppliers')
      .update(payload)
      .eq('id', input.id)
      .eq('business_id', input.businessId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase
    .from('suppliers')
    .insert({ business_id: input.businessId, ...payload })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteSupplier(
  supplierId: string,
  businessId: string,
  isFallbackMode?: boolean
): Promise<void> {
  if (isFallbackMode || !isSupabaseConfigured || !supabase) {
    const existing = readLocal<DbSupplier>(LS_KEYS.suppliers, []);
    writeLocal(
      LS_KEYS.suppliers,
      existing.filter((s) => s.id !== supplierId)
    );
    return;
  }
  const { error } = await supabase
    .from('suppliers')
    .delete()
    .eq('id', supplierId)
    .eq('business_id', businessId);
  if (error) throw new Error(error.message);
}

export async function listSupplierPurchases(
  businessId: string
): Promise<{ rows: DbSupplierPurchase[]; isFallback: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !businessId) {
    const rows = readLocal<DbSupplierPurchase>(LS_KEYS.purchases, [])
      .filter((p) => p.business_id === (businessId || 'local'))
      .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date));
    return { rows, isFallback: true, error: null };
  }

  const { data, error } = await supabase
    .from('supplier_purchases')
    .select('*')
    .eq('business_id', businessId)
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    if (isSchemaMissingError(error)) {
      const rows = readLocal<DbSupplierPurchase>(LS_KEYS.purchases, [])
        .filter((p) => p.business_id === businessId)
        .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date));
      return { rows, isFallback: true, error: null };
    }
    return { rows: [], isFallback: false, error: error.message };
  }

  return {
    rows: (data ?? []).map((p) => ({
      ...p,
      quantity: toNum(p.quantity),
      unit_cost: toNum(p.unit_cost),
      gst_amount: toNum(p.gst_amount),
      total_amount: toNum(p.total_amount),
      amount_paid: toNum(p.amount_paid),
    })),
    isFallback: false,
    error: null,
  };
}

export async function createSupplierPurchase(input: {
  businessId: string;
  userId: string | null;
  supplierId: string;
  invoiceNumber?: string;
  purchaseDate: string;
  itemDescription: string;
  quantity: number;
  unitCost: number;
  gstAmount: number;
  totalAmount: number;
  amountPaid: number;
  paymentMethod: DbPaymentMethod;
  notes?: string;
  isFallbackMode?: boolean;
}): Promise<DbSupplierPurchase> {
  const safeTotal = Math.max(0, Math.round(input.totalAmount * 100) / 100);
  const safePaid = Math.min(safeTotal, Math.max(0, Math.round(input.amountPaid * 100) / 100));
  const status: DbPurchasePaymentStatus = derivePurchasePaymentStatus(safeTotal, safePaid);
  const now = new Date().toISOString();

  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const created: DbSupplierPurchase = {
      id: `pur-${Date.now()}`,
      business_id: input.businessId || 'local',
      supplier_id: input.supplierId,
      spare_part_id: null,
      invoice_number: input.invoiceNumber?.trim() || null,
      purchase_date: input.purchaseDate,
      item_description: input.itemDescription.trim(),
      quantity: Math.max(1, Math.round(input.quantity)),
      unit_cost: Math.max(0, input.unitCost),
      gst_amount: Math.max(0, input.gstAmount),
      total_amount: safeTotal,
      payment_status: status,
      amount_paid: safePaid,
      payment_method: input.paymentMethod,
      notes: input.notes?.trim() || null,
      recorded_by: input.userId,
      created_at: now,
      updated_at: now,
    };
    const existing = readLocal<DbSupplierPurchase>(LS_KEYS.purchases, []);
    writeLocal(LS_KEYS.purchases, [created, ...existing]);
    return created;
  }

  const { data, error } = await supabase
    .from('supplier_purchases')
    .insert({
      business_id: input.businessId,
      supplier_id: input.supplierId,
      invoice_number: input.invoiceNumber?.trim() || null,
      purchase_date: input.purchaseDate,
      item_description: input.itemDescription.trim(),
      quantity: Math.max(1, Math.round(input.quantity)),
      unit_cost: Math.max(0, input.unitCost),
      gst_amount: Math.max(0, input.gstAmount),
      total_amount: safeTotal,
      payment_status: status,
      amount_paid: safePaid,
      payment_method: input.paymentMethod,
      notes: input.notes?.trim() || null,
      recorded_by: input.userId,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    ...data,
    quantity: toNum(data.quantity),
    unit_cost: toNum(data.unit_cost),
    gst_amount: toNum(data.gst_amount),
    total_amount: toNum(data.total_amount),
    amount_paid: toNum(data.amount_paid),
  };
}

export async function recordSupplierPurchasePayment(input: {
  purchase: DbSupplierPurchase;
  businessId: string;
  additionalAmount: number;
  paymentMethod: DbPaymentMethod;
  note?: string;
  isFallbackMode?: boolean;
}): Promise<DbSupplierPurchase> {
  const addAmt = Math.max(0, Math.round(input.additionalAmount * 100) / 100);
  const newPaid = Math.min(
    input.purchase.total_amount,
    Math.round((input.purchase.amount_paid + addAmt) * 100) / 100
  );
  const newStatus = derivePurchasePaymentStatus(input.purchase.total_amount, newPaid);
  const stamp = `${getTodayIsoDate()}: Paid ₹${addAmt} via ${input.paymentMethod}${input.note?.trim() ? ` (${input.note.trim()})` : ''}`;
  const mergedNotes = input.purchase.notes ? `${input.purchase.notes} | ${stamp}` : stamp;
  const now = new Date().toISOString();

  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const existing = readLocal<DbSupplierPurchase>(LS_KEYS.purchases, []);
    const next = existing.map((p) =>
      p.id === input.purchase.id
        ? {
            ...p,
            amount_paid: newPaid,
            payment_status: newStatus,
            payment_method: input.paymentMethod,
            notes: mergedNotes,
            updated_at: now,
          }
        : p
    );
    writeLocal(LS_KEYS.purchases, next);
    return next.find((p) => p.id === input.purchase.id)!;
  }

  const { data, error } = await supabase
    .from('supplier_purchases')
    .update({
      amount_paid: newPaid,
      payment_status: newStatus,
      payment_method: input.paymentMethod,
      notes: mergedNotes,
    })
    .eq('id', input.purchase.id)
    .eq('business_id', input.businessId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    ...data,
    quantity: toNum(data.quantity),
    unit_cost: toNum(data.unit_cost),
    gst_amount: toNum(data.gst_amount),
    total_amount: toNum(data.total_amount),
    amount_paid: toNum(data.amount_paid),
  };
}

// ---------------------------------------------------------------------------
// 3. Service Reminders
// ---------------------------------------------------------------------------

export async function listServiceReminders(
  businessId: string
): Promise<{ rows: ServiceReminderView[]; isFallback: boolean; error: string | null }> {
  if (!isSupabaseConfigured || !supabase || !businessId) {
    const rows = readLocal<ServiceReminderView>(LS_KEYS.reminders, [])
      .filter((r) => r.business_id === (businessId || 'local'))
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    return { rows, isFallback: true, error: null };
  }

  const { data, error } = await supabase
    .from('service_reminders')
    .select('*')
    .eq('business_id', businessId)
    .order('due_date', { ascending: true });

  if (error) {
    if (isSchemaMissingError(error)) {
      const rows = readLocal<ServiceReminderView>(LS_KEYS.reminders, [])
        .filter((r) => r.business_id === businessId)
        .sort((a, b) => a.due_date.localeCompare(b.due_date));
      return { rows, isFallback: true, error: null };
    }
    return { rows: [], isFallback: false, error: error.message };
  }

  return { rows: data ?? [], isFallback: false, error: null };
}

export async function createServiceReminder(input: {
  businessId: string;
  userId: string | null;
  repairJobId?: string | null;
  customerId?: string | null;
  reminderType: DbReminderType;
  title: string;
  message?: string;
  dueDate: string;
  channel?: DbReminderChannel;
  customerName?: string;
  customerPhone?: string;
  repairNumber?: string;
  deviceName?: string;
  isFallbackMode?: boolean;
}): Promise<ServiceReminderView> {
  const now = new Date().toISOString();
  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const created: ServiceReminderView = {
      id: `rem-${Date.now()}`,
      business_id: input.businessId || 'local',
      repair_job_id: input.repairJobId ?? null,
      customer_id: input.customerId ?? null,
      reminder_type: input.reminderType,
      title: input.title.trim(),
      message: input.message?.trim() || null,
      due_date: input.dueDate,
      channel: input.channel ?? 'whatsapp',
      status: 'pending',
      sent_at: null,
      created_by: input.userId,
      created_at: now,
      updated_at: now,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      repairNumber: input.repairNumber,
      deviceName: input.deviceName,
    };
    const existing = readLocal<ServiceReminderView>(LS_KEYS.reminders, []);
    writeLocal(LS_KEYS.reminders, [created, ...existing]);
    return created;
  }

  const { data, error } = await supabase
    .from('service_reminders')
    .insert({
      business_id: input.businessId,
      repair_job_id: input.repairJobId ?? null,
      customer_id: input.customerId ?? null,
      reminder_type: input.reminderType,
      title: input.title.trim(),
      message: input.message?.trim() || null,
      due_date: input.dueDate,
      channel: input.channel ?? 'whatsapp',
      status: 'pending',
      created_by: input.userId,
    })
    .select('*')
    .single();

  if (error) {
    if (isSchemaMissingError(error)) {
      return createServiceReminder({ ...input, isFallbackMode: true });
    }
    throw new Error(error.message);
  }
  return {
    ...data,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    repairNumber: input.repairNumber,
    deviceName: input.deviceName,
  };
}

export async function updateServiceReminderStatus(input: {
  id: string;
  businessId: string;
  status: DbReminderStatus;
  markSent?: boolean;
  isFallbackMode?: boolean;
}): Promise<DbServiceReminder> {
  const now = new Date().toISOString();
  const patch: { status: DbReminderStatus; sent_at?: string } = { status: input.status };
  if (input.markSent) patch.sent_at = now;

  if (input.isFallbackMode || !isSupabaseConfigured || !supabase) {
    const existing = readLocal<ServiceReminderView>(LS_KEYS.reminders, []);
    const next = existing.map((r) =>
      r.id === input.id ? { ...r, ...patch, updated_at: now } : r
    );
    writeLocal(LS_KEYS.reminders, next);
    return next.find((r) => r.id === input.id)!;
  }

  const { data, error } = await supabase
    .from('service_reminders')
    .update(patch)
    .eq('id', input.id)
    .eq('business_id', input.businessId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteServiceReminder(
  id: string,
  businessId: string,
  isFallbackMode?: boolean
): Promise<void> {
  if (isFallbackMode || !isSupabaseConfigured || !supabase) {
    const existing = readLocal<ServiceReminderView>(LS_KEYS.reminders, []);
    writeLocal(
      LS_KEYS.reminders,
      existing.filter((r) => r.id !== id)
    );
    return;
  }
  const { error } = await supabase
    .from('service_reminders')
    .delete()
    .eq('id', id)
    .eq('business_id', businessId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// 4. Multi-Branch Creation
// ---------------------------------------------------------------------------

export async function createBranchWorkspace(input: {
  parentBusinessId: string;
  ownerUserId: string;
  name: string;
  branchLabel: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}): Promise<{ business: DbBusiness | null; error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    const fakeBranch: DbBusiness = {
      id: `branch-${Date.now()}`,
      name: input.name.trim(),
      slug: slugifyBranchName(input.name),
      phone: input.phone?.trim() ?? '',
      email: input.email?.trim() ?? '',
      address: input.address?.trim() ?? '',
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      pincode: input.pincode?.trim() || null,
      parent_business_id: input.parentBusinessId,
      branch_label: input.branchLabel.trim() || null,
      logo_url: null,
      currency: 'INR',
      created_at: new Date().toISOString(),
    };
    return { business: fakeBranch, error: null };
  }

  const { data: branchBiz, error: bizError } = await supabase
    .from('businesses')
    .insert({
      name: input.name.trim(),
      slug: slugifyBranchName(`${input.name} ${input.branchLabel}`),
      phone: input.phone?.trim() ?? '',
      email: input.email?.trim() ?? '',
      address: input.address?.trim() ?? '',
      address_line: input.address?.trim() || null,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      pincode: input.pincode?.trim() || null,
      parent_business_id: input.parentBusinessId,
      branch_label: input.branchLabel.trim() || null,
      currency: 'INR',
    })
    .select('*')
    .single();

  if (bizError) {
    const msg = (bizError.message ?? '').toLowerCase();
    if (bizError.code === '42501' || msg.includes('row-level security')) {
      return {
        business: null,
        error:
          'Direct client INSERT into businesses is blocked by RLS policy in migration 001. Add a SECURITY DEFINER RPC (e.g., create_branch_workspace) or an owner INSERT policy with parent_business_id in Supabase SQL Editor to enable multi-branch creation from the browser.',
      };
    }
    return { business: null, error: bizError.message };
  }

  const { error: memberError } = await supabase.from('business_members').insert({
    business_id: branchBiz.id,
    user_id: input.ownerUserId,
    role: 'owner',
  });

  if (memberError) {
    return {
      business: branchBiz,
      error: `Branch created, but linking owner membership failed: ${memberError.message}`,
    };
  }

  return { business: branchBiz, error: null };
}
