import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Expand,
  FileCheck2,
  Laptop,
  PackageCheck,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  ThumbsDown,
  ThumbsUp,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShopLocationCard } from '../components/location/ShopLocationCard';
import { PrintableReceipt } from '../components/receipt/PrintableReceipt';
import { RateRepairCard } from '../components/tracking/RateRepairCard';
import { EvidenceImage } from '../components/ui/EvidenceImage';
import { AuroraBackdrop, ScrollProgressBeam, TiltStage } from '../components/ui/MotionPrimitives';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { readLocalReviews } from '../services/phase9Service';
import {
  fetchTrackingPortal,
  submitEstimateDecision,
} from '../services/trackingService';
import type {
  EstimateVersion,
  PhotoCategory,
  RepairStatus,
  ShopReview,
  TrackingPortalErrorCode,
  TrackingPortalPayload,
} from '../types';
import { EVIDENCE_CATEGORIES } from '../utils/evidenceHelpers';
import { deriveWarrantyState } from '../utils/phase6Helpers';
import {
  formatDateTime,
  formatINR,
  formatShortDate,
  getPaymentBalance,
} from '../utils/repairLogic';
import { computeEstimateVersionTotal, getTokenStatus } from '../utils/trackingHelpers';

const TRACK_STAGES = [
  { key: 'intake', label: 'Intake', Icon: ClipboardCheck },
  { key: 'diagnosed', label: 'Diagnosed', Icon: Wrench },
  { key: 'approval', label: 'Approval', Icon: FileCheck2 },
  { key: 'ready', label: 'Ready', Icon: PackageCheck },
];

function getActiveStageIndex(status: RepairStatus): number {
  if (status === 'Received' || status === 'Inspection Pending') return 0;
  if (status === 'Diagnosed') return 1;
  if (
    status === 'Estimate Sent' ||
    status === 'Awaiting Approval' ||
    status === 'Cancelled' ||
    status === 'Approved' ||
    status === 'In Progress' ||
    status === 'Waiting for Parts' ||
    status === 'Quality Check'
  ) {
    return 2;
  }
  return 3;
}

const ERROR_COPY: Record<
  TrackingPortalErrorCode,
  { title: string; message: string; Icon: typeof ShieldAlert; tone: string }
> = {
  invalid: {
    title: 'Tracking Link Unavailable',
    message:
      'This repair tracking link is invalid or could not be verified. Please request a fresh link directly from your repair shop.',
    Icon: AlertCircle,
    tone: 'text-[#5FA1CF] bg-[#5FA1CF]/15 border-[#5FA1CF]/35',
  },
  expired: {
    title: 'Tracking Link Expired',
    message:
      'For customer privacy, this tracking link has passed its validity window. Contact the service center to generate a new secure link.',
    Icon: Clock,
    tone: 'text-amber-300 bg-amber-500/15 border-amber-400/35',
  },
  revoked: {
    title: 'Tracking Link Revoked',
    message:
      'This link has been disabled by the service center and can no longer be used to view repair details. Please ask the shop for your updated link.',
    Icon: ShieldAlert,
    tone: 'text-rose-300 bg-rose-500/15 border-rose-400/35',
  },
};

const DEMO_TRACKING_TOKENS = new Set(['demo', 'preview', 'rp-2026-0002']);

function isDemoTrackingToken(rawToken: string): boolean {
  return DEMO_TRACKING_TOKENS.has(rawToken.trim().toLowerCase());
}

