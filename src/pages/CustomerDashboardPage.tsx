import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Laptop,
  LogOut,
  MapPin,
  Printer,
  ShieldCheck,
  Smartphone,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShopLocationCard } from '../components/location/ShopLocationCard';
import { PrintableReceipt } from '../components/receipt/PrintableReceipt';
import { EvidenceImage } from '../components/ui/EvidenceImage';
import { AuroraBackdrop } from '../components/ui/MotionPrimitives';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchMyCustomerRepairs,
  submitCustomerAccountEstimateDecision,
} from '../services/phase6Service';
import { listMyCustomerBookings } from '../services/phase8Service';
import type { CustomerPortalRepair, RepairBooking } from '../types';
import { deriveWarrantyState } from '../utils/phase6Helpers';
import { formatBookingReference } from '../utils/phase8Helpers';
import {
  formatDateTime,
  formatINR,
  formatShortDate,
  getPaymentBalance,
} from '../utils/repairLogic';
import { computeEstimateVersionTotal } from '../utils/trackingHelpers';

export function CustomerDashboardPage() {
  const { user, loading: authLoading, signOut, isConfigured } = useAuth();
  const { business, customers, jobs, respondToEstimate } = useAppState();

  const [loading, setLoading] = useState(true);
  const [rpcMissing, setRpcMissing] = useState(false);
  const [remoteRepairs, setRemoteRepairs] = useState<CustomerPortalRepair[]>([]);
  const [customerBookings, setCustomerBookings] = useState<RepairBooking[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [customerNote, setCustomerNote] = useState('');
  const [pendingDecision, setPendingDecision] = useState<'approved' | 'rejected' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [decisionBanner, setDecisionBanner] = useState('');
  const [lightboxSrc, setLightboxSrc] = useState<{ src: string; caption: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchMyCustomerRepairs(),
      listMyCustomerBookings(user.id, user.email),
    ])
      .then(([res, bkRes]) => {
        if (cancelled) return;
        if (res.status === 'ok') {
          setRemoteRepairs(res.repairs);
          setRpcMissing(false);
        } else {
          setRpcMissing(true);
        }
        setCustomerBookings(bkRes.bookings);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const localFallbackRepairs = useMemo<CustomerPortalRepair[]>(() => {
    if (!user?.email || (!rpcMissing && isConfigured)) return [];
    const targetEmail = user.email.trim().toLowerCase();
    const matchedCustomers = customers.filter(
      (c) => (c.email ?? '').trim().toLowerCase() === targetEmail
    );
    const ids = new Set(matchedCustomers.map((c) => c.id));
    return jobs
      .filter((j) => ids.has(j.customerId))
      .map((matched) => {
        const cust = matchedCustomers.find((c) => c.id === matched.customerId);
        const bal = getPaymentBalance(matched);
        return {
          repairJobId: matched.id,
          customerName: cust?.name ?? user.email ?? 'Customer',
          business: {
            name: business.name,
            phone: business.phone,
            logoUrl: null,
            address: business.address,
            city: business.city,
            state: business.state,
            pincode: business.pincode,
            latitude: business.latitude ?? null,
            longitude: business.longitude ?? null,
            googleMapsUrl: business.googleMapsUrl ?? null,
            gstNumber: business.gstNumber,
            taxRatePercent: business.defaultGstRate,
          },
          job: {
            repairNumber: matched.repairId,
            deviceType: matched.deviceType,
            deviceName: matched.deviceName,
            brand: matched.brand,
            model: matched.model,
            reportedIssue: matched.reportedIssue,
            accessoriesReceived: matched.accessoriesReceived,
            status: matched.status,
            estimatedCost: matched.estimatedCost,
            finalCost: matched.finalCost ?? null,
            expectedCompletionAt: matched.expectedCompletionDate,
            createdAt: matched.createdAt,
          },
          latestApproval:
            matched.approval.items.length > 0
              ? {
                  id: matched.approval.id,
                  jobId: matched.id,
                  estimateVersion: 1,
                  lineItems: matched.approval.items,
                  estimatedAmount:
                    matched.approval.totalAmount ||
                    computeEstimateVersionTotal(matched.approval.items),
                  decision: matched.approval.status,
                  customerNote: matched.approval.customerNote,
                  decidedAt: matched.approval.respondedAt,
                  createdAt: matched.approval.sentAt ?? matched.createdAt,
                }
              : null,
          updates: matched.updates
            .filter((u) => u.visibleToCustomer)
            .map((u) => ({
              id: u.id,
              status: u.status,
              note: u.note,
              createdAt: u.timestamp,
            })),
          photos: matched.photos
            .filter((p) => p.visibleToCustomer)
            .map((p) => ({
              id: p.id,
              category: p.category,
              description: p.caption,
              mimeType: p.mimeType ?? null,
              createdAt: p.uploadedAt,
              signedUrl: p.url,
            })),
          paymentSummary: {
            totalBillable: bal.billable,
            totalPaid: bal.paid,
            balanceDue: bal.balance,
            paymentStatus: bal.status,
            payments: matched.payments.map((p) => ({
              id: p.id,
              amount: p.amount,
              method: p.method,
              status: 'Paid',
              referenceNote: p.referenceNumber || p.note,
              paidAt: p.paidAt,
            })),
          },
          warranty:
            matched.warranty.durationDays > 0
              ? {
                  id: matched.warranty.id,
                  durationDays: matched.warranty.durationDays,
                  startDate: matched.warranty.startDate,
                  expiryDate: matched.warranty.endDate,
                  coveredComponents: matched.warranty.coverage,
                  exclusions: matched.warranty.exclusions,
                  terms: business.warrantyTerms,
                  status: deriveWarrantyState(
                    matched.warranty.endDate,
                    matched.warranty.durationDays
                  ),
                }
              : null,
        };
      });
  }, [user, rpcMissing, isConfigured, customers, jobs, business]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0B1B11] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/customer/login" replace />;
  }

  const repairs = rpcMissing || !isConfigured ? localFallbackRepairs : remoteRepairs;
  const selected = repairs.find((r) => r.repairJobId === selectedId) ?? null;

  const handleConfirmDecision = async () => {
    if (!selected || !selected.latestApproval || !pendingDecision) return;
    setSubmitting(true);
    setDecisionError('');
    const decision = pendingDecision;
    const note = customerNote.trim();

    if (!rpcMissing && isConfigured) {
      const res = await submitCustomerAccountEstimateDecision(
        selected.repairJobId,
        selected.latestApproval.estimateVersion,
        decision,
        note
      );
      if (res.status !== 'ok') {
        setDecisionError(res.message || 'Unable to save your decision.');
        setSubmitting(false);
        return;
      }
      setRemoteRepairs((prev) =>
        prev.map((item) =>
          item.repairJobId === selected.repairJobId && item.latestApproval
            ? {
                ...item,
                job: {
                  ...item.job,
                  status:
                    res.newJobStatus ?? (decision === 'approved' ? 'Approved' : 'Cancelled'),
                },
                latestApproval: {
                  ...item.latestApproval,
                  decision,
                  customerNote: note || undefined,
                  decidedAt: res.decidedAt ?? new Date().toISOString(),
                },
              }
            : item
        )
      );
    } else {
      respondToEstimate(selected.repairJobId, decision, 'Customer', note);
    }

    setSubmitting(false);
    setPendingDecision(null);
    setCustomerNote('');
    setDecisionBanner(
      decision === 'approved'
        ? 'Estimate approved! The technician team can now begin repair.'
        : 'Estimate declined. Your device remains safe for counter pickup.'
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0E2115] to-[#0B1B11] text-[#E5F1F9] pb-16 relative overflow-x-clip print:bg-white print:pb-0">
      <AuroraBackdrop subtle />

      <header className="sticky top-0 z-30 h-16 border-b border-[#E5F1F9]/[0.14] bg-[#0E2115]/84 backdrop-blur-xl print:hidden">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <RepairProofLogo size="sm" />
          </Link>

          <div className="flex items-center gap-3 min-w-0">
            <span className="hidden sm:inline text-xs text-[#E5F1F9]/68 truncate max-w-[200px]">
              {user.email}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5F1F9]/[0.16] bg-[#193924]/70 hover:bg-[#193924] text-xs font-medium text-[#E5F1F9] cursor-pointer transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-[#5FA1CF]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-7 space-y-6 print:hidden">
        {!selected ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5FA1CF]">
                  Customer Repair Portal
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FCFF] mt-1">
                  Your Repairs
                </h1>
                <p className="text-sm text-[#E5F1F9]/70 mt-1">
                  All active and past smartphone &amp; laptop service orders linked to{' '}
                  <span className="text-[#F8FCFF] font-medium">{user.email}</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/shops"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Find a Shop &amp; Book Drop-off
                </Link>
                <Link
                  to="/track/rp-2026-0002"
                  className="text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B] transition-colors shrink-0"
                >
                  Sample tracking →
                </Link>
              </div>
            </div>

            {customerBookings.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-[#F8FCFF] flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#9AC44B]" />
                  Drop-off Bookings ({customerBookings.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {customerBookings.map((bk) => (
                    <div
                      key={bk.id}
                      className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#5FA1CF]">
                          {formatBookingReference(bk.id)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#9AC44B]/18 border border-[#9AC44B]/40 text-[#9AC44B]">
                          {bk.status}
                        </span>
                      </div>
                      <p className="font-display text-base font-bold text-[#F8FCFF]">
                        {bk.brandName} {bk.model}
                      </p>
                      <p className="text-xs text-[#E5F1F9]/68">
                        {bk.shopName ? `${bk.shopName} · ` : ''}
                        {formatShortDate(bk.preferredDropoffDate)} ({bk.preferredDropoffSlot})
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {loading ? (
              <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#E5F1F9]/70">
                <div className="w-8 h-8 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
                <span>Loading your repairs…</span>
              </div>
            ) : repairs.length === 0 ? (
              <div className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 backdrop-blur-xl p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#5FA1CF]/15 border border-[#5FA1CF]/35 flex items-center justify-center mx-auto">
                  <ClipboardList className="w-6 h-6 text-[#5FA1CF]" />
                </div>
                <h2 className="font-display text-xl font-bold text-[#F8FCFF]">
                  No repairs found for this email
                </h2>
                <p className="text-sm text-[#E5F1F9]/68 max-w-md mx-auto leading-relaxed">
                  Ask your repair shop to confirm the email address attached to your job sheet, or
                  open the direct tracking link sent over WhatsApp/SMS.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {repairs.map((item) => {
                  const Icon = item.job.deviceType === 'Laptop' ? Laptop : Smartphone;
                  return (
                    <motion.button
                      key={item.repairJobId}
                      type="button"
                      whileHover={{ y: -2 }}
                      onClick={() => {
                        setSelectedId(item.repairJobId);
                        setDecisionBanner('');
                      }}
                      className="text-left rounded-2xl border border-[#E5F1F9]/[0.14] hover:border-[#9AC44B]/50 bg-[#0E2115]/82 backdrop-blur-xl p-5 transition-all cursor-pointer space-y-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold text-[#5FA1CF] tabular-nums">
                            {item.job.repairNumber}
                          </span>
                          <h2 className="font-display text-lg font-bold text-[#F8FCFF] mt-0.5 truncate">
                            {item.job.deviceName}
                          </h2>
                          <p className="text-xs text-[#E5F1F9]/65 truncate">{item.business.name}</p>
                        </div>
                        <StatusBadge status={item.job.status} compact />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-[#E5F1F9]/72 pt-3 border-t border-[#E5F1F9]/[0.1]">
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 text-[#9AC44B]" />
                          {item.job.deviceType}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatINR(
                            item.paymentSummary?.totalBillable ??
                              item.job.finalCost ??
                              item.job.estimatedCost
                          )}
                        </span>
                        <span className="text-[#9AC44B] font-semibold">View details →</span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/75 hover:text-[#F8FCFF] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to all repairs
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Digital Receipt
              </button>
            </div>

            {decisionBanner && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[#9AC44B]/45 bg-[#9AC44B]/14 p-4 text-sm text-[#F8FCFF]">
                <CheckCircle2 className="w-4 h-4 text-[#9AC44B] shrink-0" />
                <span>{decisionBanner}</span>
              </div>
            )}

            {/* Header Card */}
            <section className="rounded-2xl border border-[#E5F1F9]/[0.16] bg-[#0E2115]/82 backdrop-blur-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#5FA1CF] tabular-nums">
                    {selected.job.repairNumber}
                  </span>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FCFF] mt-1">
                    {selected.job.deviceName}
                  </h1>
                  <p className="text-xs text-[#E5F1F9]/68 mt-1">{selected.job.reportedIssue}</p>
                </div>
                <StatusBadge status={selected.job.status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E5F1F9]/[0.1] text-xs">
                <div>
                  <p className="text-[#E5F1F9]/55">Service Center</p>
                  <p className="text-[#F8FCFF] font-medium mt-0.5">{selected.business.name}</p>
                </div>
                <div>
                  <p className="text-[#E5F1F9]/55">Checked In</p>
                  <p className="font-mono text-[#F8FCFF] mt-0.5">
                    {formatShortDate(selected.job.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[#E5F1F9]/55">Est. Completion</p>
                  <p className="font-mono text-[#F8FCFF] mt-0.5">
                    {selected.job.expectedCompletionAt
                      ? formatShortDate(selected.job.expectedCompletionAt)
                      : 'Pending'}
                  </p>
                </div>
                <div>
                  <p className="text-[#E5F1F9]/55">Balance Due</p>
                  <p className="font-mono font-semibold text-[#9AC44B] mt-0.5 tabular-nums">
                    {formatINR(selected.paymentSummary?.balanceDue ?? 0)}
                  </p>
                </div>
              </div>
            </section>

            {/* Estimate Approval */}
            {selected.latestApproval && (
              <section className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5F1F9]/[0.1]">
                  <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                    Estimate v{selected.latestApproval.estimateVersion}
                  </h2>
                  <span className="text-xs font-semibold capitalize px-3 py-1 rounded-full border border-[#5FA1CF]/35 bg-[#5FA1CF]/15 text-[#5FA1CF]">
                    {selected.latestApproval.decision}
                  </span>
                </div>

                <div className="divide-y divide-[#E5F1F9]/[0.08] text-sm">
                  {selected.latestApproval.lineItems.map((li) => (
                    <div key={li.id} className="py-2.5 flex justify-between gap-4">
                      <span>
                        {li.description}{' '}
                        <span className="text-xs text-[#E5F1F9]/55">× {li.quantity}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#F8FCFF]">
                        {formatINR(li.quantity * li.unitPrice)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-baseline pt-3 border-t border-[#E5F1F9]/[0.1]">
                  <span className="text-sm font-semibold text-[#F8FCFF]">Total Estimate</span>
                  <span className="font-mono text-xl font-bold text-[#9AC44B] tabular-nums">
                    {formatINR(selected.latestApproval.estimatedAmount)}
                  </span>
                </div>

                {selected.latestApproval.decision === 'pending' && (
                  <div className="space-y-3 pt-2">
                    <input
                      type="text"
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="Optional note for the technician..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#07120C] border border-[#E5F1F9]/[0.16] text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPendingDecision('approved')}
                        className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-sm font-bold cursor-pointer"
                      >
                        <ThumbsUp className="w-4 h-4" />
                        Approve Estimate
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDecision('rejected')}
                        className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-400/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-sm font-semibold cursor-pointer"
                      >
                        <ThumbsDown className="w-4 h-4" />
                        Decline Estimate
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Photos */}
            {selected.photos.length > 0 && (
              <section className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                  Evidence Photos ({selected.photos.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selected.photos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      disabled={!photo.signedUrl}
                      onClick={() =>
                        photo.signedUrl &&
                        setLightboxSrc({ src: photo.signedUrl, caption: photo.description })
                      }
                      className={`text-left rounded-xl overflow-hidden border border-[#E5F1F9]/[0.12] bg-[#0B1B11] transition-colors ${
                        photo.signedUrl ? 'cursor-pointer hover:border-[#9AC44B]/45' : 'cursor-default'
                      }`}
                    >
                      <EvidenceImage
                        src={photo.signedUrl ?? ''}
                        alt={photo.description}
                        category={photo.category}
                        deviceTag={selected.job.deviceName}
                        timestamp={formatShortDate(photo.createdAt)}
                      />
                      <div className="p-3">
                        <p className="text-xs font-medium text-[#F8FCFF]">{photo.description}</p>
                        <p className="font-mono text-[11px] text-[#E5F1F9]/52 mt-0.5">
                          {formatDateTime(photo.createdAt)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Warranty */}
            {selected.warranty && selected.warranty.durationDays > 0 && (
              <section className="rounded-2xl border border-[#5FA1CF]/35 bg-gradient-to-br from-[#5FA1CF]/15 to-[#193924]/80 p-6 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#9AC44B]" />
                    <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                      {selected.warranty.durationDays}-Day Warranty
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
                      selected.warranty.status === 'active'
                        ? 'bg-[#9AC44B]/20 text-[#9AC44B] border-[#9AC44B]/45'
                        : 'bg-rose-500/18 text-rose-200 border-rose-400/40'
                    }`}
                  >
                    {selected.warranty.status}
                  </span>
                </div>
                <p className="font-mono text-xs text-[#5FA1CF]">
                  {formatShortDate(selected.warranty.startDate)} →{' '}
                  {formatShortDate(selected.warranty.expiryDate)}
                </p>
                <p className="text-xs text-[#E5F1F9]/85 leading-relaxed">
                  {selected.warranty.coveredComponents}
                </p>
              </section>
            )}

            {/* Shop Location */}
            <ShopLocationCard
              name={selected.business.name}
              phone={selected.business.phone}
              address={selected.business.address}
              city={selected.business.city}
              state={selected.business.state}
              pincode={selected.business.pincode}
              latitude={selected.business.latitude}
              longitude={selected.business.longitude}
              googleMapsUrl={selected.business.googleMapsUrl}
            />
          </div>
        )}
      </main>

      {/* Print-only white-paper receipt for selected repair */}
      {selected && (
        <div className="max-w-3xl mx-auto px-4">
          <PrintableReceipt
            mode="print-only"
            business={{
              name: selected.business.name,
              phone: selected.business.phone,
              address: selected.business.address,
              city: selected.business.city,
              state: selected.business.state,
              pincode: selected.business.pincode,
              gstNumber: selected.business.gstNumber,
            }}
            customer={{
              name: selected.customerName ?? 'Customer',
              email: user.email ?? undefined,
            }}
            job={{
              repairNumber: selected.job.repairNumber,
              deviceName: selected.job.deviceName,
              deviceType: selected.job.deviceType,
              reportedIssue: selected.job.reportedIssue,
              createdAt: selected.job.createdAt,
              status: selected.job.status,
            }}
            lineItems={selected.latestApproval?.lineItems ?? []}
            taxRatePercent={selected.business.taxRatePercent ?? 0}
            totalBillable={
              selected.paymentSummary?.totalBillable ??
              selected.job.finalCost ??
              selected.job.estimatedCost
            }
            totalPaid={selected.paymentSummary?.totalPaid ?? 0}
            balanceDue={selected.paymentSummary?.balanceDue ?? 0}
            payments={selected.paymentSummary?.payments ?? []}
            warranty={selected.warranty}
          />
        </div>
      )}

      {/* Estimate Confirmation Modal */}
      <AnimatePresence>
        {pendingDecision && selected?.latestApproval && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-2xl border border-[#E5F1F9]/[0.18] bg-[#0E2115] p-6 space-y-4">
              <h3 className="font-display text-xl font-bold text-[#F8FCFF]">
                {pendingDecision === 'approved' ? 'Confirm Estimate Approval' : 'Decline Estimate'}
              </h3>
              <p className="text-sm text-[#E5F1F9]/75">
                {pendingDecision === 'approved'
                  ? `Authorize ${formatINR(selected.latestApproval.estimatedAmount)} for ${selected.job.deviceName}?`
                  : `Decline the ${formatINR(selected.latestApproval.estimatedAmount)} estimate for ${selected.job.deviceName}?`}
              </p>
              {decisionError && (
                <p className="text-xs text-rose-200 bg-rose-500/12 border border-rose-400/35 rounded-lg p-2.5">
                  {decisionError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingDecision(null)}
                  className="px-4 py-2 rounded-xl bg-[#193924] text-xs font-medium text-[#F8FCFF] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDecision}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    pendingDecision === 'approved'
                      ? 'bg-[#9AC44B] text-[#0B1B11]'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {submitting ? 'Saving…' : 'Confirm'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Photo Lightbox */}
      <AnimatePresence>
        {lightboxSrc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxSrc(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full rounded-2xl border border-[#E5F1F9]/[0.18] bg-[#0E2115] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setLightboxSrc(null)}
                aria-label="Close image preview"
                className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={lightboxSrc.src}
                alt={lightboxSrc.caption}
                className="w-full max-h-[75vh] object-contain"
              />
              <p className="p-4 text-sm text-[#F8FCFF] border-t border-[#E5F1F9]/[0.1]">
                {lightboxSrc.caption}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
