import {
  ArrowLeft,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  IndianRupee,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EvidenceTab } from '../components/evidence/EvidenceTab';
import { PartsUsedCard } from '../components/job/PartsUsedCard';
import { QrStickerModal } from '../components/job/QrStickerModal';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { PrintableReceipt } from '../components/receipt/PrintableReceipt';
import { EstimateSharingTab } from '../components/tracking/EstimateSharingTab';
import { PriorityLabel } from '../components/ui/PriorityLabel';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Modal } from '../components/ui/Modal';
import { TableSkeleton } from '../components/ui/Skeleton';
import { isSupabaseConfigured } from '../lib/supabase';
import { createServiceReminder } from '../services/phase10Service';
import { recordDbPayment, upsertDbWarranty } from '../services/phase6Service';
import { buildHealthCheckupDraft } from '../utils/phase10Helpers';
import {
  ALL_REPAIR_STATUSES,
  type PaymentMethod,
  type RepairStatus,
  type Warranty,
} from '../types';
import {
  WARRANTY_PRESETS,
  computeWarrantyExpiryDate,
  deriveWarrantyState,
} from '../utils/phase6Helpers';
import {
  buildWarrantyClaimNote,
  isWarrantyActiveForClaim,
} from '../utils/phase9Helpers';
import {
  formatDateTime,
  formatINR,
  formatShortDate,
  getPaymentBalance,
} from '../utils/repairLogic';

type DetailTab =
  | 'overview'
  | 'timeline'
  | 'photos'
  | 'estimate'
  | 'payment'
  | 'warranty';

const TABS: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'timeline', label: 'Status Timeline' },
  { id: 'photos', label: 'Evidence Photos' },
  { id: 'estimate', label: 'Estimate & Sharing' },
  { id: 'payment', label: 'Payment & Receipt' },
  { id: 'warranty', label: 'Warranty' },
];

const INPUT_CLS =
  'w-full px-3.5 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

