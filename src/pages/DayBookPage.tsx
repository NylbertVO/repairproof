import {
  AlertTriangle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  Shield,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchDaybookSummary,
  listDailyClosings,
  saveDailyClosing,
  type DaybookSummary,
} from '../services/phase10Service';
import type { DbDailyClosing } from '../types/database';
import { calculateCashVariance, getTodayIsoDate } from '../utils/phase10Helpers';
import { formatINR, formatShortDate } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

export function DayBookPage() {
  const { business, jobs, currentRole } = useAppState();
  const { activeBusiness, user } = useAuth();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoDate());
  const [summary, setSummary] = useState<DaybookSummary | null>(null);
  const [history, setHistory] = useState<DbDailyClosing[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [openingCash, setOpeningCash] = useState('0');
  const [expensesCash, setExpensesCash] = useState('0');
  const [actualCash, setActualCash] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const businessId = activeBusiness?.id ?? business.id;

  const loadDaybook = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [sumRes, histRes] = await Promise.all([
        fetchDaybookSummary(businessId, selectedDate, jobs),
        listDailyClosings(businessId),
      ]);
      setSummary(sumRes.summary);
      setHistory(histRes.rows);
      setIsFallback(sumRes.isFallback || histRes.isFallback);
      if (sumRes.error) setErrorMsg(sumRes.error);
      else if (histRes.error) setErrorMsg(histRes.error);

      const dc = sumRes.summary.dailyClosing;
      if (dc) {
        setOpeningCash(String(dc.opening_cash));
        setExpensesCash(String(dc.total_expenses));
        setActualCash(String(dc.actual_closing_cash));
        setNotes(dc.notes ?? '');
      } else {
        setExpensesCash(String(sumRes.summary.supplierPurchases.cashPaid || 0));
        setNotes('');
        const lastClosing = histRes.rows.find((r) => r.closing_date < selectedDate);
        const suggestedOpen = lastClosing ? lastClosing.actual_closing_cash : 0;
        setOpeningCash(String(suggestedOpen));
        setActualCash(
          String(
            Math.max(
              0,
              suggestedOpen +
                sumRes.summary.payments.cash -
                (sumRes.summary.supplierPurchases.cashPaid || 0)
            )
          )
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load day-book summary.');
    } finally {
      setLoading(false);
    }
  }, [businessId, selectedDate, jobs]);

  useEffect(() => {
    void loadDaybook();
  }, [loadDaybook]);

  const numericOpen = Number.parseFloat(openingCash) || 0;
  const numericExpenses = Number.parseFloat(expensesCash) || 0;
  const numericActual = Number.parseFloat(actualCash) || 0;
  const cashCollected = summary?.payments.cash ?? 0;

  const { expectedCash, variance } = useMemo(
    () => calculateCashVariance(numericOpen, cashCollected, numericExpenses, numericActual),
    [numericOpen, cashCollected, numericExpenses, numericActual]
  );

  if (currentRole !== 'owner') {
    return (
      <DashboardLayout>
        <div className={`${CARD_CLS} p-10 text-center max-w-xl mx-auto mt-8`}>
          <Shield className="w-8 h-8 text-[#9AC44B] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Owner Access Required</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            Daily cash counter reconciliation and revenue totals are restricted to workspace owners.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  const handleSaveClosing = async (e: FormEvent) => {
    e.preventDefault();
    if (!summary || saving) return;
    if (numericOpen < 0 || numericExpenses < 0 || numericActual < 0) {
      setErrorMsg('Cash amounts cannot be negative.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      const saved = await saveDailyClosing({
        businessId,
        userId: user?.id ?? null,
        closingDate: selectedDate,
        openingCash: numericOpen,
        cashCollected: summary.payments.cash,
        upiCollected: summary.payments.upi,
        cardCollected: summary.payments.card,
        bankTransferCollected: summary.payments.bankTransfer,
        otherCollected: summary.payments.other,
        totalExpenses: numericExpenses,
        actualClosingCash: numericActual,
        notes,
        isFallbackMode: isFallback,
      });
      setSummary((prev) => (prev ? { ...prev, dailyClosing: saved } : prev));
      setHistory((prev) => {
        const filtered = prev.filter((r) => r.closing_date !== saved.closing_date);
        return [saved, ...filtered].sort((a, b) => b.closing_date.localeCompare(a.closing_date));
      });
      showToast({
        variant: 'success',
        title: `Counter closed for ${formatShortDate(selectedDate)}`,
        description:
          variance === 0
            ? 'Cash drawer balanced with ₹0 variance.'
            : `Variance recorded: ${variance > 0 ? '+' : ''}${formatINR(variance)}.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save daily closing.');
    } finally {
      setSaving(false);
    }
  };

  const kpis = [
    {
      label: 'Cash',
      value: summary?.payments.cash ?? 0,
      Icon: Banknote,
      accent: 'text-[#9AC44B]',
      border: 'border-[#9AC44B]/25',
    },
    {
      label: 'UPI',
      value: summary?.payments.upi ?? 0,
      Icon: Smartphone,
      accent: 'text-[#5FA1CF]',
      border: 'border-[#5FA1CF]/25',
    },
    {
      label: 'Card',
      value: summary?.payments.card ?? 0,
      Icon: CreditCard,
      accent: 'text-[#E5F1F9]',
      border: 'border-[#E5F1F9]/16',
    },
    {
      label: 'Bank Transfer',
      value: summary?.payments.bankTransfer ?? 0,
      Icon: Building2,
      accent: 'text-[#5FA1CF]',
      border: 'border-[#5FA1CF]/25',
    },
    {
      label: 'Total Collected',
      value: summary?.payments.totalCollected ?? 0,
      Icon: Wallet,
      accent: 'text-[#9AC44B]',
      border: 'border-[#9AC44B]/40',
    },
    {
      label: 'Pending Balance',
      value: summary?.pendingBalance ?? 0,
      Icon: IndianRupee,
      accent: 'text-amber-300',
      border: 'border-amber-400/30',
    },
  ];

  const isBalanced = Math.abs(variance) < 0.01;
  const isShort = variance < -0.01;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5FA1CF]">
              Cash Counter &amp; Settlement Ledger
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
              Day-Book Closing
            </h2>
            <p className="text-sm text-[#E5F1F9]/68 mt-1">
              Reconcile Cash, UPI, Card, and Bank collections before closing the shop counter.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="daybook-date" className="sr-only">
              Select Day-Book Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#5FA1CF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="daybook-date"
                type="date"
                value={selectedDate}
                max={getTodayIsoDate()}
                onChange={(e) => setSelectedDate(e.target.value || getTodayIsoDate())}
                className="pl-9 pr-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.16] rounded-xl text-xs font-mono text-[#F8FCFF] focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadDaybook()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] cursor-pointer disabled:opacity-55"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {isFallback && (
          <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
            Preview ledger: run migration{' '}
            <span className="font-mono">008_phase10_enterprise_and_super_admin.sql</span> in
            Supabase SQL Editor to enable live <span className="font-mono">get_daybook_summary</span>{' '}
            RPC and persistent counter closings.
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

        {/* Payment Method KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {kpis.map(({ label, value, Icon, accent, border }) => (
            <div key={label} className={`${CARD_CLS} ${border} p-4 space-y-2`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#E5F1F9]/58">
                  {label}
                </span>
                <Icon className={`w-4 h-4 ${accent}`} />
              </div>
              <p className={`font-mono text-lg sm:text-xl font-bold tabular-nums ${accent}`}>
                {formatINR(value)}
              </p>
            </div>
          ))}
        </section>

        {/* Main Grid: Close Counter Form + Daily Throughput */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={(e) => void handleSaveClosing(e)} className={`lg:col-span-7 ${CARD_CLS} p-6 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5F1F9]/[0.12]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
                  Close Counter — {formatShortDate(selectedDate)}
                </h3>
                <p className="text-xs text-[#E5F1F9]/62 mt-0.5">
                  Expected Cash = Opening Cash + Cash Collected − Cash Expenses/Paid Out
                </p>
              </div>
              {summary?.dailyClosing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#9AC44B]/18 border border-[#9AC44B]/45 px-2.5 py-0.5 text-[11px] font-semibold text-[#9AC44B]">
                  <CheckCircle2 className="w-3 h-3" />
                  Already Closed
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dc-open" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Opening Cash (₹)
                </label>
                <input
                  id="dc-open"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="dc-exp" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Cash Out / Expenses (₹)
                </label>
                <input
                  id="dc-exp"
                  type="number"
                  min="0"
                  step="0.01"
                  value={expensesCash}
                  onChange={(e) => setExpensesCash(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="dc-actual" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Actual Counted Cash (₹)
                </label>
                <input
                  id="dc-actual"
                  type="number"
                  min="0"
                  step="0.01"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Auto-calculated Reconciliation Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E5F1F9]/[0.12] bg-[#0B1B11]/80 p-4">
              <div>
                <span className="text-[11px] text-[#E5F1F9]/55 block">Cash Collected Today</span>
                <span className="font-mono text-base font-semibold text-[#F8FCFF] tabular-nums">
                  {formatINR(cashCollected)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#E5F1F9]/55 block">Expected Closing Cash</span>
                <span className="font-mono text-base font-semibold text-[#5FA1CF] tabular-nums">
                  {formatINR(expectedCash)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#E5F1F9]/55 block">Auto-Calculated Variance</span>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-base font-bold tabular-nums ${
                    isBalanced ? 'text-[#9AC44B]' : isShort ? 'text-rose-300' : 'text-amber-300'
                  }`}
                >
                  {isShort && <AlertTriangle className="w-4 h-4" />}
                  {isBalanced ? '₹0 (Balanced)' : `${variance > 0 ? '+' : ''}${formatINR(variance)}`}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="dc-notes" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Closing Remarks (optional)
              </label>
              <textarea
                id="dc-notes"
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., ₹500 spent on courier & adhesive; drawer handed over to morning shift."
                className={INPUT_CLS}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || loading}
                className="px-6 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-sm font-bold shadow-[0_0_20px_rgba(154,196,75,0.28)] cursor-pointer disabled:opacity-55 transition-all"
              >
                {saving
                  ? 'Saving Closing…'
                  : summary?.dailyClosing
                    ? 'Update Counter Closing'
                    : 'Close Counter & Save'}
              </button>
            </div>
          </form>

          {/* Daily Operational Summary */}
          <aside className={`lg:col-span-5 ${CARD_CLS} p-6 space-y-5`}>
            <h3 className="font-display text-lg font-semibold text-[#F8FCFF] pb-3 border-b border-[#E5F1F9]/[0.12]">
              Day Snapshot
            </h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#0B1B11]/75 border border-[#E5F1F9]/10 p-3">
                <p className="font-mono text-2xl font-bold text-[#F8FCFF] tabular-nums">
                  {summary?.jobs.received ?? 0}
                </p>
                <p className="text-[11px] text-[#E5F1F9]/58 mt-0.5">Received</p>
              </div>
              <div className="rounded-xl bg-[#0B1B11]/75 border border-[#E5F1F9]/10 p-3">
                <p className="font-mono text-2xl font-bold text-[#5FA1CF] tabular-nums">
                  {summary?.jobs.completed ?? 0}
                </p>
                <p className="text-[11px] text-[#E5F1F9]/58 mt-0.5">Completed</p>
              </div>
              <div className="rounded-xl bg-[#0B1B11]/75 border border-[#E5F1F9]/10 p-3">
                <p className="font-mono text-2xl font-bold text-[#9AC44B] tabular-nums">
                  {summary?.jobs.delivered ?? 0}
                </p>
                <p className="text-[11px] text-[#E5F1F9]/58 mt-0.5">Delivered</p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm pt-2">
              <div className="flex items-center justify-between text-[#E5F1F9]/80">
                <span>Payment Receipts</span>
                <span className="font-mono tabular-nums">{summary?.payments.count ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-[#E5F1F9]/80">
                <span>Refunded Amount</span>
                <span className="font-mono text-rose-300 tabular-nums">
                  {formatINR(summary?.payments.totalRefunded ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#E5F1F9]/80">
                <span>Supplier Purchases Logged</span>
                <span className="font-mono tabular-nums">
                  {formatINR(summary?.supplierPurchases.totalAmount ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#E5F1F9]/80">
                <span>Supplier Cash Paid Out</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {formatINR(summary?.supplierPurchases.cashPaid ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#E5F1F9]/[0.12] font-semibold">
                <span className="text-[#F8FCFF]">Net Collected</span>
                <span className="font-mono text-[#9AC44B] tabular-nums">
                  {formatINR(summary?.netCollected ?? 0)}
                </span>
              </div>
            </div>
          </aside>
        </div>

        {/* Past Closing History Table */}
        <section className={`${CARD_CLS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-[#E5F1F9]/[0.12]">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              Closing History ({history.length})
            </h3>
          </div>
          {history.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#E5F1F9]/60">
              No daily counter closings recorded yet. Close today&apos;s counter above to start your ledger.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B1B11]/70 text-[#E5F1F9]/60 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Opening</th>
                    <th className="px-5 py-3">Cash In</th>
                    <th className="px-5 py-3">Digital (UPI/Card/Bank)</th>
                    <th className="px-5 py-3">Expected</th>
                    <th className="px-5 py-3">Counted</th>
                    <th className="px-5 py-3">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5F1F9]/[0.08]">
                  {history.map((row) => {
                    const digital =
                      row.upi_collected +
                      row.card_collected +
                      row.bank_transfer_collected +
                      row.other_collected;
                    const vCls =
                      Math.abs(row.cash_variance) < 0.01
                        ? 'text-[#9AC44B]'
                        : row.cash_variance < 0
                          ? 'text-rose-300'
                          : 'text-amber-300';
                    return (
                      <tr key={row.id} className="hover:bg-[#E5F1F9]/[0.03]">
                        <td className="px-5 py-3.5 font-mono text-[#F8FCFF] whitespace-nowrap">
                          {formatShortDate(row.closing_date)}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-[#E5F1F9]/80">
                          {formatINR(row.opening_cash)}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-[#9AC44B]">
                          {formatINR(row.cash_collected)}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-[#5FA1CF]">
                          {formatINR(digital)}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-[#E5F1F9]/85">
                          {formatINR(row.expected_closing_cash)}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums font-semibold text-[#F8FCFF]">
                          {formatINR(row.actual_closing_cash)}
                        </td>
                        <td className={`px-5 py-3.5 font-mono tabular-nums font-bold ${vCls}`}>
                          {Math.abs(row.cash_variance) < 0.01
                            ? '₹0'
                            : `${row.cash_variance > 0 ? '+' : ''}${formatINR(row.cash_variance)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
