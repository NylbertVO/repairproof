import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  QrCode,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchBusinessSubscriptionInfo,
  fetchPlatformSettings,
  listBusinessSubscriptionPayments,
  listSubscriptionPlans,
  submitSubscriptionPayment,
} from '../services/phase11Service';
import type {
  BusinessSubscriptionInfo,
  PlatformSettings,
  SubscriptionPayment,
  SubscriptionPlan,
} from '../types';
import {
  buildUpiPaymentUri,
  computeUsagePercent,
  countJobsInCurrentMonth,
  formatPlanLimitLabel,
  isRestrictedAccountStatus,
} from '../utils/phase11Helpers';
import { formatINR, formatShortDate } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

export function BillingPage() {
  const { activeBusiness, user } = useAuth();
  const { business, jobs, currentRole } = useAppState();
  const { showToast } = useToast();
  const isOwner = currentRole === 'owner';

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subInfo, setSubInfo] = useState<BusinessSubscriptionInfo | null>(null);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [isFallback, setIsFallback] = useState(false);

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrImgError, setQrImgError] = useState(false);

  const localMonthCount = useMemo(() => countJobsInCurrentMonth(jobs), [jobs]);

  useEffect(() => {
    setQrImgError(false);
  }, [selectedPlan?.id, settings?.paymentQrUrl]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [setRes, planRes, infoRes, payRes] = await Promise.all([
          fetchPlatformSettings(),
          listSubscriptionPlans(),
          fetchBusinessSubscriptionInfo(activeBusiness?.id ?? null, localMonthCount),
          listBusinessSubscriptionPayments(activeBusiness?.id ?? null),
        ]);
        if (!active) return;
        setSettings(setRes.settings);
        setPlans(planRes.plans.filter((p) => p.isActive));
        setSubInfo(infoRes.info);
        setPayments(payRes.payments);
        setIsFallback(setRes.isFallback || planRes.isFallback || payRes.isFallback);
      } catch (err) {
        if (!active) return;
        showToast({
          variant: 'error',
          title: 'Could not load billing data',
          description: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeBusiness?.id, localMonthCount, showToast]);

  const currentPlan = useMemo(
    () => plans.find((p) => p.id === (subInfo?.planTier ?? 'free')) ?? null,
    [plans, subInfo?.planTier]
  );

  const jobsUsed = subInfo?.jobsUsedThisMonth ?? localMonthCount;
  const effectiveLimit =
    subInfo !== null
      ? subInfo.monthlyJobLimit
      : currentPlan !== null
        ? currentPlan.monthlyJobLimit
        : 30;
  const usagePercent = computeUsagePercent(jobsUsed, effectiveLimit);
  const restricted = isRestrictedAccountStatus(subInfo?.accountStatus);

  const handleCopyUpi = async () => {
    const upi = settings?.upiId ?? '';
    if (!upi) return;
    try {
      await navigator.clipboard.writeText(upi);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    }
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setSubmitting(true);
    try {
      const res = await submitSubscriptionPayment({
        businessId: activeBusiness?.id ?? null,
        businessName: activeBusiness?.name ?? business.name,
        userId: user?.id ?? null,
        planId: selectedPlan.id,
        amountInr: selectedPlan.priceInr,
        utrReference: utrInput,
        paymentNote: noteInput,
        isFallbackMode: isFallback,
      });
      setPayments((prev) => [res.payment, ...prev]);
      setSelectedPlan(null);
      setUtrInput('');
      setNoteInput('');
      showToast({
        variant: 'success',
        title: 'Payment proof submitted',
        description: `UTR ${res.payment.utrReference} is pending Super Admin verification.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not submit payment proof',
        description: err instanceof Error ? err.message : 'Check your UTR reference.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const upiUri = selectedPlan
    ? buildUpiPaymentUri(
        settings?.upiId,
        selectedPlan.priceInr,
        'RepairProof',
        `${selectedPlan.name} Plan - ${business.name}`
      )
    : null;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">
                Billing &amp; Subscription Plan
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#9AC44B]/45 bg-[#9AC44B]/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-[#9AC44B]">
                <Sparkles className="h-3 w-3" />
                {currentPlan?.name ?? subInfo?.planTier ?? 'Free'} Plan
              </span>
              {restricted && (
                <span className="inline-flex items-center rounded-full border border-rose-400/45 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase text-rose-200">
                  {subInfo?.accountStatus}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#E5F1F9]/68">
              Manual UPI QR billing with quick Super Admin verification and zero auto-debit surprises.
            </p>
          </div>
        </div>

        {/* Usage Summary */}
        <div className={`${CARD_CLS} p-6 grid grid-cols-1 md:grid-cols-3 gap-6 items-center`}>
          <div className="md:col-span-2 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="uppercase tracking-[0.12em] text-[#E5F1F9]/60 font-semibold">
                Jobs Used This Month
              </span>
              <span className="font-mono font-semibold text-[#F8FCFF]">
                {jobsUsed} / {effectiveLimit === null ? 'Unlimited' : effectiveLimit}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-[#07120B] border border-[#E5F1F9]/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  usagePercent >= 90
                    ? 'bg-rose-400'
                    : usagePercent >= 75
                      ? 'bg-amber-300'
                      : 'bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B]'
                }`}
                style={{
                  width: effectiveLimit === null ? '14%' : `${Math.max(4, usagePercent)}%`,
                }}
              />
            </div>
            <p className="text-xs text-[#E5F1F9]/58">
              {effectiveLimit === null
                ? 'Your current plan includes unlimited monthly repair tickets.'
                : `${Math.max(0, effectiveLimit - jobsUsed)} job slots remaining in this billing month.`}
            </p>
          </div>

          <div className="border-t md:border-t-0 md:border-l border-[#E5F1F9]/12 pt-4 md:pt-0 md:pl-6 space-y-1">
            <span className="text-[11px] uppercase tracking-[0.12em] text-[#E5F1F9]/55">
              Subscription Expiry
            </span>
            <p className="font-mono text-lg font-semibold text-[#F8FCFF]">
              {subInfo?.subscriptionExpiresAt
                ? formatShortDate(subInfo.subscriptionExpiresAt)
                : 'No expiry (Free tier)'}
            </p>
            <p className="text-xs text-[#5FA1CF] capitalize">
              Status: {(subInfo?.accountStatus ?? 'active').replace('_', ' ')}
            </p>
          </div>
        </div>

        {/* 4-Card Dynamic Pricing Grid */}
        <div>
          <h3 className="font-display text-lg font-semibold text-[#F8FCFF] mb-3">
            Available Plans
          </h3>
          {loading ? (
            <div className={`${CARD_CLS} p-8 text-center text-sm text-[#E5F1F9]/60`}>
              Loading subscription plans…
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {plans.map((plan) => {
                const isCurrent = (subInfo?.planTier ?? 'free') === plan.id;
                const isPopular = plan.id === 'pro';
                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-5 backdrop-blur-xl transition-all ${
                      isPopular
                        ? 'border-[#9AC44B]/55 bg-[#193924]/70 shadow-[0_0_32px_rgba(154,196,75,0.16)]'
                        : isCurrent
                          ? 'border-[#5FA1CF]/50 bg-[#0E2115]/90'
                          : 'border-[#E5F1F9]/[0.14] bg-[#0E2115]/78'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-lg font-bold text-[#F8FCFF]">
                          {plan.name}
                        </h4>
                        {isCurrent ? (
                          <span className="rounded-full bg-[#5FA1CF]/20 border border-[#5FA1CF]/45 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#5FA1CF]">
                            Current
                          </span>
                        ) : isPopular ? (
                          <span className="rounded-full bg-[#9AC44B]/20 border border-[#9AC44B]/45 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#9AC44B]">
                            Popular
                          </span>
                        ) : null}
                      </div>

                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-mono text-3xl font-bold text-[#F8FCFF]">
                            {formatINR(plan.priceInr)}
                          </span>
                          <span className="text-xs text-[#E5F1F9]/55">/ month</span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-[#5FA1CF]">
                          {formatPlanLimitLabel(plan.monthlyJobLimit)}
                        </p>
                      </div>

                      <ul className="space-y-2 text-xs text-[#E5F1F9]/80">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#9AC44B] mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {plan.priceInr === 0 ? (
                      <div className="h-10 flex items-center justify-center rounded-xl border border-[#E5F1F9]/12 text-xs font-medium text-[#E5F1F9]/55">
                        {isCurrent ? 'Active Free Tier' : 'Default Free Plan'}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!isOwner}
                        onClick={() => {
                          setSelectedPlan(plan);
                          setUtrInput('');
                          setNoteInput('');
                        }}
                        className={`h-10 w-full rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          isPopular
                            ? 'bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] shadow-[0_0_20px_rgba(154,196,75,0.28)]'
                            : 'bg-[#5FA1CF]/20 hover:bg-[#5FA1CF]/30 border border-[#5FA1CF]/45 text-[#F8FCFF]'
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {isCurrent ? 'Renew via QR' : 'Upgrade / Renew'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Payment History */}
        <div className={`${CARD_CLS} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-[#E5F1F9]/12 px-5 py-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#5FA1CF]" />
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                Payment Submission History
              </h3>
            </div>
            <span className="font-mono text-xs text-[#E5F1F9]/55">
              {payments.length} {payments.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#E5F1F9]/55">
              No manual QR payment submissions yet. Select a plan above to upgrade or renew.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5F1F9]/10 text-[11px] uppercase tracking-[0.12em] text-[#E5F1F9]/55">
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium">Plan</th>
                    <th className="px-5 py-3 font-medium">Amount</th>
                    <th className="px-5 py-3 font-medium">UTR Reference</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Admin Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5F1F9]/10">
                  {payments.map((pay) => {
                    const statusBadge =
                      pay.status === 'approved'
                        ? { cls: 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]', Icon: CheckCircle2 }
                        : pay.status === 'rejected'
                          ? { cls: 'bg-rose-500/18 border-rose-400/45 text-rose-200', Icon: XCircle }
                          : { cls: 'bg-amber-400/18 border-amber-400/45 text-amber-200', Icon: Clock };
                    const BadgeIcon = statusBadge.Icon;
                    return (
                      <tr key={pay.id}>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#E5F1F9]/75">
                          {formatShortDate(pay.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 font-semibold capitalize text-[#F8FCFF]">
                          {pay.planId}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-semibold text-[#F8FCFF]">
                          {formatINR(pay.amountInr)}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#5FA1CF]">
                          {pay.utrReference}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadge.cls}`}
                          >
                            <BadgeIcon className="h-3 w-3" />
                            {pay.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#E5F1F9]/70">
                          {pay.adminRemark ??
                            (pay.periodEnd ? `Valid until ${formatShortDate(pay.periodEnd)}` : '—')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Manual UPI QR Payment Modal */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061009]/85 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Manual UPI QR payment"
        >
          <div className="bg-[#0E2115]/96 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] w-full max-w-lg rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FCFF]">
                  Pay via UPI QR — {selectedPlan.name} Plan
                </h3>
                <p className="text-xs text-[#E5F1F9]/65 mt-0.5">
                  Exact amount: <strong className="font-mono text-[#9AC44B]">{formatINR(selectedPlan.priceInr)}</strong> for 30 days
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                aria-label="Close payment modal"
                className="rounded-lg p-1 text-[#E5F1F9]/60 hover:bg-[#E5F1F9]/10 hover:text-[#F8FCFF] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* QR Display */}
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E5F1F9]/14 bg-[#07120B]/70 p-5">
              <div className="rounded-xl bg-white p-3 shadow-lg">
                {settings?.paymentQrUrl && !qrImgError ? (
                  <img
                    src={settings.paymentQrUrl}
                    alt="Platform UPI Payment QR Code"
                    className="h-44 w-44 object-contain"
                    onError={() => setQrImgError(true)}
                  />
                ) : upiUri ? (
                  <QRCodeSVG value={upiUri} size={176} level="M" bgColor="#FFFFFF" fgColor="#000000" />
                ) : (
                  <div className="flex h-44 w-44 flex-col items-center justify-center gap-2 text-center text-xs text-neutral-700 p-3">
                    <QrCode className="h-7 w-7 text-neutral-400" />
                    <p>
                      {qrImgError
                        ? 'QR image failed to load. Please pay via UPI ID or contact support.'
                        : 'Platform QR not configured yet. Contact support for payment details.'}
                    </p>
                  </div>
                )}
              </div>

              {(qrImgError || (!settings?.paymentQrUrl && !upiUri)) && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-amber-200">
                  <span>{qrImgError ? 'Having trouble viewing the QR code?' : 'Need payment details?'}</span>
                  <Link
                    to="/dashboard/support"
                    onClick={() => setSelectedPlan(null)}
                    className="font-semibold text-[#9AC44B] underline underline-offset-2"
                  >
                    Contact Support
                  </Link>
                </div>
              )}

              {settings?.upiId && (
                <div className="flex items-center gap-2 rounded-xl border border-[#5FA1CF]/35 bg-[#0E2115] px-3 py-2">
                  <span className="font-mono text-xs text-[#E5F1F9]">{settings.upiId}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpi()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#5FA1CF]/20 hover:bg-[#5FA1CF]/30 px-2.5 py-1 text-[11px] font-semibold text-[#5FA1CF] cursor-pointer"
                  >
                    {copiedUpi ? <Check className="h-3 w-3 text-[#9AC44B]" /> : <Copy className="h-3 w-3" />}
                    {copiedUpi ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              <p className="text-center text-xs text-[#E5F1F9]/70 leading-relaxed">
                {settings?.paymentInstructions}
              </p>
            </div>

            {/* UTR Submission Form */}
            <form onSubmit={(e) => void handleSubmitPayment(e)} className="space-y-4">
              <div>
                <label htmlFor="utr-ref" className="mb-1.5 block text-xs font-medium text-[#E5F1F9]/85">
                  UTR / UPI Transaction ID *
                </label>
                <input
                  id="utr-ref"
                  type="text"
                  required
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g., 436389012345"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="pay-note" className="mb-1.5 block text-xs font-medium text-[#E5F1F9]/85">
                  Payment Note (optional)
                </label>
                <input
                  id="pay-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="e.g., Paid via GPay / PhonePe from shop account"
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="h-10 rounded-xl border border-[#E5F1F9]/15 bg-[#0E2115] hover:bg-[#1F472D] px-4 text-xs font-semibold text-[#E5F1F9] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] px-5 text-xs font-bold text-[#0E2115] shadow-[0_0_20px_rgba(154,196,75,0.28)] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting…' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