export function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    business,
    jobs,
    customers,
    technicians,
    currentRole,
    dataLoading,
    createJob,
    rotateJobTrackingToken,
    updateJobStatus,
    updateJobTechnician,
    updateJobDiagnosis,
    recordPayment,
    updateWarranty,
  } = useAppState();
  const { activeBusiness, user } = useAuth();
  const { showToast } = useToast();

  const job = jobs.find((j) => j.id === id || j.repairId === id) ?? null;
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrRawToken, setQrRawToken] = useState<string | null>(null);
  const [creatingClaim, setCreatingClaim] = useState(false);
  const [remModalOpen, setRemModalOpen] = useState(false);
  const [remDays, setRemDays] = useState(30);
  const [remSaving, setRemSaving] = useState(false);

  // Overview diagnosis draft
  const [diagnosisDraft, setDiagnosisDraft] = useState(job?.diagnosisNotes ?? '');
  const [diagSaved, setDiagSaved] = useState(false);

  // Timeline update form
  const [nextStatus, setNextStatus] = useState<RepairStatus>(job?.status ?? 'In Progress');
  const [statusNote, setStatusNote] = useState('');
  const [statusVisible, setStatusVisible] = useState(true);

  // Payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');
  const [paySyncing, setPaySyncing] = useState(false);
  const [showReceiptPreview, setShowReceiptPreview] = useState(false);

  // Warranty form
  const [warDays, setWarDays] = useState(job?.warranty.durationDays ?? business.defaultWarrantyDays);
  const [warStartDate, setWarStartDate] = useState(
    job?.warranty.startDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)
  );
  const [warCoverage, setWarCoverage] = useState(job?.warranty.coverage ?? '');
  const [warExclusions, setWarExclusions] = useState(job?.warranty.exclusions ?? '');
  const [warStatus, setWarStatus] = useState<Warranty['status']>(
    job?.warranty.status ?? 'pending-delivery'
  );
  const [warSaved, setWarSaved] = useState(false);
  const [warSaving, setWarSaving] = useState(false);
  const [warError, setWarError] = useState('');

  useEffect(() => {
    if (!job) return;
    setDiagnosisDraft(job.diagnosisNotes);
    setNextStatus(job.status);
    setWarDays(job.warranty.durationDays);
    setWarStartDate(job.warranty.startDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
    setWarCoverage(job.warranty.coverage);
    setWarExclusions(job.warranty.exclusions);
    setWarStatus(job.warranty.status);
  }, [job?.id, job?.status, job?.warranty.status]);

  if (dataLoading && !job) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <TableSkeleton rows={6} />
        </div>
      </DashboardLayout>
    );
  }

  if (!job) {
    return (
      <DashboardLayout>
        <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-10 text-center">
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Repair job not found</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            The requested job sheet could not be located in your workspace.
          </p>
          <Link
            to="/dashboard/jobs"
            className="inline-flex mt-5 px-4 py-2 bg-[#9AC44B] text-[#0E2115] font-bold text-sm font-semibold rounded-xl"
          >
            Back to Repair Jobs
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const customer = customers.find((c) => c.id === job.customerId);
  const assignedTech = technicians.find((t) => t.id === job.technicianId);
  const { billable, paid, balance, status: paymentStatus } = getPaymentBalance(job);
  const effectiveToken = qrRawToken ?? job.trackingToken;
  const trackingPath = `/track/${effectiveToken}`;
  const fullTrackingUrl = `${window.location.origin}${trackingPath}`;
  const warrantyEligibleForClaim = isWarrantyActiveForClaim(job.warranty);
  const hasExistingLiveToken = Boolean(
    qrRawToken ||
      (job.trackingTokenRecords &&
        job.trackingTokenRecords.some((t) => !t.revokedAt && new Date(t.expiresAt) > new Date()))
  );

  const handleEnsureQrToken = async (): Promise<string | null> => {
    if (!isSupabaseConfigured || !activeBusiness?.id) {
      return fullTrackingUrl;
    }
    try {
      const res = await rotateJobTrackingToken(job.id, 30);
      setQrRawToken(res.rawToken);
      return `${window.location.origin}/track/${res.rawToken}`;
    } catch {
      return fullTrackingUrl;
    }
  };

  const handleCreateWarrantyClaim = async () => {
    if (!warrantyEligibleForClaim || creatingClaim) return;
    setCreatingClaim(true);
    try {
      const claimNote = buildWarrantyClaimNote(job.repairId, 'Under active repair warranty');
      const newClaimJob = await createJob({
        customerId: job.customerId,
        technicianId: job.technicianId,
        deviceType: job.deviceType,
        deviceName: job.deviceName,
        brand: job.brand,
        model: job.model,
        serialOrImei: job.serialOrImei,
        reportedIssue: `Warranty claim follow-up for ${job.repairId} (${job.reportedIssue})`,
        physicalCondition: 'Received under active warranty claim.',
        accessoriesReceived: job.accessoriesReceived,
        priority: 'High',
        estimatedCost: 0,
        expectedCompletionDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        isWarrantyClaim: true,
        parentRepairJobId: job.id,
        warrantyClaimReason: claimNote,
        initialAuditNote: claimNote,
      });
      showToast({
        variant: 'success',
        title: `Warranty Claim ${newClaimJob.repairId} created`,
        description: `Linked to ${job.repairId} at ₹0 estimate.`,
      });
      navigate(`/dashboard/jobs/${newClaimJob.id}`);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not create warranty claim',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setCreatingClaim(false);
    }
  };

  const copyTrackingLink = async () => {
    const fullUrl = `${window.location.origin}${trackingPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleSaveDiagnosis = async () => {
    try {
      await updateJobDiagnosis(job.id, diagnosisDraft);
      setDiagSaved(true);
      setTimeout(() => setDiagSaved(false), 2000);
    } catch {
      setDiagSaved(false);
    }
  };

  const handleStatusSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await updateJobStatus(job.id, nextStatus, statusNote, statusVisible);
      setStatusNote('');
    } catch {
      // Toast already shown by context
    }
  };

  const isMissingSchemaMessage = (message: string) => {
    const low = message.toLowerCase();
    return (
      low.includes('does not exist') ||
      low.includes('could not find the table') ||
      low.includes('schema cache') ||
      low.includes('pgrst205') ||
      low.includes('42p01')
    );
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number.parseFloat(payAmount);
    if (Number.isNaN(numeric) || numeric <= 0) {
      setPayError('Enter a valid amount greater than ₹0.');
      return;
    }
    setPayError('');
    setPaySyncing(true);

    if (isSupabaseConfigured && activeBusiness?.id) {
      try {
        await recordDbPayment(activeBusiness.id, job.id, {
          amount: numeric,
          method: payMethod,
          referenceNote: payRef || payNote,
          status: paid + numeric >= billable ? 'Paid' : 'Partial',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save payment.';
        if (!isMissingSchemaMessage(msg)) {
          setPayError(msg);
          setPaySyncing(false);
          return;
        }
      }
    }

    recordPayment(job.id, {
      amount: numeric,
      method: payMethod,
      referenceNumber: payRef,
      note: payNote,
    });
    setPaySyncing(false);
    setPayAmount('');
    setPayRef('');
    setPayNote('');
  };

  const calculatedExpiryDate = computeWarrantyExpiryDate(warStartDate, warDays);
  const effectiveWarState = deriveWarrantyState(calculatedExpiryDate, warDays);

  const handleSaveWarranty = async (e: FormEvent) => {
    e.preventDefault();
    const safeDays = Math.max(0, Number(warDays) || 0);
    const expiryIso = computeWarrantyExpiryDate(warStartDate, safeDays);
    const computedStatus: Warranty['status'] =
      warStatus === 'pending-delivery'
        ? 'pending-delivery'
        : deriveWarrantyState(expiryIso, safeDays);

    setWarError('');
    setWarSaving(true);
    if (isSupabaseConfigured && activeBusiness?.id) {
      try {
        await upsertDbWarranty(activeBusiness.id, job.id, {
          durationDays: safeDays,
          startDate: warStartDate,
          expiryDate: expiryIso,
          coveredComponents: warCoverage,
          exclusions: warExclusions,
          terms: business.warrantyTerms,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update warranty.';
        if (!isMissingSchemaMessage(msg)) {
          setWarError(msg);
          setWarSaving(false);
          return;
        }
      }
    }

    updateWarranty(job.id, {
      durationDays: safeDays,
      startDate: warStartDate,
      endDate: expiryIso,
      coverage: warCoverage,
      exclusions: warExclusions,
      status: computedStatus,
    });
    setWarSaving(false);
    setWarSaved(true);
    setTimeout(() => setWarSaved(false), 2000);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Top Job Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard/jobs"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/72 hover:text-[#F8FCFF] mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Repair Jobs</span>
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-sm font-semibold text-[#5FA1CF] tabular-nums">
                {job.repairId}
              </span>
              <StatusBadge status={job.status} />
              <PriorityLabel priority={job.priority} />
              {job.isWarrantyClaim && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#5FA1CF]/60 bg-[#5FA1CF]/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#5FA1CF]">
                  <ShieldCheck className="w-3 h-3" />
                  WARRANTY CLAIM
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] mt-2">
              {job.deviceName}
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-0.5">
              {job.brand} · {job.model} · IMEI/Serial:{' '}
              <span className="font-mono text-[#E5F1F9]">{job.serialOrImei}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {job.status === 'Delivered' && (
              <button
                type="button"
                onClick={() => {
                  setRemDays(30);
                  setRemModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#5E8647]/25 hover:bg-[#5E8647]/40 border border-[#9AC44B]/45 text-xs font-semibold text-[#F8FCFF] rounded-xl transition-colors cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-[#9AC44B]" />
                <span>Schedule Health Checkup</span>
              </button>
            )}
            {warrantyEligibleForClaim && (
              <button
                type="button"
                onClick={() => void handleCreateWarrantyClaim()}
                disabled={creatingClaim}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#5FA1CF]/18 hover:bg-[#5FA1CF]/28 border border-[#5FA1CF]/50 text-xs font-semibold text-[#E5F1F9] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#5FA1CF]" />
                <span>{creatingClaim ? 'Creating Claim…' : 'Create Warranty Claim (₹0)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] rounded-xl transition-colors cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-[#9AC44B]" />
              <span>Print QR Sticker</span>
            </button>
            <button
              type="button"
              onClick={copyTrackingLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] rounded-xl transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#9AC44B]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Copy Tracking Link'}</span>
            </button>
            <Link
              to={trackingPath}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-xs font-semibold rounded-xl shadow-[0_0_18px_rgba(154,196,75,0.35)] transition-all"
            >
              <span>Customer Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div
          className="flex items-center gap-1 overflow-x-auto border-b border-[#E5F1F9]/[0.14] pb-px"
          role="tablist"
          aria-label="Repair job sections"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#9AC44B] text-[#F8FCFF]'
                  : 'border-transparent text-[#E5F1F9]/72 hover:text-[#E5F1F9]'
              }`}
            >
              {tab.label}
              {tab.id === 'photos' && (
                <span className="ml-1.5 font-mono text-[11px] text-[#E5F1F9]/52 tabular-nums">
                  ({job.photos.length})
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-6">
              <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Reported Issue</h3>
                  <p className="text-sm text-[#E5F1F9]/85 mt-1.5 leading-relaxed">{job.reportedIssue}</p>
                </div>

                <div className="pt-4 border-t border-[#E5F1F9]/[0.14]">
                  <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                    Physical Condition at Intake
                  </h3>
                  <p className="text-sm text-[#E5F1F9]/85 mt-1.5 leading-relaxed">
                    {job.physicalCondition}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E5F1F9]/[0.14]">
                  <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                    Accessories Received
                  </h3>
                  <p className="text-sm text-[#E5F1F9]/85 mt-1.5">
                    {job.accessoriesReceived.join(' · ')}
                  </p>
                </div>
              </section>

              <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                    Technician Diagnosis Notes
                  </h3>
                  {diagSaved && (
                    <span className="text-xs text-[#9AC44B]">Saved</span>
                  )}
                </div>
                <textarea
                  rows={4}
                  value={diagnosisDraft}
                  onChange={(e) => setDiagnosisDraft(e.target.value)}
                  aria-label="Diagnosis notes"
                  className={INPUT_CLS}
                />
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveDiagnosis}
                    className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Save Diagnosis Notes
                  </button>
                </div>
              </section>

              <PartsUsedCard jobId={job.id} />
            </div>

            <div className="lg:col-span-4 space-y-6">
              <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Customer</h3>
                {customer ? (
                  <div className="space-y-1.5 text-sm">
                    <Link
                      to={`/dashboard/customers/${customer.id}`}
                      className="font-semibold text-[#5FA1CF] hover:text-[#9AC44B] block"
                    >
                      {customer.name}
                    </Link>
                    <p className="font-mono text-xs text-[#E5F1F9]/85">{customer.phone}</p>
                    <p className="text-xs text-[#E5F1F9]/72">{customer.email}</p>
                    {customer.address && (
                      <p className="text-xs text-[#E5F1F9]/72 pt-1">{customer.address}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#E5F1F9]/72">Customer record unavailable.</p>
                )}
              </section>

              <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Assignment &amp; Dates</h3>
                <div>
                  <label htmlFor="detail-tech" className="block text-xs text-[#E5F1F9]/72 mb-1.5">
                    Assigned Technician
                  </label>
                  <select
                    id="detail-tech"
                    value={job.technicianId ?? ''}
                    onChange={(e) => updateJobTechnician(job.id, e.target.value || null)}
                    className={INPUT_CLS}
                  >
                    <option value="">Unassigned</option>
                    {technicians.map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.name}
                      </option>
                    ))}
                  </select>
                  {assignedTech && (
                    <p className="text-[11px] text-[#E5F1F9]/52 mt-1">{assignedTech.specialty}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E5F1F9]/[0.14] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#E5F1F9]/72">Created</span>
                    <span className="font-mono text-[#E5F1F9]">{formatShortDate(job.createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#E5F1F9]/72">Expected Delivery</span>
                    <span className="font-mono text-[#E5F1F9]">
                      {formatShortDate(job.expectedCompletionDate)}
                    </span>
                  </div>
                  {currentRole === 'owner' && (
                    <div className="flex justify-between pt-2 border-t border-[#E5F1F9]/[0.14]">
                      <span className="text-[#E5F1F9]/72">Current Total</span>
                      <span className="font-mono font-semibold text-[#F8FCFF] tabular-nums">
                        {formatINR(billable)}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* Tab 2: Status Timeline */}
        {activeTab === 'timeline' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 h-fit">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-4">
                Post Status Update
              </h3>
              <form onSubmit={handleStatusSubmit} className="space-y-4">
                <div>
                  <label htmlFor="upd-status" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    New Status
                  </label>
                  <select
                    id="upd-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as RepairStatus)}
                    className={INPUT_CLS}
                  >
                    {ALL_REPAIR_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="upd-note" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Update Note
                  </label>
                  <textarea
                    id="upd-note"
                    rows={3}
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Add bench findings, parts ETA, or pickup readiness..."
                    className={INPUT_CLS}
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[#E5F1F9]/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={statusVisible}
                    onChange={(e) => setStatusVisible(e.target.checked)}
                    className="rounded border-slate-600 accent-[#9AC44B]"
                  />
                  <span>Show this update on the customer tracking link</span>
                </label>

                <button
                  type="submit"
                  className="w-full px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Update Status
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-5">
                Recorded Timeline ({job.updates.length})
              </h3>
              <ol className="space-y-5">
                {[...job.updates].reverse().map((upd, index) => (
                  <li key={upd.id} className="relative pl-6 pb-5 border-b border-[#E5F1F9]/[0.14] last:border-0 last:pb-0">
                    <span
                      className={`absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ${
                        index === 0 ? 'bg-[#9AC44B] ring-4 ring-[#9AC44B]/20' : 'bg-slate-600'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={upd.status} compact />
                      <span className="font-mono text-xs text-[#E5F1F9]/72 tabular-nums">
                        {formatDateTime(upd.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm text-[#E5F1F9] mt-2 leading-relaxed">{upd.note}</p>
                    <p className="text-[11px] text-[#E5F1F9]/52 mt-1">
                      By {upd.updatedBy} · {upd.visibleToCustomer ? 'Visible to customer' : 'Internal only'}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}

        {/* Tab 3: Evidence Photos (Phase 4 Private Vault) */}
        {activeTab === 'photos' && <EvidenceTab job={job} />}

        {/* Tab 4: Estimate & Sharing (Phase 5 Versioned Estimates + Tracking Link Controls) */}
        {activeTab === 'estimate' && <EstimateSharingTab job={job} />}

        {/* Tab 5: Payment & Receipt */}
        {activeTab === 'payment' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 h-fit space-y-4">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Record Payment</h3>
              {currentRole !== 'owner' ? (
                <p className="text-sm text-[#E5F1F9]/72">
                  Recording and viewing payment ledgers is restricted to verified workspace owners
                  and enforced via Supabase RLS.
                </p>
              ) : (
                <form onSubmit={handleRecordPayment} className="space-y-4">
                  {payError && (
                    <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
                      {payError}
                    </p>
                  )}
                  <div>
                    <label htmlFor="pay-amount" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Amount (₹) *
                    </label>
                    <input
                      id="pay-amount"
                      type="number"
                      min="1"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder={balance > 0 ? String(balance) : '0'}
                      className={`${INPUT_CLS} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-method" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Payment Method
                    </label>
                    <select
                      id="pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className={INPUT_CLS}
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pay-ref" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Reference / UTR (optional)
                    </label>
                    <input
                      id="pay-ref"
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g., UPI43601928..."
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-note" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Note
                    </label>
                    <input
                      id="pay-note"
                      type="text"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Advance token / Final settlement"
                      className={INPUT_CLS}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={paySyncing}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0E2115] text-sm font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    <IndianRupee className="w-4 h-4" />
                    <span>{paySyncing ? 'Saving…' : 'Save Payment'}</span>
                  </button>
                </form>
              )}
            </section>

            {/* Printable Receipt Summary */}
            <section className="lg:col-span-7 space-y-5">
              <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-5 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5F1F9]/[0.14]">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                      Receipt Summary · {job.repairId}
                    </h3>
                    <p className="text-xs text-[#E5F1F9]/72">
                      GSTIN: <span className="font-mono">{business.gstNumber}</span> · Status: {paymentStatus}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReceiptPreview((prev) => !prev)}
                      className="px-3 py-1.5 bg-[#193924]/70 border border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/50 rounded-xl text-xs text-[#E5F1F9] cursor-pointer"
                    >
                      {showReceiptPreview ? 'Hide Preview' : 'Preview Paper'}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#9AC44B] hover:bg-[#A9D259] rounded-xl text-xs font-semibold text-[#0B1B11] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Digital Receipt</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-[#E5F1F9]/72">Total Billable</p>
                    <p className="font-mono text-lg font-semibold text-[#F8FCFF] mt-0.5 tabular-nums">
                      {formatINR(billable)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#E5F1F9]/72">Total Paid</p>
                    <p className="font-mono text-lg font-semibold text-[#9AC44B] mt-0.5 tabular-nums">
                      {formatINR(paid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#E5F1F9]/72">Balance Due</p>
                    <p className="font-mono text-lg font-semibold text-amber-300 mt-0.5 tabular-nums">
                      {formatINR(balance)}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E5F1F9]/[0.14]">
                  <h4 className="text-xs font-semibold text-[#E5F1F9]/85 mb-3">Payment Ledger</h4>
                  {job.payments.length === 0 ? (
                    <p className="text-xs text-[#E5F1F9]/52">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#E5F1F9]/[0.12]">
                      {job.payments.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                          <div>
                            <span className="font-semibold text-[#F8FCFF]">{p.method}</span>
                            {p.referenceNumber && (
                              <span className="font-mono text-[#E5F1F9]/72 ml-2">{p.referenceNumber}</span>
                            )}
                            <p className="text-[#E5F1F9]/52 mt-0.5">
                              {formatDateTime(p.paidAt)} {p.note ? `· ${p.note}` : ''}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#9AC44B] tabular-nums">
                            {formatINR(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-[#E5F1F9]/52 pt-4 border-t border-[#E5F1F9]/[0.14] leading-relaxed">
                  {business.receiptTerms}
                </p>
              </div>

              <PrintableReceipt
                mode={showReceiptPreview ? 'preview' : 'print-only'}
                business={{
                  name: business.name,
                  phone: business.phone,
                  email: business.email,
                  address: business.address,
                  city: business.city,
                  state: business.state,
                  pincode: business.pincode,
                  gstNumber: business.gstNumber,
                  receiptTerms: business.receiptTerms,
                }}
                customer={{
                  name: customer?.name ?? 'Customer',
                  phone: customer?.phone,
                  email: customer?.email,
                }}
                job={{
                  repairNumber: job.repairId,
                  deviceName: job.deviceName,
                  deviceType: job.deviceType,
                  serialOrImei: job.serialOrImei,
                  reportedIssue: job.reportedIssue,
                  createdAt: job.createdAt,
                  status: job.status,
                }}
                lineItems={job.approval.items}
                taxRatePercent={job.approval.gstRate ?? business.defaultGstRate}
                totalBillable={billable}
                totalPaid={paid}
                balanceDue={balance}
                payments={job.payments.map((p) => ({
                  id: p.id,
                  amount: p.amount,
                  method: p.method,
                  paidAt: p.paidAt,
                  referenceNote: p.referenceNumber || p.note,
                }))}
                warranty={
                  job.warranty.durationDays > 0
                    ? {
                        id: job.warranty.id,
                        durationDays: job.warranty.durationDays,
                        startDate: job.warranty.startDate,
                        expiryDate: job.warranty.endDate,
                        coveredComponents: job.warranty.coverage,
                        exclusions: job.warranty.exclusions,
                        status: deriveWarrantyState(job.warranty.endDate, job.warranty.durationDays),
                      }
                    : null
                }
              />
            </section>
          </div>
        )}

        {/* Tab 6: Warranty */}
        {activeTab === 'warranty' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 bg-[#0E2115] border border-[#5FA1CF]/35 rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E5F1F9]/[0.14]">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-6 h-6 text-[#9AC44B]" />
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
                      Warranty Certificate
                    </h3>
                    <p className="font-mono text-xs text-[#5FA1CF]">
                      {job.warranty.certificateNumber}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#5FA1CF]/15 border border-[#5FA1CF]/35 text-xs font-medium text-[#5FA1CF] capitalize">
                  {job.warranty.status.replace('-', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Issued For</p>
                  <p className="font-medium text-[#F8FCFF] mt-0.5">{job.deviceName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Customer</p>
                  <p className="font-medium text-[#F8FCFF] mt-0.5">{customer?.name ?? 'Customer'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Valid From</p>
                  <p className="font-mono text-[#E5F1F9] mt-0.5">
                    {formatShortDate(job.warranty.startDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Valid Until</p>
                  <p className="font-mono text-[#E5F1F9] mt-0.5">
                    {formatShortDate(job.warranty.endDate)}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#E5F1F9]/85 pt-3 border-t border-[#E5F1F9]/[0.14] leading-relaxed">
                {job.warranty.coverage}
              </p>
              <p className="text-[11px] text-[#E5F1F9]/52 leading-relaxed">
                {job.warranty.exclusions}
              </p>
            </section>

            <section className="lg:col-span-6 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                  Configure Warranty Terms
                </h3>
                {warSaved && <span className="text-xs text-[#9AC44B]">Saved</span>}
              </div>

              {currentRole !== 'owner' ? (
                <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">
                  Only verified workspace owners can edit or issue service warranty certificates.
                  You can inspect the active certificate details on the left.
                </p>
              ) : (
                <form onSubmit={handleSaveWarranty} className="space-y-4">
                  {warError && (
                    <p
                      role="alert"
                      className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5"
                    >
                      {warError}
                    </p>
                  )}
                <div>
                  <p className="text-xs font-medium text-[#E5F1F9]/75 mb-2">
                    Quick Presets (Phone &amp; Laptop)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {WARRANTY_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setWarDays(preset.durationDays);
                          setWarCoverage(preset.coveredComponents);
                          setWarExclusions(preset.exclusions);
                          setWarStatus('active');
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#193924]/75 hover:bg-[#5E8647]/45 border border-[#E5F1F9]/[0.14] text-[#E5F1F9] cursor-pointer transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="war-start" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Start Date
                    </label>
                    <input
                      id="war-start"
                      type="date"
                      value={warStartDate}
                      onChange={(e) => setWarStartDate(e.target.value)}
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="war-days" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Duration (days)
                    </label>
                    <input
                      id="war-days"
                      type="number"
                      min="0"
                      value={warDays}
                      onChange={(e) => setWarDays(Number(e.target.value) || 0)}
                      className={`${INPUT_CLS} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="war-expiry" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Auto Expiry
                    </label>
                    <input
                      id="war-expiry"
                      type="text"
                      readOnly
                      value={calculatedExpiryDate}
                      className="w-full px-3.5 py-2 bg-[#0E2115]/60 border border-[#E5F1F9]/[0.14] rounded-xl text-sm font-mono text-[#9AC44B] tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="w-48">
                    <label htmlFor="war-status" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                      Warranty Status
                    </label>
                    <select
                      id="war-status"
                      value={warStatus}
                      onChange={(e) => setWarStatus(e.target.value as Warranty['status'])}
                      className={INPUT_CLS}
                    >
                      <option value="pending-delivery">Pending Delivery</option>
                      <option value="active">Active</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>
                  <span
                    className={`mt-5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      effectiveWarState === 'active'
                        ? 'bg-[#9AC44B]/18 border-[#9AC44B]/40 text-[#9AC44B]'
                        : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                    }`}
                  >
                    Calculated: {effectiveWarState === 'active' ? 'Active' : 'Expired'}
                  </span>
                </div>

                <div>
                  <label htmlFor="war-cov" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Covered Components
                  </label>
                  <textarea
                    id="war-cov"
                    rows={2}
                    value={warCoverage}
                    onChange={(e) => setWarCoverage(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label htmlFor="war-excl" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Exclusions
                  </label>
                  <textarea
                    id="war-excl"
                    rows={2}
                    value={warExclusions}
                    onChange={(e) => setWarExclusions(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={warSaving}
                  className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0E2115] font-bold text-xs rounded-xl cursor-pointer"
                >
                  {warSaving ? 'Saving…' : 'Update Warranty'}
                </button>
              </form>
              )}
            </section>
          </div>
        )}
      </div>

      <QrStickerModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        shopName={business.name}
        repairId={job.repairId}
        brand={job.brand}
        model={job.model}
        deviceName={job.deviceName}
        intakeDate={job.createdAt}
        trackingUrl={fullTrackingUrl}
        hasLiveToken={hasExistingLiveToken}
        onEnsureTrackingToken={handleEnsureQrToken}
      />

      <Modal
        open={remModalOpen}
        onClose={() => setRemModalOpen(false)}
        title="Schedule Health Checkup Reminder"
        description={`Creates a follow-up reminder in Service Reminders for ${customer?.name ?? 'this customer'}.`}
      >
        {(() => {
          const draft = buildHealthCheckupDraft({
            deviceName: job.deviceName,
            repairId: job.repairId,
            customerName: customer?.name ?? 'Customer',
            businessName: business.name,
            daysFromNow: remDays,
          });
          const handleSchedule = async () => {
            if (remSaving) return;
            setRemSaving(true);
            try {
              await createServiceReminder({
                businessId: activeBusiness?.id ?? business.id,
                userId: user?.id ?? null,
                repairJobId: job.id,
                customerId: job.customerId || null,
                reminderType: draft.reminderType,
                title: draft.title,
                message: draft.message,
                dueDate: draft.dueDate,
                channel: 'whatsapp',
                customerName: customer?.name,
                customerPhone: customer?.phone,
                repairNumber: job.repairId,
                deviceName: job.deviceName,
              });
              setRemModalOpen(false);
              showToast({
                variant: 'success',
                title: 'Health checkup reminder scheduled',
                description: `Due ${formatShortDate(draft.dueDate)} — view under Reminders.`,
              });
            } catch (err) {
              showToast({
                variant: 'error',
                title: 'Could not schedule reminder',
                description: err instanceof Error ? err.message : 'Please try again.',
              });
            } finally {
              setRemSaving(false);
            }
          };
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[30, 90, 180].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setRemDays(days)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                      remDays === days
                        ? 'bg-[#9AC44B] text-[#0E2115] border-[#9AC44B]'
                        : 'bg-[#0E2115] text-[#E5F1F9]/75 border-[#E5F1F9]/[0.14]'
                    }`}
                  >
                    In {days} Days
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-[#E5F1F9]/[0.12] bg-[#0B1B11]/80 p-3.5 space-y-1.5 text-xs">
                <p className="font-semibold text-[#F8FCFF]">{draft.title}</p>
                <p className="font-mono text-[#5FA1CF]">Due date: {formatShortDate(draft.dueDate)}</p>
                <p className="text-[#E5F1F9]/75 leading-relaxed pt-1">{draft.message}</p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRemModalOpen(false)}
                  className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={remSaving}
                  onClick={() => void handleSchedule()}
                  className="px-5 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
                >
                  {remSaving ? 'Scheduling…' : 'Schedule Reminder'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </DashboardLayout>
  );
}