function buildDemoTrackingPayload(): TrackingPortalPayload {
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
  const daysFromNow = (d: number) => new Date(now + d * 86_400_000).toISOString();

  return {
    customerName: 'Aarav Mehta (Sample)',
    business: {
      name: 'ApexCare Mobile & Laptop Lab',
      phone: '+91 98450 11223',
      logoUrl: null,
      address: '42, 80 Feet Road, Koramangala 4th Block',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
      latitude: 12.9352,
      longitude: 77.6245,
      googleMapsUrl: 'https://maps.google.com/?q=12.9352,77.6245',
      gstNumber: '29AABCA1234F1Z5',
      taxRatePercent: 18,
      upiId: 'apexcare@upi',
    },
    job: {
      repairNumber: 'RP-2026-0002',
      deviceType: 'Smartphone',
      deviceName: 'iPhone 15 Pro',
      brand: 'Apple',
      model: 'A3102 (256GB)',
      reportedIssue: 'Cracked OLED display assembly and rapid battery drain after drop',
      accessoriesReceived: ['Device Only', 'SIM Tray'],
      status: 'Ready for Pickup',
      estimatedCost: 18500,
      finalCost: 18500,
      expectedCompletionAt: daysFromNow(0).slice(0, 10),
      createdAt: daysAgo(2),
    },
    latestApproval: {
      id: 'demo-approval-v1',
      jobId: 'demo-job-rp-2026-0002',
      estimateVersion: 1,
      lineItems: [
        {
          id: 'demo-item-1',
          description: 'Original Grade OLED Display Assembly (6.1" ProMotion)',
          type: 'part',
          quantity: 1,
          unitPrice: 13200,
        },
        {
          id: 'demo-item-2',
          description: 'OEM-Spec Lithium-Ion Battery Replacement',
          type: 'part',
          quantity: 1,
          unitPrice: 2800,
        },
        {
          id: 'demo-item-3',
          description: 'Precision Seal Restoration & QC Calibration',
          type: 'labor',
          quantity: 1,
          unitPrice: 2500,
        },
      ],
      estimatedAmount: 18500,
      decision: 'approved',
      customerNote: 'Please proceed with original grade OLED assembly.',
      decidedAt: daysAgo(1),
      createdAt: daysAgo(2),
    },
    updates: [
      {
        id: 'demo-upd-4',
        status: 'Ready for Pickup',
        note: 'Post-repair True Tone, touch responsiveness, charging cycle, and battery health QC passed 100%.',
        createdAt: daysAgo(0),
      },
      {
        id: 'demo-upd-3',
        status: 'In Progress',
        note: 'New OLED panel installed and waterproof perimeter adhesive re-applied.',
        createdAt: daysAgo(1),
      },
      {
        id: 'demo-upd-2',
        status: 'Approved',
        note: 'Customer approved Estimate v1 online via secure tracking link.',
        createdAt: daysAgo(1),
      },
      {
        id: 'demo-upd-1',
        status: 'Received',
        note: 'Device checked in with zero screen PIN/password collected. Intake photos archived safely.',
        createdAt: daysAgo(2),
      },
    ],
    photos: [],
    paymentSummary: {
      totalBillable: 18500,
      totalPaid: 5000,
      balanceDue: 13500,
      paymentStatus: 'Partial',
      payments: [
        {
          id: 'demo-pay-1',
          amount: 5000,
          method: 'UPI',
          status: 'Paid',
          referenceNote: 'Advance token via UPI',
          paidAt: daysAgo(1),
        },
      ],
    },
    warranty: {
      id: 'demo-warranty-1',
      durationDays: 180,
      startDate: daysAgo(0).slice(0, 10),
      expiryDate: daysFromNow(180).slice(0, 10),
      coveredComponents: 'OLED display touch/display defects and replacement battery retention',
      exclusions: 'Liquid ingress, accidental drops, or physical crack damage after pickup',
      terms: 'Bring this digital receipt ID for priority warranty verification.',
      status: 'active',
    },
    expiresAt: daysFromNow(30),
  };
}

interface LightboxPhoto {
  id: string;
  src: string;
  caption: string;
  category: PhotoCategory;
  categoryLabel: string;
  timestamp: string;
  deviceTag: string;
}

