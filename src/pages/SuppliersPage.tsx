import {
  IndianRupee,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Shield,
  Trash2,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Modal } from '../components/ui/Modal';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createSupplierPurchase,
  deleteSupplier,
  listSupplierPurchases,
  listSuppliers,
  recordSupplierPurchasePayment,
  saveSupplier,
} from '../services/phase10Service';
import type { DbPaymentMethod, DbSupplier, DbSupplierPurchase } from '../types/database';
import {
  formatPurchaseStatusLabel,
  getPurchaseBalanceDue,
  getTodayIsoDate,
} from '../utils/phase10Helpers';
import { formatINR, formatShortDate } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

const STATUS_BADGE: Record<'Paid' | 'Partial' | 'Pending', string> = {
  Paid: 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]',
  Partial: 'bg-amber-500/18 border-amber-400/45 text-amber-200',
  Pending: 'bg-rose-500/16 border-rose-400/40 text-rose-200',
};

const PAYMENT_METHODS: DbPaymentMethod[] = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'];

export function SuppliersPage() {
  const { business, currentRole } = useAppState();
  const { activeBusiness, user } = useAuth();
  const { showToast } = useToast();
  const businessId = activeBusiness?.id ?? business.id;

  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases');
  const [suppliers, setSuppliers] = useState<DbSupplier[]>([]);
  const [purchases, setPurchases] = useState<DbSupplierPurchase[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<DbSupplier | null>(null);
  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstNumber: '',
    address: '',
    notes: '',
  });
  const [savingSup, setSavingSup] = useState(false);

  // Purchase modal
  const [purModalOpen, setPurModalOpen] = useState(false);
  const [purForm, setPurForm] = useState({
    supplierId: '',
    invoiceNumber: '',
    purchaseDate: getTodayIsoDate(),
    itemDescription: '',
    quantity: '1',
    unitCost: '',
    gstAmount: '0',
    totalAmount: '',
    amountPaid: '',
    paymentMethod: 'UPI' as DbPaymentMethod,
    notes: '',
  });
  const [savingPur, setSavingPur] = useState(false);

  // Follow-up payment modal
  const [payTarget, setPayTarget] = useState<DbSupplierPurchase | null>(null);
  const [followPayAmount, setFollowPayAmount] = useState('');
  const [followPayMethod, setFollowPayMethod] = useState<DbPaymentMethod>('UPI');
  const [followPayNote, setFollowPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [supRes, purRes] = await Promise.all([
        listSuppliers(businessId),
        listSupplierPurchases(businessId),
      ]);
      setSuppliers(supRes.rows);
      setPurchases(purRes.rows);
      setIsFallback(supRes.isFallback || purRes.isFallback);
      if (supRes.error) setErrorMsg(supRes.error);
      else if (purRes.error) setErrorMsg(purRes.error);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load supplier ledger.');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const supplierMap = useMemo(() => {
    const map = new Map<string, DbSupplier>();
    for (const s of suppliers) map.set(s.id, s);
    return map;
  }, [suppliers]);

  const totals = useMemo(() => {
    const totalBilled = purchases.reduce((sum, p) => sum + p.total_amount, 0);
    const totalPaid = purchases.reduce((sum, p) => sum + p.amount_paid, 0);
    return {
      totalBilled,
      totalPaid,
      totalDue: Math.max(0, totalBilled - totalPaid),
    };
  }, [purchases]);

  if (currentRole !== 'owner') {
    return (
      <DashboardLayout>
        <div className={`${CARD_CLS} p-10 text-center max-w-xl mx-auto mt-8`}>
          <Shield className="w-8 h-8 text-[#9AC44B] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Owner Access Required</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            Vendor records, wholesale costs, and supplier invoice payments are restricted to workspace owners.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSupForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      gstNumber: '',
      address: '',
      notes: '',
    });
    setSupModalOpen(true);
  };

  const openEditSupplier = (s: DbSupplier) => {
    setEditingSupplier(s);
    setSupForm({
      name: s.name,
      contactPerson: s.contact_person ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      gstNumber: s.gst_number ?? '',
      address: s.address ?? '',
      notes: s.notes ?? '',
    });
    setSupModalOpen(true);
  };

  const handleSaveSupplier = async (e: FormEvent) => {
    e.preventDefault();
    if (supForm.name.trim().length < 2) {
      setErrorMsg('Supplier name must be at least 2 characters.');
      return;
    }
    setSavingSup(true);
    setErrorMsg('');
    try {
      const saved = await saveSupplier({
        id: editingSupplier?.id,
        businessId,
        ...supForm,
        isFallbackMode: isFallback,
      });
      setSuppliers((prev) => {
        if (editingSupplier) return prev.map((s) => (s.id === saved.id ? saved : s));
        return [...prev, saved].sort((a, b) => a.name.localeCompare(b.name));
      });
      setSupModalOpen(false);
      showToast({
        variant: 'success',
        title: editingSupplier ? 'Supplier updated' : 'Supplier added',
        description: saved.name,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setSavingSup(false);
    }
  };

  const handleDeleteSupplier = async (s: DbSupplier) => {
    setErrorMsg('');
    try {
      await deleteSupplier(s.id, businessId, isFallback);
      setSuppliers((prev) => prev.filter((item) => item.id !== s.id));
      showToast({ variant: 'success', title: 'Supplier removed', description: s.name });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Cannot delete supplier with existing purchase invoices.'
      );
    }
  };

  const openLogPurchase = () => {
    setPurForm({
      supplierId: suppliers[0]?.id ?? '',
      invoiceNumber: '',
      purchaseDate: getTodayIsoDate(),
      itemDescription: '',
      quantity: '1',
      unitCost: '',
      gstAmount: '0',
      totalAmount: '',
      amountPaid: '0',
      paymentMethod: 'UPI',
      notes: '',
    });
    setPurModalOpen(true);
  };

  const handleSavePurchase = async (e: FormEvent) => {
    e.preventDefault();
    if (!purForm.supplierId) {
      setErrorMsg('Select a supplier first (add one in the Suppliers tab if empty).');
      return;
    }
    if (purForm.itemDescription.trim().length < 2) {
      setErrorMsg('Enter an items summary (at least 2 characters).');
      return;
    }
    const qty = Math.max(1, Number.parseInt(purForm.quantity, 10) || 1);
    const unit = Number.parseFloat(purForm.unitCost) || 0;
    const gst = Number.parseFloat(purForm.gstAmount) || 0;
    const computedTotal =
      purForm.totalAmount.trim() !== ''
        ? Number.parseFloat(purForm.totalAmount) || 0
        : qty * unit + gst;
    const paid = Number.parseFloat(purForm.amountPaid) || 0;

    setSavingPur(true);
    setErrorMsg('');
    try {
      const created = await createSupplierPurchase({
        businessId,
        userId: user?.id ?? null,
        supplierId: purForm.supplierId,
        invoiceNumber: purForm.invoiceNumber,
        purchaseDate: purForm.purchaseDate,
        itemDescription: purForm.itemDescription,
        quantity: qty,
        unitCost: unit,
        gstAmount: gst,
        totalAmount: computedTotal,
        amountPaid: paid,
        paymentMethod: purForm.paymentMethod,
        notes: purForm.notes,
        isFallbackMode: isFallback,
      });
      setPurchases((prev) => [created, ...prev]);
      setPurModalOpen(false);
      showToast({
        variant: 'success',
        title: 'Purchase invoice logged',
        description: `${created.invoice_number || created.item_description} — ${formatINR(created.total_amount)}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to log supplier purchase.');
    } finally {
      setSavingPur(false);
    }
  };

  const handleFollowUpPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = Number.parseFloat(followPayAmount) || 0;
    if (amt <= 0) {
      setErrorMsg('Enter a payment amount greater than ₹0.');
      return;
    }
    setSavingPay(true);
    setErrorMsg('');
    try {
      const updated = await recordSupplierPurchasePayment({
        purchase: payTarget,
        businessId,
        additionalAmount: amt,
        paymentMethod: followPayMethod,
        note: followPayNote,
        isFallbackMode: isFallback,
      });
      setPurchases((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setPayTarget(null);
      setFollowPayAmount('');
      setFollowPayNote('');
      showToast({
        variant: 'success',
        title: 'Supplier payment recorded',
        description: `New status: ${formatPurchaseStatusLabel(updated.payment_status)}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record supplier payment.');
    } finally {
      setSavingPay(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5FA1CF]">
              Wholesale Parts &amp; Vendor Accounts
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
              Suppliers &amp; Purchase Ledger
            </h2>
            <p className="text-sm text-[#E5F1F9]/68 mt-1">
              Track vendor directories, spare-part invoices, partial payments, and pending balances.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openAddSupplier}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] cursor-pointer"
            >
              <Truck className="w-4 h-4 text-[#5FA1CF]" />
              Add Supplier
            </button>
            <button
              type="button"
              onClick={openLogPurchase}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold shadow-[0_0_20px_rgba(154,196,75,0.28)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Log Invoice
            </button>
          </div>
        </div>

        {isFallback && (
          <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
            Preview ledger: run migration{' '}
            <span className="font-mono">008_phase10_enterprise_and_super_admin.sql</span> in
            Supabase SQL Editor to persist suppliers and purchase invoices in PostgreSQL.
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-xs text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {/* KPI Totals */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className={`${CARD_CLS} p-4`}>
            <span className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/55">
              Total Billed
            </span>
            <p className="font-mono text-2xl font-bold text-[#F8FCFF] mt-1 tabular-nums">
              {formatINR(totals.totalBilled)}
            </p>
          </div>
          <div className={`${CARD_CLS} border-[#9AC44B]/30 p-4`}>
            <span className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/55">
              Total Paid
            </span>
            <p className="font-mono text-2xl font-bold text-[#9AC44B] mt-1 tabular-nums">
              {formatINR(totals.totalPaid)}
            </p>
          </div>
          <div className={`${CARD_CLS} border-rose-400/25 p-4`}>
            <span className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/55">
              Balance Payable
            </span>
            <p className="font-mono text-2xl font-bold text-rose-300 mt-1 tabular-nums">
              {formatINR(totals.totalDue)}
            </p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('purchases')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
              tab === 'purchases'
                ? 'bg-[#9AC44B] text-[#0E2115] border-[#9AC44B]'
                : 'bg-[#0E2115] text-[#E5F1F9]/75 border-[#E5F1F9]/[0.14]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Purchase Ledger ({purchases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
              tab === 'suppliers'
                ? 'bg-[#9AC44B] text-[#0E2115] border-[#9AC44B]'
                : 'bg-[#0E2115] text-[#E5F1F9]/75 border-[#E5F1F9]/[0.14]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Suppliers ({suppliers.length})
          </button>
        </div>

        {loading ? (
          <div className={`${CARD_CLS} p-12 text-center text-sm text-[#E5F1F9]/65`}>
            Loading supplier ledger…
          </div>
        ) : tab === 'purchases' ? (
          <section className={`${CARD_CLS} overflow-hidden`}>
            {purchases.length === 0 ? (
              <p className="p-10 text-center text-sm text-[#E5F1F9]/60">
                No supplier invoices logged yet. Add a supplier and click &ldquo;Log Invoice&rdquo;.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0B1B11]/70 text-[#E5F1F9]/60 uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Date / Invoice #</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Items Summary</th>
                      <th className="px-4 py-3">Total ₹</th>
                      <th className="px-4 py-3">Paid ₹</th>
                      <th className="px-4 py-3">Balance Due ₹</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5F1F9]/[0.08]">
                    {purchases.map((p) => {
                      const label = formatPurchaseStatusLabel(p.payment_status);
                      const due = getPurchaseBalanceDue(p.total_amount, p.amount_paid);
                      const supName = supplierMap.get(p.supplier_id)?.name ?? 'Supplier';
                      return (
                        <tr key={p.id} className="hover:bg-[#E5F1F9]/[0.03]">
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-mono text-[#F8FCFF]">{p.invoice_number || '—'}</p>
                            <p className="text-[11px] text-[#E5F1F9]/52">
                              {formatShortDate(p.purchase_date)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#F8FCFF]">{supName}</td>
                          <td className="px-4 py-3.5 text-[#E5F1F9]/82 max-w-[240px]">
                            <p className="truncate">{p.item_description}</p>
                            <p className="text-[11px] text-[#E5F1F9]/50">Qty {p.quantity}</p>
                          </td>
                          <td className="px-4 py-3.5 font-mono tabular-nums text-[#F8FCFF]">
                            {formatINR(p.total_amount)}
                          </td>
                          <td className="px-4 py-3.5 font-mono tabular-nums text-[#9AC44B]">
                            {formatINR(p.amount_paid)}
                          </td>
                          <td className="px-4 py-3.5 font-mono tabular-nums font-semibold text-rose-300">
                            {formatINR(due)}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[label]}`}
                            >
                              {label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {due > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(p);
                                  setFollowPayAmount(String(due));
                                  setFollowPayMethod('UPI');
                                  setFollowPayNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5FA1CF]/18 hover:bg-[#5FA1CF]/28 border border-[#5FA1CF]/40 text-[11px] font-semibold text-[#E5F1F9] cursor-pointer"
                              >
                                <IndianRupee className="w-3 h-3 text-[#9AC44B]" />
                                Record Payment
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#E5F1F9]/45">Settled</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.length === 0 ? (
              <div className={`${CARD_CLS} md:col-span-2 lg:col-span-3 p-10 text-center text-sm text-[#E5F1F9]/60`}>
                No suppliers added yet. Click &ldquo;Add Supplier&rdquo; to build your vendor directory.
              </div>
            ) : (
              suppliers.map((s) => (
                <article key={s.id} className={`${CARD_CLS} p-5 flex flex-col justify-between gap-4`}>
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#F8FCFF]">{s.name}</h3>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditSupplier(s)}
                          aria-label={`Edit ${s.name}`}
                          className="p-1.5 rounded-lg text-[#E5F1F9]/60 hover:text-[#5FA1CF] hover:bg-[#5FA1CF]/12 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSupplier(s)}
                          aria-label={`Delete ${s.name}`}
                          className="p-1.5 rounded-lg text-[#E5F1F9]/60 hover:text-rose-300 hover:bg-rose-500/12 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {s.contact_person && (
                      <p className="text-xs text-[#E5F1F9]/75">{s.contact_person}</p>
                    )}
                    {s.phone && (
                      <p className="flex items-center gap-1.5 text-xs text-[#5FA1CF] font-mono">
                        <Phone className="w-3 h-3" /> {s.phone}
                      </p>
                    )}
                    {s.gst_number && (
                      <p className="text-[11px] font-mono text-[#E5F1F9]/60">
                        GSTIN: {s.gst_number}
                      </p>
                    )}
                    {s.address && <p className="text-xs text-[#E5F1F9]/58">{s.address}</p>}
                  </div>
                </article>
              ))
            )}
          </section>
        )}
      </div>

      {/* Add/Edit Supplier Modal */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
        description="Save wholesale parts vendors and GST details."
      >
        <form onSubmit={(e) => void handleSaveSupplier(e)} className="space-y-3.5">
          <div>
            <label htmlFor="sup-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Supplier Name *
            </label>
            <input
              id="sup-name"
              required
              value={supForm.name}
              onChange={(e) => setSupForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Metro Spare Parts Hub"
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-contact" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Contact Person
              </label>
              <input
                id="sup-contact"
                value={supForm.contactPerson}
                onChange={(e) => setSupForm((p) => ({ ...p, contactPerson: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="sup-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Phone
              </label>
              <input
                id="sup-phone"
                value={supForm.phone}
                onChange={(e) => setSupForm((p) => ({ ...p, phone: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Email
              </label>
              <input
                id="sup-email"
                type="email"
                value={supForm.email}
                onChange={(e) => setSupForm((p) => ({ ...p, email: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="sup-gst" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                GSTIN
              </label>
              <input
                id="sup-gst"
                value={supForm.gstNumber}
                onChange={(e) => setSupForm((p) => ({ ...p, gstNumber: e.target.value }))}
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="sup-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Address
            </label>
            <input
              id="sup-addr"
              value={supForm.address}
              onChange={(e) => setSupForm((p) => ({ ...p, address: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSupModalOpen(false)}
              className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingSup}
              className="px-5 py-2 rounded-xl bg-[#9AC44B] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
            >
              {savingSup ? 'Saving…' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Purchase Invoice Modal */}
      <Modal
        open={purModalOpen}
        onClose={() => setPurModalOpen(false)}
        title="Log Supplier Invoice"
        description="Record parts purchases and initial payment status."
      >
        <form onSubmit={(e) => void handleSavePurchase(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pur-sup" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Supplier *
              </label>
              <select
                id="pur-sup"
                required
                value={purForm.supplierId}
                onChange={(e) => setPurForm((p) => ({ ...p, supplierId: e.target.value }))}
                className={INPUT_CLS}
              >
                <option value="">Select supplier…</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pur-inv" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Invoice #
              </label>
              <input
                id="pur-inv"
                value={purForm.invoiceNumber}
                onChange={(e) => setPurForm((p) => ({ ...p, invoiceNumber: e.target.value }))}
                placeholder="INV-2026-101"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="pur-items" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Items Summary *
            </label>
            <input
              id="pur-items"
              required
              value={purForm.itemDescription}
              onChange={(e) => setPurForm((p) => ({ ...p, itemDescription: e.target.value }))}
              placeholder="e.g., 5x iPhone 15 OLED displays, 3x Dell batteries"
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="pur-qty" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Qty
              </label>
              <input
                id="pur-qty"
                type="number"
                min="1"
                value={purForm.quantity}
                onChange={(e) => setPurForm((p) => ({ ...p, quantity: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="pur-unit" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Unit Cost (₹)
              </label>
              <input
                id="pur-unit"
                type="number"
                min="0"
                step="0.01"
                value={purForm.unitCost}
                onChange={(e) => setPurForm((p) => ({ ...p, unitCost: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="pur-gst" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                GST (₹)
              </label>
              <input
                id="pur-gst"
                type="number"
                min="0"
                step="0.01"
                value={purForm.gstAmount}
                onChange={(e) => setPurForm((p) => ({ ...p, gstAmount: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pur-total" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Total Amount (₹)
              </label>
              <input
                id="pur-total"
                type="number"
                min="0"
                step="0.01"
                value={purForm.totalAmount}
                onChange={(e) => setPurForm((p) => ({ ...p, totalAmount: e.target.value }))}
                placeholder="Auto if blank"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="pur-paid" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Amount Paid (₹)
              </label>
              <input
                id="pur-paid"
                type="number"
                min="0"
                step="0.01"
                value={purForm.amountPaid}
                onChange={(e) => setPurForm((p) => ({ ...p, amountPaid: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="pur-method" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Method
              </label>
              <select
                id="pur-method"
                value={purForm.paymentMethod}
                onChange={(e) =>
                  setPurForm((p) => ({ ...p, paymentMethod: e.target.value as DbPaymentMethod }))
                }
                className={INPUT_CLS}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pur-date" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Invoice Date
            </label>
            <input
              id="pur-date"
              type="date"
              value={purForm.purchaseDate}
              onChange={(e) => setPurForm((p) => ({ ...p, purchaseDate: e.target.value }))}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPurModalOpen(false)}
              className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPur}
              className="px-5 py-2 rounded-xl bg-[#9AC44B] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
            >
              {savingPur ? 'Saving…' : 'Save Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Follow-up Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Record Follow-up Payment"
        description={
          payTarget
            ? `Balance due on ${payTarget.invoice_number || payTarget.item_description}: ${formatINR(getPurchaseBalanceDue(payTarget.total_amount, payTarget.amount_paid))}`
            : ''
        }
      >
        <form onSubmit={(e) => void handleFollowUpPayment(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fp-amt" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Payment Amount (₹) *
              </label>
              <input
                id="fp-amt"
                type="number"
                min="1"
                step="0.01"
                required
                value={followPayAmount}
                onChange={(e) => setFollowPayAmount(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="fp-method" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Method
              </label>
              <select
                id="fp-method"
                value={followPayMethod}
                onChange={(e) => setFollowPayMethod(e.target.value as DbPaymentMethod)}
                className={INPUT_CLS}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="fp-note" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              UTR / Note (optional)
            </label>
            <input
              id="fp-note"
              value={followPayNote}
              onChange={(e) => setFollowPayNote(e.target.value)}
              placeholder="e.g., NEFT ref 884210"
              className={INPUT_CLS}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPay}
              className="px-5 py-2 rounded-xl bg-[#9AC44B] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
            >
              {savingPay ? 'Recording…' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