export function TrackingPortalPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { business, jobs, respondToEstimate } = useAppState();

  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [livePayload, setLivePayload] = useState<TrackingPortalPayload | null>(null);
  const [liveError, setLiveError] = useState<TrackingPortalErrorCode | null>(null);
  const [rpcFallbackMode, setRpcFallbackMode] = useState<boolean>(!isSupabaseConfigured);

  const [customerNote, setCustomerNote] = useState('');
  const [pendingDecision, setPendingDecision] = useState<'approved' | 'rejected' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successBanner, setSuccessBanner] = useState<{
    decision: 'approved' | 'rejected';
    version: number;
  } | null>(null);

  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPhoto | null>(null);
  const [localReviewSubmitted, setLocalReviewSubmitted] = useState<ShopReview | null>(null);

  // Close modals with Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) setLightboxPhoto(null);
        else if (pendingDecision && !submitting) setPendingDecision(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto, pendingDecision, submitting]);

  const isDemoMode = isDemoTrackingToken(token);

  // Fetch customer-safe data from SECURITY DEFINER RPC in live Supabase mode
  useEffect(() => {
    let active = true;
    if (isDemoMode) {
      setLiveError(null);
      setRpcFallbackMode(false);
      setLivePayload(buildDemoTrackingPayload());
      setLoading(false);
      return undefined;
    }
    if (!isSupabaseConfigured) {
      setRpcFallbackMode(true);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    setLiveError(null);
    setLivePayload(null);
    setRpcFallbackMode(false);

    (async () => {
      const result = await fetchTrackingPortal(token);
      if (!active) return;
      if (result.status === 'ok') {
        setLivePayload(result.data);
      } else if (result.status === 'rpc_missing') {
        setRpcFallbackMode(true);
      } else {
        setLiveError(result.status);
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [token, isDemoMode]);

  // Local fallback resolution ONLY when Supabase is unset or Phase 5 RPC is not yet deployed
  const localResolution = useMemo((): {
    job: (typeof jobs)[number] | null;
    error: TrackingPortalErrorCode | null;
    payload: TrackingPortalPayload | null;
  } => {
    if (!rpcFallbackMode) return { job: null, error: null, payload: null };

    const normalized = token.trim();
    if (!normalized) return { job: null, error: 'invalid', payload: null };

    const matched =
      jobs.find(
        (j) =>
          j.trackingToken === normalized ||
          j.repairId.toLowerCase() === normalized.toLowerCase()
      ) ?? null;

    if (!matched) {
      return { job: null, error: 'invalid', payload: null };
    }

    const latestRecord = matched.trackingTokenRecords?.[0];
    if (latestRecord) {
      const st = getTokenStatus(latestRecord);
      if (st === 'revoked') return { job: null, error: 'revoked', payload: null };
      if (st === 'expired') return { job: null, error: 'expired', payload: null };
    }

    const latestApproval: EstimateVersion | null =
      matched.estimateVersions && matched.estimateVersions.length > 0
        ? [...matched.estimateVersions].sort((a, b) => b.estimateVersion - a.estimateVersion)[0]
        : matched.approval.items.length > 0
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
          : null;

    const payBal = getPaymentBalance(matched);
    return {
      job: matched,
      error: null,
      payload: {
        customerName: 'Valued Customer',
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
          upiId: business.upiId,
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
        latestApproval,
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
          totalBillable: payBal.billable,
          totalPaid: payBal.paid,
          balanceDue: payBal.balance,
          paymentStatus: payBal.status,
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
        expiresAt: latestRecord?.expiresAt ?? new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
    };
  }, [rpcFallbackMode, token, jobs, business]);

  const activeError = rpcFallbackMode ? localResolution.error : liveError;
  const payload = rpcFallbackMode ? localResolution.payload : livePayload;
  const localJob = localResolution.job;

  // Group customer-visible evidence photos strictly by category
  const groupedPhotos = useMemo(() => {
    if (!payload || payload.photos.length === 0) return [];
    return EVIDENCE_CATEGORIES.map((meta) => ({
      meta,
      photos: payload.photos.filter((p) => p.category === meta.value),
    })).filter((group) => group.photos.length > 0);
  }, [payload]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex flex-col items-center justify-center p-6">
        <AuroraBackdrop subtle />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
          <p className="text-sm text-[#E5F1F9]/75 font-medium">
            Verifying your secure repair link…
          </p>
        </div>
      </div>
    );
  }

  // Zero-leak generic error screen (invalid / expired / revoked)
  if (activeError || !payload) {
    const info = ERROR_COPY[activeError ?? 'invalid'];
    const ErrIcon = info.Icon;
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        <AuroraBackdrop subtle />
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 w-full max-w-md bg-[#0E2115]/82 backdrop-blur-2xl border border-[#E5F1F9]/[0.14] rounded-2xl p-8 shadow-2xl space-y-4"
        >
          <div className="flex justify-center">
            <RepairProofLogo size="md" showWordmark={false} />
          </div>
          <div
            className={`w-12 h-12 rounded-2xl border mx-auto flex items-center justify-center ${info.tone}`}
          >
            <ErrIcon className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F8FCFF]">{info.title}</h1>
          <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">{info.message}</p>
          <Link
            to="/"
            className="btn-shimmer btn-lime-glow inline-flex items-center justify-center mt-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all"
          >
            Back to RepairProof
          </Link>
        </motion.div>
      </div>
    );
  }

  const { business: shop, job, latestApproval, updates } = payload;
  const activeStage = getActiveStageIndex(job.status);
  const progressFraction =
    job.status === 'Delivered' || job.status === 'Ready for Pickup'
      ? 1
      : activeStage / (TRACK_STAGES.length - 1);

  const sortedUpdates = [...updates].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const displayedUpdates = timelineExpanded ? sortedUpdates : sortedUpdates.slice(0, 3);

  const canRespond =
    Boolean(latestApproval) &&
    latestApproval?.decision === 'pending' &&
    latestApproval.lineItems.length > 0 &&
    job.status !== 'Cancelled' &&
    job.status !== 'Delivered';

  const shopInitials =
    shop.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'RP';

  const handleConfirmDecision = async () => {
    if (!pendingDecision || !latestApproval) return;
    if (isDemoMode) {
      setSubmitError('Demo preview only — estimate decisions are disabled on sample repairs.');
      return;
    }
    setSubmitError('');
    setSubmitting(true);

    const decision = pendingDecision;
    const version = latestApproval.estimateVersion;
    const note = customerNote.trim();

    if (!rpcFallbackMode) {
      const result = await submitEstimateDecision(token, version, decision, note);
      setSubmitting(false);
      if (result.status !== 'ok') {
        setSubmitError(result.message ?? 'Could not record your decision. Please try again.');
        return;
      }
      setLivePayload((prev) => {
        if (!prev || !prev.latestApproval) return prev;
        const decidedAt = result.decidedAt ?? new Date().toISOString();
        const nextStatus = result.newJobStatus ?? (decision === 'approved' ? 'Approved' : 'Cancelled');
        return {
          ...prev,
          job: { ...prev.job, status: nextStatus },
          latestApproval: {
            ...prev.latestApproval,
            decision,
            customerNote: note || undefined,
            decidedAt,
          },
          updates: [
            ...prev.updates,
            {
              id: `upd-local-${Date.now()}`,
              status: nextStatus,
              note:
                decision === 'approved'
                  ? `Customer approved estimate v${version}${note ? ` — "${note}"` : '.'}`
                  : `Customer declined estimate v${version}${note ? ` — "${note}"` : '.'}`,
              createdAt: decidedAt,
            },
          ],
        };
      });
    } else if (localJob) {
      respondToEstimate(localJob.id, decision, 'Customer', note);
      setSubmitting(false);
    } else {
      setSubmitting(false);
      return;
    }

    setPendingDecision(null);
    setCustomerNote('');
    setSuccessBanner({ decision, version });
  };

  const paymentSummary = payload.paymentSummary;
  const warrantyInfo = payload.warranty ?? null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0E2115] to-[#0B1B11] text-[#E5F1F9] pb-16 overflow-x-clip relative print:bg-white print:pb-0">
      <ScrollProgressBeam />
      <AuroraBackdrop subtle />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-fine-grid opacity-50"
      />

      {/* Sticky Brand Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5F1F9]/[0.14] bg-[#0E2115]/82 backdrop-blur-xl print:hidden">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#5FA1CF] to-[#9AC44B] text-[#0B1B11] flex items-center justify-center text-xs font-bold shrink-0 shadow-[0_0_16px_rgba(154,196,75,0.28)]">
              {shopInitials}
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-semibold text-[#F8FCFF] truncate leading-tight">
                {shop.name}
              </p>
              <p className="text-[11px] text-[#E5F1F9]/55 leading-tight">Verified Repair Tracking</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex font-mono text-xs font-semibold px-2.5 py-1 rounded-full bg-[#5FA1CF]/16 border border-[#5FA1CF]/35 text-[#5FA1CF] tabular-nums">
              {job.repairNumber}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#193924]/75 hover:bg-[#5E8647]/45 border border-[#E5F1F9]/[0.16] text-xs font-medium text-[#F8FCFF] rounded-xl transition-all cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5 text-[#5FA1CF]" />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-6 print:hidden">
        {isDemoMode && (
          <div
            role="status"
            className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-2xl border border-[#5FA1CF]/45 bg-[#5FA1CF]/14 px-4 py-3 text-xs text-[#F8FCFF] backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center rounded-full bg-[#5FA1CF]/25 border border-[#5FA1CF]/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E5F1F9] shrink-0">
                Demo Preview
              </span>
              <span className="text-[#E5F1F9]/85 leading-snug">
                Sample read-only repair tracker. Real links are verified privately.
              </span>
            </div>
            <Link
              to="/shops"
              className="font-semibold text-[#9AC44B] hover:underline whitespace-nowrap shrink-0"
            >
              Find a Repair Shop
            </Link>
          </div>
        )}

        {/* Device Summary + Live Stepper inside TiltStage */}
        <TiltStage maxTilt={4}>
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] rounded-2xl p-5 sm:p-7 shadow-[0_28px_75px_-22px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5FA1CF]/75 to-[#9AC44B]/70"
            />

            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E5F1F9]/[0.12]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#5FA1CF]/18 border border-[#5FA1CF]/35 text-[#5FA1CF] tabular-nums">
                    {job.repairNumber}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E5F1F9]/68">
                    {job.deviceType === 'Laptop' ? (
                      <Laptop className="w-3.5 h-3.5 text-[#9AC44B]" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5 text-[#9AC44B]" />
                    )}
                    <span>{job.deviceType}</span>
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FCFF]">
                  {job.deviceName}
                </h1>
                <p className="text-xs sm:text-sm text-[#E5F1F9]/70 mt-1">
                  {job.brand} · {job.model}
                </p>
              </div>
              <StatusBadge status={job.status} />
            </div>

            {/* Live Animated Status Stepper (opaque node backgrounds) */}
            <div className="py-6 border-b border-[#E5F1F9]/[0.12]">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute top-4 left-[12.5%] right-[12.5%] h-[2px] bg-[#E5F1F9]/[0.14] rounded-full overflow-hidden"
                >
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: progressFraction }}
                    transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full origin-left bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B] shadow-[0_0_12px_rgba(154,196,75,0.6)]"
                  />
                </div>

                <div className="grid grid-cols-4 relative z-10">
                  {TRACK_STAGES.map((stage, idx) => {
                    const isCompleted = idx < activeStage || job.status === 'Delivered';
                    const isCurrent = idx === activeStage && job.status !== 'Delivered';
                    const Icon = stage.Icon;
                    return (
                      <div key={stage.key} className="flex flex-col items-center text-center gap-2">
                        <motion.div
                          initial={{ scale: 0.85, opacity: 0.6 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.12 + idx * 0.08 }}
                          className={`relative w-8 h-8 rounded-full bg-[#0E2115] border flex items-center justify-center transition-all ${
                            isCompleted
                              ? 'border-[#9AC44B]/75 text-[#9AC44B] shadow-[0_0_16px_rgba(154,196,75,0.3)]'
                              : isCurrent
                                ? 'border-[#5FA1CF]/85 text-[#F8FCFF] ring-4 ring-[#5FA1CF]/20 shadow-[0_0_18px_rgba(95,161,207,0.4)]'
                                : 'border-[#E5F1F9]/20 text-[#E5F1F9]/48'
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Icon className="w-3.5 h-3.5" />
                          )}
                        </motion.div>
                        <span
                          className={`text-[11px] font-medium ${
                            isCurrent
                              ? 'text-[#F8FCFF]'
                              : isCompleted
                                ? 'text-[#9AC44B]'
                                : 'text-[#E5F1F9]/52'
                          }`}
                        >
                          {stage.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 text-sm">
              <div>
                <p className="text-xs text-[#E5F1F9]/52">Reported Issue</p>
                <p className="text-[#F8FCFF] mt-0.5 leading-snug">{job.reportedIssue}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-[#E5F1F9]/52">Estimated Completion</p>
                <p className="font-mono text-[#F8FCFF] mt-0.5 tabular-nums">
                  {job.expectedCompletionAt
                    ? formatShortDate(job.expectedCompletionAt)
                    : 'Pending bench inspection'}
                </p>
              </div>
            </div>

            {job.accessoriesReceived.length > 0 && (
              <p className="text-xs text-[#E5F1F9]/58 mt-4 pt-4 border-t border-[#E5F1F9]/[0.1]">
                Accessories checked in:{' '}
                <span className="text-[#F8FCFF] font-medium">
                  {job.accessoriesReceived.join(' · ')}
                </span>
              </p>
            )}
          </motion.section>
        </TiltStage>

        {/* Animated Decision Success State */}
        <AnimatePresence>
          {successBanner && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              role="status"
              className={`p-4 sm:p-5 rounded-2xl border flex items-start gap-3 backdrop-blur-xl ${
                successBanner.decision === 'approved'
                  ? 'bg-[#9AC44B]/18 border-[#9AC44B]/50 text-[#F8FCFF]'
                  : 'bg-rose-500/14 border-rose-400/45 text-rose-100'
              }`}
            >
              <CheckCircle2
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  successBanner.decision === 'approved' ? 'text-[#9AC44B]' : 'text-rose-300'
                }`}
              />
              <div>
                <p className="font-semibold text-sm">
                  {successBanner.decision === 'approved'
                    ? `Estimate v${successBanner.version} Approved!`
                    : `Estimate v${successBanner.version} Declined`}
                </p>
                <p className="text-xs text-[#E5F1F9]/80 mt-0.5">
                  {successBanner.decision === 'approved'
                    ? 'Your approval has been timestamped and the technician team has been cleared to begin repair.'
                    : 'Your decision has been recorded. Your device will remain safely at the counter for pickup.'}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Estimate & Approval Card */}
        <section className="bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5F1F9]/[0.12]">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                Estimate &amp; Approval
              </h2>
              {latestApproval && (
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-[#5FA1CF]/18 border border-[#5FA1CF]/35 text-[#5FA1CF]">
                  v{latestApproval.estimateVersion}
                </span>
              )}
            </div>

            {latestApproval && (
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                  latestApproval.decision === 'approved'
                    ? 'bg-[#9AC44B]/20 border-[#9AC44B]/45 text-[#9AC44B]'
                    : latestApproval.decision === 'rejected'
                      ? 'bg-rose-500/18 border-rose-400/40 text-rose-200'
                      : 'bg-amber-500/18 border-amber-400/40 text-amber-200'
                }`}
              >
                {latestApproval.decision === 'approved'
                  ? 'Approved'
                  : latestApproval.decision === 'rejected'
                    ? 'Declined'
                    : 'Pending Decision'}
              </span>
            )}
          </div>

          {!latestApproval || latestApproval.lineItems.length === 0 ? (
            <p className="text-sm text-[#E5F1F9]/70 py-5">
              Your itemized repair quote will appear here once bench inspection finishes.
            </p>
          ) : (
            <>
              <div className="divide-y divide-[#E5F1F9]/[0.09]">
                {latestApproval.lineItems.map((item) => (
                  <div key={item.id} className="py-3 flex items-start justify-between gap-4 text-sm">
                    <div className="min-w-0">
                      <p className="text-[#F8FCFF] font-medium">{item.description}</p>
                      <p className="text-xs text-[#E5F1F9]/55 capitalize mt-0.5">
                        {item.type} · Qty {item.quantity} × {formatINR(item.unitPrice)}
                      </p>
                    </div>
                    <p className="font-mono text-[#F8FCFF] tabular-nums shrink-0">
                      {formatINR(item.quantity * item.unitPrice)}
                    </p>
                  </div>
                ))}
              </div>

              {(() => {
                const itemsSum = latestApproval.lineItems.reduce(
                  (sum, item) => sum + item.quantity * item.unitPrice,
                  0
                );
                const taxDiff = Math.round(latestApproval.estimatedAmount - itemsSum);
                return (
                  <div className="pt-4 mt-1 border-t border-[#E5F1F9]/[0.12] space-y-1.5">
                    {taxDiff > 0 && (
                      <>
                        <div className="flex items-center justify-between text-xs text-[#E5F1F9]/68">
                          <span>Subtotal</span>
                          <span className="font-mono tabular-nums">{formatINR(itemsSum)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#E5F1F9]/68">
                          <span>GST &amp; Taxes</span>
                          <span className="font-mono tabular-nums">{formatINR(taxDiff)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-baseline justify-between gap-4 pt-1">
                      <span className="text-sm font-semibold text-[#F8FCFF]">Total Estimate (INR)</span>
                      <span className="font-mono text-xl sm:text-2xl font-bold text-[#9AC44B] tabular-nums">
                        {formatINR(latestApproval.estimatedAmount)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {canRespond && (
                <div className="mt-5 pt-5 border-t border-[#E5F1F9]/[0.12] space-y-3 print:hidden">
                  <label htmlFor="portal-note" className="block text-xs font-medium text-[#E5F1F9]/82">
                    Optional note for the repair bench
                  </label>
                  <input
                    id="portal-note"
                    type="text"
                    maxLength={500}
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="e.g., Please proceed with original OLED assembly"
                    className="w-full px-3.5 py-2.5 bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setSubmitError('');
                        setPendingDecision('approved');
                      }}
                      className="btn-shimmer inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-sm font-bold rounded-xl shadow-[0_0_24px_rgba(154,196,75,0.35)] transition-all cursor-pointer"
                    >
                      <ThumbsUp className="w-4 h-4" />
                      <span>Approve Estimate</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        setSubmitError('');
                        setPendingDecision('rejected');
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#0B1B11]/85 hover:bg-rose-500/16 border border-rose-400/40 text-rose-200 text-sm font-semibold rounded-xl transition-all cursor-pointer"
                    >
                      <ThumbsDown className="w-4 h-4" />
                      <span>Reject Estimate</span>
                    </motion.button>
                  </div>
                </div>
              )}

              {latestApproval.decidedAt && (
                <p className="text-xs text-[#E5F1F9]/70 mt-4 pt-4 border-t border-[#E5F1F9]/[0.1]">
                  Decision recorded on{' '}
                  <span className="font-mono text-[#F8FCFF]">
                    {formatDateTime(latestApproval.decidedAt)}
                  </span>
                  {latestApproval.customerNote ? (
                    <span className="block mt-1 italic text-[#F8FCFF]/90">
                      &ldquo;{latestApproval.customerNote}&rdquo;
                    </span>
                  ) : null}
                </p>
              )}
            </>
          )}
        </section>

        {/* Expandable Timestamped Status Timeline */}
        <section className="bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5F1F9]/[0.12]">
            <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
              Status Timeline ({sortedUpdates.length})
            </h2>
            {sortedUpdates.length > 3 && (
              <button
                type="button"
                onClick={() => setTimelineExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B] transition-colors cursor-pointer"
              >
                <span>{timelineExpanded ? 'Show Less' : `View All ${sortedUpdates.length}`}</span>
                {timelineExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <ol className="mt-5 space-y-5">
            {displayedUpdates.map((update, idx) => (
              <li key={update.id} className="relative pl-6">
                <span
                  className={`absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ${
                    idx === 0
                      ? 'bg-[#9AC44B] ring-4 ring-[#9AC44B]/22 shadow-[0_0_12px_rgba(154,196,75,0.6)]'
                      : 'bg-[#5E8647]'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F8FCFF]">{update.status}</span>
                  <span className="font-mono text-xs text-[#E5F1F9]/52 tabular-nums">
                    {formatDateTime(update.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-[#E5F1F9]/75 mt-1 leading-relaxed">{update.note}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Authorized Evidence Gallery Grouped by Category + Lightbox */}
        {groupedPhotos.length > 0 && (
          <section className="bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="pb-4 border-b border-[#E5F1F9]/[0.12]">
              <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                Authorized Evidence Gallery
              </h2>
              <p className="text-xs text-[#E5F1F9]/62 mt-0.5">
                Tap any bench photo to inspect full resolution. Only customer-approved photos appear here.
              </p>
            </div>

            {groupedPhotos.map(({ meta, photos }) => (
              <div key={meta.value} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5FA1CF]">
                    {meta.label}
                  </h3>
                  <span className="font-mono text-[11px] text-[#E5F1F9]/50 tabular-nums">
                    {photos.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {photos.map((photo) => {
                    const src = photo.signedUrl ?? '';
                    return (
                      <motion.button
                        key={photo.id}
                        type="button"
                        whileHover={{ y: -2 }}
                        onClick={() =>
                          setLightboxPhoto({
                            id: photo.id,
                            src,
                            caption: photo.description,
                            category: photo.category,
                            categoryLabel: meta.label,
                            timestamp: formatDateTime(photo.createdAt),
                            deviceTag: job.deviceName,
                          })
                        }
                        className="group text-left rounded-xl overflow-hidden border border-[#E5F1F9]/[0.12] hover:border-[#9AC44B]/45 bg-[#0B1B11]/75 transition-all cursor-pointer"
                      >
                        <div className="relative">
                          <EvidenceImage
                            src={src}
                            alt={photo.description}
                            category={photo.category}
                            deviceTag={job.deviceName}
                            timestamp={formatShortDate(photo.createdAt)}
                          />
                          <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-lg bg-black/55 border border-white/15 flex items-center justify-center text-[#F8FCFF] opacity-80 group-hover:opacity-100 transition-opacity">
                            <Expand className="w-3.5 h-3.5" />
                          </span>
                        </div>
                        <div className="p-3.5">
                          <p className="text-xs font-medium text-[#F8FCFF]">{photo.description}</p>
                          <p className="font-mono text-[11px] text-[#E5F1F9]/52 mt-1">
                            {formatDateTime(photo.createdAt)}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Live Payment & Receipt Summary (RPC or Local) */}
        {paymentSummary && (
          <section className="bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5F1F9]/[0.12]">
              <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                Payment &amp; Digital Receipt
              </h2>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                    paymentSummary.paymentStatus === 'Paid'
                      ? 'bg-[#9AC44B]/20 border-[#9AC44B]/45 text-[#9AC44B]'
                      : paymentSummary.paymentStatus === 'Partial'
                        ? 'bg-amber-500/18 border-amber-400/45 text-amber-200'
                        : 'bg-[#E5F1F9]/[0.08] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/75'
                  }`}
                >
                  {paymentSummary.paymentStatus}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#193924]/70 border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] hover:border-[#9AC44B]/50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#5FA1CF]" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 text-sm">
              <div>
                <p className="text-xs text-[#E5F1F9]/52">Total Bill</p>
                <p className="font-mono font-semibold text-[#F8FCFF] mt-0.5 tabular-nums">
                  {formatINR(paymentSummary.totalBillable)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#E5F1F9]/52">Paid</p>
                <p className="font-mono font-semibold text-[#9AC44B] mt-0.5 tabular-nums">
                  {formatINR(paymentSummary.totalPaid)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#E5F1F9]/52">Balance Due</p>
                <p className="font-mono font-semibold text-amber-300 mt-0.5 tabular-nums">
                  {formatINR(paymentSummary.balanceDue)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Warranty Certificate Card (RPC or Local) */}
        {warrantyInfo && warrantyInfo.durationDays > 0 && (
          <section className="relative bg-gradient-to-br from-[#5FA1CF]/18 via-[#193924]/82 to-[#9AC44B]/14 backdrop-blur-2xl border border-[#5FA1CF]/40 rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E5F1F9]/[0.12]">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#9AC44B] shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F8FCFF]">
                    {warrantyInfo.durationDays}-Day Service Warranty
                  </h2>
                  <p className="font-mono text-xs text-[#5FA1CF]">
                    {formatShortDate(warrantyInfo.startDate)} → {formatShortDate(warrantyInfo.expiryDate)}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border capitalize ${
                  warrantyInfo.status === 'active'
                    ? 'bg-[#9AC44B]/20 text-[#9AC44B] border-[#9AC44B]/45'
                    : 'bg-rose-500/18 text-rose-200 border-rose-400/40'
                }`}
              >
                {warrantyInfo.status}
              </span>
            </div>
            <p className="text-xs text-[#E5F1F9]/85 leading-relaxed">
              {warrantyInfo.coveredComponents}
            </p>
            {warrantyInfo.exclusions && (
              <p className="text-[11px] text-[#E5F1F9]/60 leading-relaxed">
                Exclusions: {warrantyInfo.exclusions}
              </p>
            )}
          </section>
        )}

        {/* Verified Customer Review (strictly when Delivered) */}
        {job.status === 'Delivered' && (
          <RateRepairCard
            token={token}
            shopName={shop.name}
            existingReview={
              localReviewSubmitted ?? payload.review ?? readLocalReviews()[token] ?? null
            }
            customerDisplayName={payload.customerName}
            previewBusinessId={
              localJob ? `shop-koramangala-01` : undefined
            }
            previewJobId={localJob?.id}
            onReviewSubmitted={(review: ShopReview) => {
              setLivePayload((prev) =>
                prev ? { ...prev, review } : prev
              );
              setLocalReviewSubmitted(review);
            }}
          />
        )}

        {/* Shop Location & Directions Card */}
        <ShopLocationCard
          name={shop.name}
          phone={shop.phone}
          address={shop.address}
          city={shop.city}
          state={shop.state}
          pincode={shop.pincode}
          latitude={shop.latitude}
          longitude={shop.longitude}
          googleMapsUrl={shop.googleMapsUrl}
        />

        <footer className="text-[11px] text-[#E5F1F9]/48 text-center pt-1">
          Powered by RepairProof · Have multiple devices?{' '}
          <Link to="/customer/login" className="text-[#5FA1CF] hover:text-[#9AC44B] underline underline-offset-2">
            Sign in to Customer Portal
          </Link>
        </footer>
      </main>

      {/* White-paper Printable Receipt (visible strictly on window.print()) */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <PrintableReceipt
          mode="print-only"
          business={{
            name: shop.name,
            phone: shop.phone,
            address: shop.address,
            city: shop.city,
            state: shop.state,
            pincode: shop.pincode,
            gstNumber: shop.gstNumber,
          }}
          customer={{
            name: payload.customerName ?? 'Customer',
          }}
          job={{
            repairNumber: job.repairNumber,
            deviceName: job.deviceName,
            deviceType: job.deviceType,
            reportedIssue: job.reportedIssue,
            createdAt: job.createdAt,
            status: job.status,
          }}
          lineItems={latestApproval?.lineItems ?? []}
          taxRatePercent={shop.taxRatePercent ?? 0}
          totalBillable={
            paymentSummary?.totalBillable ??
            job.finalCost ??
            latestApproval?.estimatedAmount ??
            job.estimatedCost
          }
          totalPaid={paymentSummary?.totalPaid ?? 0}
          balanceDue={
            paymentSummary?.balanceDue ??
            (job.finalCost ?? latestApproval?.estimatedAmount ?? job.estimatedCost)
          }
          payments={paymentSummary?.payments ?? []}
          warranty={warrantyInfo}
        />
      </div>

      {/* Estimate Decision Confirmation Modal */}
      <AnimatePresence>
        {pendingDecision && latestApproval && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-decision-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="w-full max-w-md bg-[#0E2115] border border-[#E5F1F9]/[0.18] rounded-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="confirm-decision-title"
                  className="font-display text-xl font-bold text-[#F8FCFF]"
                >
                  {pendingDecision === 'approved'
                    ? `Approve Estimate v${latestApproval.estimateVersion}?`
                    : `Reject Estimate v${latestApproval.estimateVersion}?`}
                </h3>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingDecision(null)}
                  aria-label="Close confirmation dialog"
                  className="p-1 text-[#E5F1F9]/55 hover:text-[#F8FCFF] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-[#E5F1F9]/78 leading-relaxed">
                {pendingDecision === 'approved' ? (
                  <>
                    You are authorizing{' '}
                    <span className="font-mono font-bold text-[#9AC44B]">
                      {formatINR(latestApproval.estimatedAmount)}
                    </span>{' '}
                    for <span className="text-[#F8FCFF] font-medium">{job.deviceName}</span>. This decision will be timestamped on your repair record.
                  </>
                ) : (
                  <>
                    You are declining the{' '}
                    <span className="font-mono font-bold text-rose-300">
                      {formatINR(latestApproval.estimatedAmount)}
                    </span>{' '}
                    estimate for <span className="text-[#F8FCFF] font-medium">{job.deviceName}</span>. No repair work will begin.
                  </>
                )}
              </p>

              {customerNote.trim() && (
                <div className="p-3 rounded-xl bg-[#0B1B11] border border-[#E5F1F9]/[0.1] text-xs text-[#E5F1F9]/80">
                  <span className="text-[#E5F1F9]/52 block mb-0.5">Your note:</span>
                  &ldquo;{customerNote.trim()}&rdquo;
                </div>
              )}

              {submitError && (
                <p className="text-xs text-rose-200 bg-rose-500/14 border border-rose-400/35 rounded-xl p-2.5">
                  {submitError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingDecision(null)}
                  className="px-4 py-2.5 bg-[#193924] hover:bg-[#234C31] text-xs font-medium text-[#F8FCFF] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDecision}
                  className={`px-5 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50 ${
                    pendingDecision === 'approved'
                      ? 'bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] shadow-[0_0_20px_rgba(154,196,75,0.35)]'
                      : 'bg-rose-500 hover:bg-rose-400 text-white'
                  }`}
                >
                  {submitting
                    ? 'Submitting…'
                    : pendingDecision === 'approved'
                      ? 'Confirm Approval'
                      : 'Confirm Rejection'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Evidence Lightbox Modal */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxPhoto(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Evidence photo viewer"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-3xl bg-[#0E2115] border border-[#E5F1F9]/[0.18] rounded-2xl overflow-hidden shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo viewer"
                className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <EvidenceImage
                src={lightboxPhoto.src}
                alt={lightboxPhoto.caption}
                category={lightboxPhoto.category}
                deviceTag={lightboxPhoto.deviceTag}
                timestamp={lightboxPhoto.timestamp}
                className="max-h-[70vh] object-contain"
              />

              <div className="p-4 sm:p-5 border-t border-[#E5F1F9]/[0.12] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5FA1CF]">
                    {lightboxPhoto.categoryLabel}
                  </span>
                  <p className="text-sm font-medium text-[#F8FCFF] mt-0.5">
                    {lightboxPhoto.caption}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#E5F1F9]/55">
                  {lightboxPhoto.timestamp}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
