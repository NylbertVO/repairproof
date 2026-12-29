import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ImagePlus,
  Layers,
  LifeBuoy,
  LogOut,
  PauseCircle,
  Pencil,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal } from '../components/ui/Modal';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  adminApprovePayment,
  adminListBusinesses,
  adminListSubscriptionPayments,
  adminListSupportTickets,
  adminRejectPayment,
  adminUpdateBusiness,
  adminUpdateSupportTicket,
  checkIsPlatformAdmin,
  fetchPlatformSettings,
  listSubscriptionPlans,
  savePlatformSettings,
  updateSubscriptionPlan,
} from '../services/phase11Service';
import type {
  AccountStatus,
  AdminBusinessSummary,
  PlanId,
  PlatformSettings,
  SubscriptionPayment,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
  SupportTicket,
  SupportTicketStatus,
} from '../types';
import {
  computeUsagePercent,
  formatLimitStatusLabel,
  getLimitStatus,
  isSubscriptionExpired,
  parseFeaturesText,
  sanitizeSafeHttpOrDataImageUrl,
} from '../utils/phase11Helpers';
import { formatDateTime, formatINR, formatShortDate } from '../utils/repairLogic';

type AdminTab = 'businesses' | 'payments' | 'plans' | 'settings' | 'tickets';

const CARD_CLS = 'bg-[#0E2115]/82 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

const ALLOWED_QR_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_QR_BYTES = 500 * 1024;

function statusBadgeCls(status: AccountStatus): string {
  switch (status) {
    case 'active':
      return 'bg-[#9AC44B]/18 text-[#9AC44B] border-[#9AC44B]/40';
    case 'pending_review':
      return 'bg-[#5FA1CF]/18 text-[#5FA1CF] border-[#5FA1CF]/40';
    case 'paused':
      return 'bg-amber-500/18 text-amber-300 border-amber-400/40';
    case 'suspended':
    case 'rejected':
      return 'bg-rose-500/18 text-rose-300 border-rose-400/40';
    default:
      return 'bg-[#E5F1F9]/10 text-[#E5F1F9]/75 border-[#E5F1F9]/20';
  }
}

function paymentStatusCls(status: SubscriptionPaymentStatus): string {
  if (status === 'approved') return 'bg-[#9AC44B]/18 text-[#9AC44B] border-[#9AC44B]/40';
  if (status === 'rejected') return 'bg-rose-500/18 text-rose-300 border-rose-400/40';
  return 'bg-amber-500/18 text-amber-300 border-amber-400/40';
}

function ticketStatusCls(status: SupportTicketStatus): string {
  if (status === 'resolved') return 'bg-[#9AC44B]/18 text-[#9AC44B] border-[#9AC44B]/40';
  if (status === 'in_progress') return 'bg-[#5FA1CF]/18 text-[#5FA1CF] border-[#5FA1CF]/40';
  return 'bg-amber-500/18 text-amber-300 border-amber-400/40';
}

export function SuperAdminPage() {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const renderShell = (content: React.ReactNode) => (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0E2115] to-[#0E2115] text-[#E5F1F9] flex flex-col overflow-x-clip relative">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-36 left-1/4 w-[620px] h-[340px] rounded-full blur-[110px]"
          style={{
            background:
              'linear-gradient(120deg, rgba(94,134,71,0.28) 0%, rgba(95,161,207,0.22) 60%, transparent 100%)',
          }}
        />
        <div
          className="absolute bottom-0 right-0 w-[520px] h-[320px] rounded-full blur-[110px]"
          style={{
            background:
              'radial-gradient(circle, rgba(154,196,75,0.14) 0%, rgba(25,57,36,0.2) 55%, transparent 80%)',
          }}
        />
        <div className="bg-river-grain absolute inset-0" />
      </div>

      <header className="sticky top-0 z-30 h-16 bg-[#0E2115]/82 backdrop-blur-xl border-b border-[#E5F1F9]/[0.14] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <RepairProofLogo size="sm" />
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#9AC44B]/15 border border-[#9AC44B]/40 text-[11px] font-bold uppercase tracking-wider text-[#9AC44B] whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5" />
            Platform Super Admin
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {user?.email && (
            <span className="hidden md:inline text-xs text-[#E5F1F9]/68 font-mono truncate max-w-[240px]">
              {user.email}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5F1F9]/[0.16] bg-[#193924]/70 hover:bg-rose-500/18 hover:border-rose-400/45 hover:text-rose-200 text-xs font-semibold text-[#E5F1F9] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
        {content}
      </main>
    </div>
  );

  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSchemaMissing, setAdminSchemaMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('businesses');
  const [loadingData, setLoadingData] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Data state
  const [businesses, setBusinesses] = useState<AdminBusinessSummary[]>([]);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Filters & drafts
  const [bizSearch, setBizSearch] = useState('');
  const [bizStatusFilter, setBizStatusFilter] = useState<'all' | AccountStatus>('all');
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
  const [editingBiz, setEditingBiz] = useState<AdminBusinessSummary | null>(null);

  const [paymentFilter, setPaymentFilter] = useState<'all' | SubscriptionPaymentStatus>('pending');
  const [rejectModalPayment, setRejectModalPayment] = useState<SubscriptionPayment | null>(null);
  const [rejectRemark, setRejectRemark] = useState('');

  const [planDrafts, setPlanDrafts] = useState<
    Record<string, { name: string; priceInr: string; monthlyJobLimit: string; featuresText: string; isActive: boolean }>
  >({});

  const [settingsDraft, setSettingsDraft] = useState({
    paymentQrUrl: '',
    upiId: '',
    supportWhatsapp: '',
    supportPhone: '',
    supportEmail: '',
    paymentInstructions: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [qrPreviewFailed, setQrPreviewFailed] = useState(false);

  const [ticketFilter, setTicketFilter] = useState<'all' | SupportTicketStatus>('all');
  const [ticketDrafts, setTicketDrafts] = useState<
    Record<string, { status: SupportTicketStatus; adminReply: string }>
  >({});

  const syncPlanDrafts = useCallback((list: SubscriptionPlan[]) => {
    const next: Record<
      string,
      { name: string; priceInr: string; monthlyJobLimit: string; featuresText: string; isActive: boolean }
    > = {};
    for (const p of list) {
      next[p.id] = {
        name: p.name,
        priceInr: String(p.priceInr),
        monthlyJobLimit: p.monthlyJobLimit === null ? '' : String(p.monthlyJobLimit),
        featuresText: p.features.join('\n'),
        isActive: p.isActive,
      };
    }
    setPlanDrafts(next);
  }, []);

  const syncTicketDrafts = useCallback((list: SupportTicket[]) => {
    const next: Record<string, { status: SupportTicketStatus; adminReply: string }> = {};
    for (const t of list) {
      next[t.id] = {
        status: t.status,
        adminReply: t.adminReply ?? '',
      };
    }
    setTicketDrafts(next);
  }, []);

  const syncExpiryDrafts = useCallback((list: AdminBusinessSummary[]) => {
    const next: Record<string, string> = {};
    for (const b of list) {
      next[b.id] = b.subscriptionExpiresAt ? b.subscriptionExpiresAt.slice(0, 10) : '';
    }
    setExpiryDrafts(next);
  }, []);

  const loadAllAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [bizRes, payRes, planRes, setRes, tktRes] = await Promise.all([
        adminListBusinesses(),
        adminListSubscriptionPayments(),
        listSubscriptionPlans(),
        fetchPlatformSettings(),
        adminListSupportTickets(),
      ]);

      setBusinesses(bizRes.businesses);
      syncExpiryDrafts(bizRes.businesses);

      setPayments(payRes.payments);
      setPlans(planRes.plans);
      syncPlanDrafts(planRes.plans);

      setSettings(setRes.settings);
      setSettingsDraft({
        paymentQrUrl: setRes.settings.paymentQrUrl ?? '',
        upiId: setRes.settings.upiId ?? '',
        supportWhatsapp: setRes.settings.supportWhatsapp ?? '',
        supportPhone: setRes.settings.supportPhone ?? '',
        supportEmail: setRes.settings.supportEmail ?? '',
        paymentInstructions: setRes.settings.paymentInstructions,
      });

      setTickets(tktRes.tickets);
      syncTicketDrafts(tktRes.tickets);

      setIsFallback(
        bizRes.isFallback ||
          payRes.isFallback ||
          planRes.isFallback ||
          setRes.isFallback ||
          tktRes.isFallback
      );
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Failed to load admin console',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [showToast, syncExpiryDrafts, syncPlanDrafts, syncTicketDrafts]);

  useEffect(() => {
    let active = true;
    const verifyAdmin = async () => {
      setCheckingAdmin(true);
      try {
        const res = await checkIsPlatformAdmin();
        if (!active) return;
        setIsAdmin(res.isAdmin);
        setAdminSchemaMissing(res.isFallback);
        if (res.isAdmin) {
          await loadAllAdminData();
        }
      } catch {
        if (!active) return;
        setIsAdmin(false);
      } finally {
        if (active) setCheckingAdmin(false);
      }
    };
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [loadAllAdminData]);

  const kpis = useMemo(() => {
    const pendingPayments = payments.filter((p) => p.status === 'pending').length;
    const openTickets = tickets.filter((t) => t.status !== 'resolved').length;
    const activePaidPlans = businesses.filter(
      (b) => b.accountStatus === 'active' && b.planTier !== 'free'
    ).length;
    return {
      totalBusinesses: businesses.length,
      pendingPayments,
      openTickets,
      activePaidPlans,
    };
  }, [businesses, payments, tickets]);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      if (bizStatusFilter !== 'all' && b.accountStatus !== bizStatusFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q)
      );
    });
  }, [businesses, bizSearch, bizStatusFilter]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === 'all') return payments;
    return payments.filter((p) => p.status === paymentFilter);
  }, [payments, paymentFilter]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const handleUpdateBusiness = async (
    biz: AdminBusinessSummary,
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
    successMsg: string
  ) => {
    setBusyId(`biz-${biz.id}`);
    try {
      await adminUpdateBusiness(biz.id, patch, isFallback);
      setBusinesses((prev) =>
        prev.map((item) => (item.id === biz.id ? { ...item, ...patch } : item))
      );
      setEditingBiz((prev) => (prev && prev.id === biz.id ? { ...prev, ...patch } : prev));
      showToast({ variant: 'success', title: successMsg, description: biz.name });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update shop.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePlanOverride = async (biz: AdminBusinessSummary, planTier: PlanId) => {
    const matchedPlan = plans.find((p) => p.id === planTier);
    const monthlyJobLimit = matchedPlan ? matchedPlan.monthlyJobLimit : biz.monthlyJobLimit;
    await handleUpdateBusiness(
      biz,
      { planTier, monthlyJobLimit },
      `Plan set to ${matchedPlan?.name ?? planTier}`
    );
  };

  const handleSaveExpiry = async (biz: AdminBusinessSummary) => {
    const rawDate = expiryDrafts[biz.id]?.trim() || '';
    const isoDate = rawDate ? new Date(`${rawDate}T23:59:59.000Z`).toISOString() : null;
    await handleUpdateBusiness(
      biz,
      { subscriptionExpiresAt: isoDate },
      isoDate ? 'Expiry date updated' : 'Expiry date cleared'
    );
  };

  const handleApprovePayment = async (payment: SubscriptionPayment) => {
    setBusyId(`pay-${payment.id}`);
    try {
      await adminApprovePayment(payment.id, 30, isFallback);
      showToast({
        variant: 'success',
        title: 'Payment approved (+30 days)',
        description: `UTR ${payment.utrReference} activated.`,
      });
      await loadAllAdminData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Approval failed',
        description: err instanceof Error ? err.message : 'Unable to approve payment.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRejectPayment = async () => {
    if (!rejectModalPayment) return;
    setBusyId(`pay-${rejectModalPayment.id}`);
    try {
      await adminRejectPayment(rejectModalPayment.id, rejectRemark, isFallback);
      showToast({
        variant: 'success',
        title: 'Payment rejected',
        description: `UTR ${rejectModalPayment.utrReference} marked rejected.`,
      });
      setRejectModalPayment(null);
      setRejectRemark('');
      await loadAllAdminData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Rejection failed',
        description: err instanceof Error ? err.message : 'Unable to reject payment.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePlan = async (plan: SubscriptionPlan) => {
    const draft = planDrafts[plan.id];
    if (!draft) return;
    const priceInr = Number.parseInt(draft.priceInr, 10);
    if (Number.isNaN(priceInr) || priceInr < 0) {
      showToast({ variant: 'error', title: 'Invalid price', description: 'Enter a valid ₹ amount.' });
      return;
    }
    const limitRaw = draft.monthlyJobLimit.trim();
    let monthlyJobLimit: number | null = null;
    if (limitRaw !== '') {
      const parsedLimit = Number.parseInt(limitRaw, 10);
      if (Number.isNaN(parsedLimit) || parsedLimit < 1) {
        showToast({
          variant: 'error',
          title: 'Invalid job limit',
          description: 'Leave blank for Unlimited, or enter a positive integer.',
        });
        return;
      }
      monthlyJobLimit = parsedLimit;
    }

    const updatedPlan: SubscriptionPlan = {
      ...plan,
      name: draft.name.trim() || plan.name,
      priceInr,
      monthlyJobLimit,
      features: parseFeaturesText(draft.featuresText),
      isActive: draft.isActive,
    };

    setBusyId(`plan-${plan.id}`);
    try {
      const res = await updateSubscriptionPlan(updatedPlan, isFallback);
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? res.plan : p)));
      showToast({
        variant: 'success',
        title: `${res.plan.name} plan saved`,
        description: `${formatINR(res.plan.priceInr)} / month`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not save plan',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleQrFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_QR_MIME.has(file.type)) {
      showToast({
        variant: 'error',
        title: 'Unsupported image format',
        description: 'Upload a PNG, JPG, or WebP QR code image.',
      });
      return;
    }
    if (file.size > MAX_QR_BYTES) {
      showToast({
        variant: 'error',
        title: 'Image too large',
        description: 'Please keep the QR image under 500 KB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeSafeHttpOrDataImageUrl(result);
      if (!safe) {
        showToast({ variant: 'error', title: 'Invalid image data' });
        return;
      }
      setSettingsDraft((prev) => ({ ...prev, paymentQrUrl: safe }));
      showToast({ variant: 'success', title: 'QR image loaded', description: 'Click Save Settings to publish.' });
    };
    reader.onerror = () => {
      showToast({ variant: 'error', title: 'Could not read image file' });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async () => {
    const rawQr = settingsDraft.paymentQrUrl.trim();
    if (rawQr && !sanitizeSafeHttpOrDataImageUrl(rawQr)) {
      showToast({
        variant: 'error',
        title: 'Invalid QR URL',
        description: 'Enter a valid https:// image URL or upload a PNG/JPG/WebP image.',
      });
      return;
    }
    setSavingSettings(true);
    try {
      const res = await savePlatformSettings(
        {
          paymentQrUrl: rawQr || null,
          upiId: settingsDraft.upiId.trim() || null,
          supportWhatsapp: settingsDraft.supportWhatsapp.trim() || null,
          supportPhone: settingsDraft.supportPhone.trim() || null,
          supportEmail: settingsDraft.supportEmail.trim() || null,
          paymentInstructions: settingsDraft.paymentInstructions.trim(),
        },
        isFallback
      );
      setSettings(res.settings);
      showToast({
        variant: 'success',
        title: 'QR & support settings saved',
        description: 'All shops will see the updated payment QR and contacts.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not save settings',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveTicket = async (ticket: SupportTicket) => {
    const draft = ticketDrafts[ticket.id];
    if (!draft) return;
    setBusyId(`tkt-${ticket.id}`);
    try {
      await adminUpdateSupportTicket(
        ticket.id,
        {
          status: draft.status,
          adminReply: draft.adminReply.trim() || null,
        },
        isFallback
      );
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                status: draft.status,
                adminReply: draft.adminReply.trim() || null,
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
      showToast({
        variant: 'success',
        title: 'Ticket updated',
        description: `Status set to ${draft.status.replace('_', ' ')}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not update ticket',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const adminSqlSnippet = `INSERT INTO public.platform_admins (user_id, note)\nVALUES ('${user?.id ?? 'YOUR-AUTH-USER-UUID'}', 'Primary platform admin')\nON CONFLICT (user_id) DO NOTHING;`;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(adminSqlSnippet);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      showToast({ variant: 'error', title: 'Unable to copy SQL' });
    }
  };

  const previewQrUrl = sanitizeSafeHttpOrDataImageUrl(settingsDraft.paymentQrUrl);

  useEffect(() => {
    setQrPreviewFailed(false);
  }, [previewQrUrl]);

  if (checkingAdmin) {
    return renderShell(
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center">
        <RefreshCw className="w-6 h-6 text-[#9AC44B] animate-spin" />
        <p className="text-sm text-[#E5F1F9]/70">Verifying platform admin permissions…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return renderShell(
      <div className="min-h-[65vh] flex items-center justify-center p-4">
        <div className="w-full max-w-xl rounded-2xl border border-[#E5F1F9]/[0.16] bg-[#0E2115]/92 backdrop-blur-2xl p-8 space-y-5 shadow-2xl text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-[11px] font-bold uppercase tracking-wider text-rose-200">
              Restricted Area
            </span>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">
              Super Admin Access Required
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">
              {adminSchemaMissing
                ? 'Phase 11 database tables have not been detected yet. Run supabase/migrations/009_phase11_subscriptions_qr_support.sql in your Supabase SQL Editor, then add your Auth user ID to public.platform_admins.'
                : 'This control center is strictly locked by server-side is_platform_admin() checks. Your current account is not listed in public.platform_admins.'}
            </p>
          </div>

          <div className="text-left rounded-xl bg-[#07120B]/80 border border-[#E5F1F9]/[0.12] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5FA1CF]">
                Grant Super Admin SQL
              </span>
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#193924] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-[11px] font-medium text-[#E5F1F9] cursor-pointer"
              >
                {copiedSql ? <Check className="w-3 h-3 text-[#9AC44B]" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSql ? 'Copied' : 'Copy SQL'}</span>
              </button>
            </div>
            <pre className="font-mono text-[11px] text-[#E5F1F9]/85 overflow-x-auto whitespace-pre-wrap break-all">
              {adminSqlSnippet}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-sm font-bold shadow-[0_0_24px_rgba(154,196,75,0.3)] transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboard
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E5F1F9]/[0.16] bg-[#193924]/70 hover:bg-rose-500/18 hover:border-rose-400/45 text-sm font-semibold text-[#E5F1F9] cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; Icon: typeof Building2; count?: number }> = [
    { id: 'businesses', label: 'Businesses', Icon: Building2, count: businesses.length },
    {
      id: 'payments',
      label: 'Payment Approvals',
      Icon: CreditCard,
      count: kpis.pendingPayments > 0 ? kpis.pendingPayments : undefined,
    },
    { id: 'plans', label: 'Plans & Pricing', Icon: Layers },
    { id: 'settings', label: 'QR & Support Settings', Icon: QrCode },
    {
      id: 'tickets',
      label: 'Support Tickets',
      Icon: LifeBuoy,
      count: kpis.openTickets > 0 ? kpis.openTickets : undefined,
    },
  ];

  return renderShell(
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9AC44B] uppercase tracking-wider mb-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Platform Authority</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Super Admin Control Center
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              Manage shop accounts, verify manual UPI QR payments, tune plans, and answer shop tickets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAllAdminData()}
            disabled={loadingData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E5F1F9]/[0.16] bg-[#193924]/70 hover:bg-[#1F472D] text-xs font-semibold text-[#E5F1F9] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Refresh All
          </button>
        </div>

        {/* KPI Strip */}
        <section aria-label="Platform metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`${CARD_CLS} p-5`}>
            <p className="text-xs font-medium text-[#E5F1F9]/70">Total Businesses</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F8FCFF] mt-2 tabular-nums">
              {kpis.totalBusinesses}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Registered repair shops</p>
          </div>
          <div className={`${CARD_CLS} p-5`}>
            <p className="text-xs font-medium text-[#E5F1F9]/70">Pending Payments</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-amber-400 mt-2 tabular-nums">
              {kpis.pendingPayments}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Awaiting UTR verification</p>
          </div>
          <div className={`${CARD_CLS} p-5`}>
            <p className="text-xs font-medium text-[#E5F1F9]/70">Open Support Tickets</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#5FA1CF] mt-2 tabular-nums">
              {kpis.openTickets}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Open or in progress</p>
          </div>
          <div className={`${CARD_CLS} p-5`}>
            <p className="text-xs font-medium text-[#E5F1F9]/70">Active Paid Plans</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#9AC44B] mt-2 tabular-nums">
              {kpis.activePaidPlans}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Starter, Pro &amp; Enterprise</p>
          </div>
        </section>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-[#E5F1F9]/[0.12] pb-3">
          {tabs.map(({ id, label, Icon, count }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#9AC44B] text-[#0E2115] border-[#9AC44B] shadow-[0_0_20px_rgba(154,196,75,0.28)]'
                    : 'bg-[#0E2115]/75 text-[#E5F1F9]/78 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/50 hover:text-[#F8FCFF]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-[#0E2115]/20 text-[#0E2115]' : 'bg-[#5FA1CF]/20 text-[#E5F1F9]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: BUSINESSES */}
        {activeTab === 'businesses' && (
          <section className="space-y-4">
            <div className={`${CARD_CLS} p-4 flex flex-col sm:flex-row gap-3`}>
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#E5F1F9]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bizSearch}
                  onChange={(e) => setBizSearch(e.target.value)}
                  placeholder="Search shop name, city, email, or phone…"
                  className={`${INPUT_CLS} pl-10`}
                />
              </div>
              <select
                value={bizStatusFilter}
                onChange={(e) => setBizStatusFilter(e.target.value as 'all' | AccountStatus)}
                className={`${INPUT_CLS} sm:w-48`}
                aria-label="Filter businesses by status"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="pending_review">Pending Review</option>
                <option value="paused">Paused</option>
                <option value="suspended">Suspended</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {filteredBusinesses.length === 0 ? (
              <div className={`${CARD_CLS} p-10 text-center text-sm text-[#E5F1F9]/60`}>
                No repair shops match your filter.
              </div>
            ) : (
              <div className={`${CARD_CLS} overflow-hidden`}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1060px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E5F1F9]/[0.12] bg-[#0B1A10]/60 text-[11px] font-mono uppercase tracking-[0.1em] text-[#E5F1F9]/60">
                        <th className="px-4 py-3.5 font-medium">Shop &amp; Owner</th>
                        <th className="px-4 py-3.5 font-medium">Active Plan</th>
                        <th className="px-4 py-3.5 font-medium">Orders This Month</th>
                        <th className="px-4 py-3.5 font-medium text-right">All-Time Jobs</th>
                        <th className="px-4 py-3.5 font-medium">Limit Status</th>
                        <th className="px-4 py-3.5 font-medium">Expiry Date</th>
                        <th className="px-4 py-3.5 font-medium">Account Status</th>
                        <th className="px-4 py-3.5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5F1F9]/[0.1] text-xs">
                      {filteredBusinesses.map((biz) => {
                        const busy = busyId === `biz-${biz.id}`;
                        const matchedPlan = plans.find((p) => p.id === biz.planTier);
                        const effectivePlanLabel =
                          matchedPlan?.name ??
                          biz.planTier.charAt(0).toUpperCase() + biz.planTier.slice(1);
                        const effectiveLimit =
                          biz.monthlyJobLimit !== undefined
                            ? biz.monthlyJobLimit
                            : matchedPlan?.monthlyJobLimit ?? null;
                        const monthlyUsed = biz.monthlyJobsUsed ?? 0;
                        const usagePct = computeUsagePercent(monthlyUsed, effectiveLimit);
                        const limitStatus = getLimitStatus(monthlyUsed, effectiveLimit);
                        const expired = isSubscriptionExpired(biz.subscriptionExpiresAt);

                        const planBadgeCls =
                          biz.planTier === 'enterprise'
                            ? 'bg-[#9AC44B]/20 text-[#9AC44B] border-[#9AC44B]/45'
                            : biz.planTier === 'pro'
                              ? 'bg-[#5FA1CF]/20 text-[#E5F1F9] border-[#5FA1CF]/45'
                              : biz.planTier === 'starter'
                                ? 'bg-[#5E8647]/25 text-[#E5F1F9] border-[#5E8647]/50'
                                : 'bg-[#E5F1F9]/10 text-[#E5F1F9]/80 border-[#E5F1F9]/20';

                        const limitBadgeCls =
                          limitStatus === 'limit_reached'
                            ? 'bg-rose-500/18 text-rose-200 border-rose-400/40'
                            : limitStatus === 'near_limit'
                              ? 'bg-amber-500/18 text-amber-200 border-amber-400/40'
                              : 'bg-[#9AC44B]/16 text-[#9AC44B] border-[#9AC44B]/35';

                        return (
                          <tr
                            key={biz.id}
                            className="hover:bg-[#193924]/35 transition-colors align-middle"
                          >
                            {/* Shop Name & Owner Email */}
                            <td className="px-4 py-4">
                              <div className="space-y-0.5 min-w-[190px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-display text-sm font-bold text-[#F8FCFF]">
                                    {biz.name}
                                  </span>
                                  {biz.isVerified && (
                                    <BadgeCheck
                                      className="w-3.5 h-3.5 text-[#5FA1CF] shrink-0"
                                      aria-label="Verified shop"
                                    />
                                  )}
                                  {biz.isFeatured && (
                                    <Star
                                      className="w-3.5 h-3.5 text-[#9AC44B] shrink-0"
                                      aria-label="Featured shop"
                                    />
                                  )}
                                </div>
                                <p className="text-[11px] text-[#E5F1F9]/70 truncate max-w-[230px]">
                                  {biz.email || 'No email'}
                                </p>
                                <p className="text-[10px] text-[#E5F1F9]/48">
                                  {biz.city || 'No city'} · {biz.phone || 'No phone'}
                                </p>
                              </div>
                            </td>

                            {/* Active Plan */}
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${planBadgeCls}`}
                              >
                                {effectivePlanLabel}
                              </span>
                            </td>

                            {/* Orders / Jobs This Month */}
                            <td className="px-4 py-4 min-w-[155px]">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                                  <span className="font-semibold text-[#F8FCFF]">
                                    {effectiveLimit === null
                                      ? `${monthlyUsed} / Unlimited`
                                      : `${monthlyUsed} / ${effectiveLimit}`}
                                  </span>
                                  {effectiveLimit !== null && (
                                    <span className="text-[#E5F1F9]/55">{usagePct}%</span>
                                  )}
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[#193924] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      effectiveLimit === null
                                        ? 'bg-[#5FA1CF]/70 w-full'
                                        : limitStatus === 'limit_reached'
                                          ? 'bg-rose-400'
                                          : limitStatus === 'near_limit'
                                            ? 'bg-amber-400'
                                            : 'bg-[#9AC44B]'
                                    }`}
                                    style={
                                      effectiveLimit === null
                                        ? undefined
                                        : { width: `${usagePct}%` }
                                    }
                                  />
                                </div>
                              </div>
                            </td>

                            {/* Total All-Time Jobs */}
                            <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-[#F8FCFF] tabular-nums whitespace-nowrap">
                              {biz.totalJobsAllTime === null || biz.totalJobsAllTime === undefined
                                ? monthlyUsed > 0
                                  ? `${monthlyUsed}+`
                                  : '—'
                                : biz.totalJobsAllTime}
                            </td>

                            {/* Limit Status */}
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wide ${limitBadgeCls}`}
                              >
                                {formatLimitStatusLabel(limitStatus)}
                              </span>
                            </td>

                            {/* Expiry Date */}
                            <td className="px-4 py-4 whitespace-nowrap">
                              {biz.subscriptionExpiresAt ? (
                                <div className="space-y-0.5">
                                  <p
                                    className={`font-mono text-[11px] tabular-nums ${
                                      expired ? 'text-rose-300 font-semibold' : 'text-[#E5F1F9]/85'
                                    }`}
                                  >
                                    {formatShortDate(biz.subscriptionExpiresAt)}
                                  </p>
                                  {expired && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-200 uppercase tracking-wide">
                                      Expired
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#E5F1F9]/45">—</span>
                              )}
                            </td>

                            {/* Account Status */}
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wide ${statusBadgeCls(
                                  biz.accountStatus
                                )}`}
                              >
                                {biz.accountStatus.replace('_', ' ')}
                              </span>
                            </td>

                            {/* Actions: Pause, Activate, Suspend, Reject + optional Edit */}
                            <td className="px-4 py-4">
                              <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[265px]">
                                <button
                                  type="button"
                                  disabled={busy || biz.accountStatus === 'paused'}
                                  onClick={() =>
                                    void handleUpdateBusiness(
                                      biz,
                                      { accountStatus: 'paused' },
                                      'Shop paused'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[11px] font-semibold text-amber-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <PauseCircle className="w-3 h-3" />
                                  Pause
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || biz.accountStatus === 'active'}
                                  onClick={() =>
                                    void handleUpdateBusiness(
                                      biz,
                                      { accountStatus: 'active' },
                                      'Shop activated'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#9AC44B]/18 hover:bg-[#9AC44B]/28 border border-[#9AC44B]/40 text-[11px] font-semibold text-[#9AC44B] disabled:opacity-35 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  Activate
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || biz.accountStatus === 'suspended'}
                                  onClick={() =>
                                    void handleUpdateBusiness(
                                      biz,
                                      { accountStatus: 'suspended' },
                                      'Shop suspended'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-[11px] font-semibold text-rose-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <AlertOctagon className="w-3 h-3" />
                                  Suspend
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || biz.accountStatus === 'rejected'}
                                  onClick={() =>
                                    void handleUpdateBusiness(
                                      biz,
                                      { accountStatus: 'rejected' },
                                      'Shop rejected'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0E2115] hover:bg-rose-500/15 border border-rose-400/30 text-[11px] font-semibold text-rose-200 disabled:opacity-35 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setEditingBiz(biz)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0E2115] hover:bg-[#193924] border border-[#E5F1F9]/[0.18] text-[11px] font-semibold text-[#E5F1F9]/85 cursor-pointer disabled:opacity-40"
                                >
                                  <Pencil className="w-3 h-3 text-[#5FA1CF]" />
                                  Edit
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: PAYMENT APPROVALS */}
        {activeTab === 'payments' && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((statusKey) => (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setPaymentFilter(statusKey)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border capitalize cursor-pointer ${
                    paymentFilter === statusKey
                      ? 'bg-[#5FA1CF]/22 border-[#5FA1CF]/55 text-[#F8FCFF]'
                      : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/70 hover:text-[#F8FCFF]'
                  }`}
                >
                  {statusKey}
                </button>
              ))}
            </div>

            {filteredPayments.length === 0 ? (
              <div className={`${CARD_CLS} p-10 text-center text-sm text-[#E5F1F9]/60`}>
                No payments in this queue.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPayments.map((pay) => {
                  const busy = busyId === `pay-${pay.id}`;
                  return (
                    <div key={pay.id} className={`${CARD_CLS} p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-[#F8FCFF]">
                            {pay.businessName ?? pay.businessId}
                          </span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border uppercase tracking-wide ${paymentStatusCls(
                              pay.status
                            )}`}
                          >
                            {pay.status}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#193924] border border-[#E5F1F9]/[0.12] text-[11px] font-semibold uppercase text-[#E5F1F9]/85">
                            {pay.planId}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#E5F1F9]/75">
                          <span className="font-mono font-semibold text-[#9AC44B] tabular-nums">
                            {formatINR(pay.amountInr)}
                          </span>
                          <span className="font-mono text-[#5FA1CF]">UTR: {pay.utrReference}</span>
                          <span className="inline-flex items-center gap-1 text-[#E5F1F9]/58">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(pay.createdAt)}
                          </span>
                        </div>
                        {pay.paymentNote && (
                          <p className="text-xs text-[#E5F1F9]/68">Note: {pay.paymentNote}</p>
                        )}
                        {pay.adminRemark && (
                          <p className="text-xs text-rose-300">Admin remark: {pay.adminRemark}</p>
                        )}
                        {pay.periodStart && pay.periodEnd && (
                          <p className="text-xs text-[#9AC44B]/85 font-mono">
                            Active period: {formatShortDate(pay.periodStart)} → {formatShortDate(pay.periodEnd)}
                          </p>
                        )}
                      </div>

                      {pay.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApprovePayment(pay)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold shadow-[0_0_20px_rgba(154,196,75,0.28)] cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve (+30 Days)
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRejectModalPayment(pay);
                              setRejectRemark('');
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: PLANS & PRICING */}
        {activeTab === 'plans' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {plans.map((plan) => {
              const draft = planDrafts[plan.id] ?? {
                name: plan.name,
                priceInr: String(plan.priceInr),
                monthlyJobLimit: plan.monthlyJobLimit === null ? '' : String(plan.monthlyJobLimit),
                featuresText: plan.features.join('\n'),
                isActive: plan.isActive,
              };
              const busy = busyId === `plan-${plan.id}`;
              return (
                <div key={plan.id} className={`${CARD_CLS} p-6 space-y-4`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#5FA1CF]">
                        Tier ID: {plan.id}
                      </span>
                      <h3 className="font-display text-lg font-bold text-[#F8FCFF]">{plan.name}</h3>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-[#E5F1F9]/85 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.isActive}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [plan.id]: { ...draft, isActive: e.target.checked },
                          }))
                        }
                        className="accent-[#9AC44B] w-4 h-4"
                      />
                      Active
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#E5F1F9]/80 mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [plan.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#E5F1F9]/80 mb-1">
                        Price (₹ / mo)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={draft.priceInr}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [plan.id]: { ...draft, priceInr: e.target.value },
                          }))
                        }
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#E5F1F9]/80 mb-1">
                        Job Limit (blank = ∞)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Unlimited"
                        value={draft.monthlyJobLimit}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [plan.id]: { ...draft, monthlyJobLimit: e.target.value },
                          }))
                        }
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#E5F1F9]/80 mb-1">
                      Features (one per line)
                    </label>
                    <textarea
                      rows={4}
                      value={draft.featuresText}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [plan.id]: { ...draft, featuresText: e.target.value },
                        }))
                      }
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSavePlan(plan)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {busy ? 'Saving…' : 'Save Plan'}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 4: QR & SUPPORT SETTINGS */}
        {activeTab === 'settings' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={`lg:col-span-7 ${CARD_CLS} p-6 space-y-5`}>
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FCFF]">
                  Manual UPI QR &amp; Platform Contacts
                </h3>
                <p className="text-xs text-[#E5F1F9]/68 mt-1">
                  Updated QR code and contact details immediately reflect on /dashboard/billing and /dashboard/support.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="sa-qr-url" className="block text-xs font-medium text-[#E5F1F9]/85">
                  UPI QR Code Image URL (or upload image)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="sa-qr-url"
                    type="text"
                    value={settingsDraft.paymentQrUrl}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, paymentQrUrl: e.target.value }))
                    }
                    placeholder="https://... or upload PNG/JPG/WebP"
                    className={`${INPUT_CLS} flex-1`}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[#5FA1CF]/45 bg-[#5FA1CF]/15 hover:bg-[#5FA1CF]/25 text-xs font-semibold text-[#E5F1F9] whitespace-nowrap cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[#5FA1CF]" />
                    Upload QR
                  </button>
                  {settingsDraft.paymentQrUrl && (
                    <button
                      type="button"
                      onClick={() => setSettingsDraft((prev) => ({ ...prev, paymentQrUrl: '' }))}
                      aria-label="Clear QR image"
                      className="inline-flex items-center justify-center px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/12 hover:bg-rose-500/22 text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#E5F1F9]/50">
                  Max 500 KB for uploaded image. Leave blank to auto-generate a UPI QR from the UPI ID below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sa-upi-id" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    UPI ID
                  </label>
                  <input
                    id="sa-upi-id"
                    type="text"
                    value={settingsDraft.upiId}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, upiId: e.target.value }))
                    }
                    placeholder="repairproof@upi"
                    className={`${INPUT_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="sa-whatsapp" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Support WhatsApp
                  </label>
                  <input
                    id="sa-whatsapp"
                    type="tel"
                    value={settingsDraft.supportWhatsapp}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, supportWhatsapp: e.target.value }))
                    }
                    placeholder="+91 98765 43210"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="sa-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Support Phone
                  </label>
                  <input
                    id="sa-phone"
                    type="tel"
                    value={settingsDraft.supportPhone}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, supportPhone: e.target.value }))
                    }
                    placeholder="+91 98765 43210"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="sa-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                    Support Email
                  </label>
                  <input
                    id="sa-email"
                    type="email"
                    value={settingsDraft.supportEmail}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, supportEmail: e.target.value }))
                    }
                    placeholder="support@repairproof.in"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sa-instructions" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Payment Instructions
                </label>
                <textarea
                  id="sa-instructions"
                  rows={3}
                  value={settingsDraft.paymentInstructions}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, paymentInstructions: e.target.value }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-[11px] text-[#E5F1F9]/50">
                  {settings?.updatedAt ? `Last updated: ${formatDateTime(settings.updatedAt)}` : ''}
                </span>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-sm font-bold shadow-[0_0_24px_rgba(154,196,75,0.28)] cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingSettings ? 'Saving…' : 'Save Settings'}
                </button>
              </div>
            </div>

            <div className={`lg:col-span-5 ${CARD_CLS} p-6 flex flex-col items-center justify-center text-center space-y-4`}>
              <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-[#5FA1CF]">
                Live QR Preview
              </h4>
              {previewQrUrl && !qrPreviewFailed ? (
                <div className="p-4 rounded-2xl bg-white shadow-lg">
                  <img
                    src={previewQrUrl}
                    alt="UPI Payment QR Preview"
                    className="w-52 h-52 object-contain"
                    onError={() => setQrPreviewFailed(true)}
                  />
                </div>
              ) : qrPreviewFailed ? (
                <div className="w-56 h-56 rounded-2xl border border-amber-400/40 bg-amber-500/10 flex flex-col items-center justify-center gap-2 text-amber-200 p-4">
                  <QrCode className="w-10 h-10 text-amber-300" />
                  <p className="text-xs font-medium">
                    Unable to load this QR image URL. Check that it is publicly accessible, or upload an image file instead.
                  </p>
                </div>
              ) : (
                <div className="w-56 h-56 rounded-2xl border border-dashed border-[#E5F1F9]/25 bg-[#0E2115] flex flex-col items-center justify-center gap-2 text-[#E5F1F9]/55 p-4">
                  <QrCode className="w-10 h-10 text-[#9AC44B]/60" />
                  <p className="text-xs">
                    {settingsDraft.upiId
                      ? 'Billing modal will auto-generate a live UPI QR code from your UPI ID.'
                      : 'Upload a QR image or add a UPI ID to preview.'}
                  </p>
                </div>
              )}
              <p className="text-xs text-[#E5F1F9]/75 font-mono">
                {settingsDraft.upiId || 'No UPI ID set yet'}
              </p>
            </div>
          </section>
        )}

        {/* TAB 5: SUPPORT TICKETS */}
        {activeTab === 'tickets' && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border capitalize cursor-pointer ${
                    ticketFilter === st
                      ? 'bg-[#5FA1CF]/22 border-[#5FA1CF]/55 text-[#F8FCFF]'
                      : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/70 hover:text-[#F8FCFF]'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>

            {filteredTickets.length === 0 ? (
              <div className={`${CARD_CLS} p-10 text-center text-sm text-[#E5F1F9]/60`}>
                No support tickets match this filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTickets.map((tkt) => {
                  const draft = ticketDrafts[tkt.id] ?? {
                    status: tkt.status,
                    adminReply: tkt.adminReply ?? '',
                  };
                  const busy = busyId === `tkt-${tkt.id}`;
                  return (
                    <div key={tkt.id} className={`${CARD_CLS} p-5 space-y-4`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-[#F8FCFF]">
                              {tkt.subject}
                            </h3>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border uppercase tracking-wide ${ticketStatusCls(
                                tkt.status
                              )}`}
                            >
                              {tkt.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-[#E5F1F9]/65">
                            {tkt.businessName ?? tkt.businessId} · {formatDateTime(tkt.createdAt)}
                          </p>
                        </div>
                        <select
                          aria-label="Ticket status"
                          value={draft.status}
                          onChange={(e) =>
                            setTicketDrafts((prev) => ({
                              ...prev,
                              [tkt.id]: {
                                ...draft,
                                status: e.target.value as SupportTicketStatus,
                              },
                            }))
                          }
                          className="px-3 py-1.5 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-xs font-semibold text-[#F8FCFF] focus:border-[#5FA1CF] focus:outline-none"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      </div>

                      <div className="rounded-xl bg-[#07120B]/60 border border-[#E5F1F9]/[0.08] p-3.5 text-sm text-[#E5F1F9]/85 whitespace-pre-wrap">
                        {tkt.message}
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-medium text-[#5FA1CF]">
                          Reply to Shop Owner
                        </label>
                        <textarea
                          rows={2}
                          value={draft.adminReply}
                          onChange={(e) =>
                            setTicketDrafts((prev) => ({
                              ...prev,
                              [tkt.id]: { ...draft, adminReply: e.target.value },
                            }))
                          }
                          placeholder="Write your reply visible inside the shop's /dashboard/support view…"
                          className={INPUT_CLS}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveTicket(tkt)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {busy ? 'Saving…' : 'Save Reply'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Reject Payment Modal */}
      <Modal
        open={Boolean(rejectModalPayment)}
        onClose={() => setRejectModalPayment(null)}
        title="Reject Subscription Payment"
        description={
          rejectModalPayment
            ? `UTR ${rejectModalPayment.utrReference} · ${formatINR(rejectModalPayment.amountInr)}`
            : undefined
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="reject-remark" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Reason / Admin Remark (visible to shop owner)
            </label>
            <textarea
              id="reject-remark"
              rows={3}
              value={rejectRemark}
              onChange={(e) => setRejectRemark(e.target.value)}
              placeholder="e.g., UTR not found in bank statement or amount mismatch."
              className={INPUT_CLS}
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setRejectModalPayment(null)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/80 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmRejectPayment()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              Confirm Reject
            </button>
          </div>
        </div>
      </Modal>
      {/* Optional Edit Business Modal (Plan Override, Expiry Date, Verify, Feature) */}
      <Modal
        open={Boolean(editingBiz)}
        onClose={() => setEditingBiz(null)}
        title={editingBiz ? `Edit ${editingBiz.name}` : 'Edit Shop'}
        description={
          editingBiz
            ? `Manual plan override, expiry date, and directory badges for ${editingBiz.email || editingBiz.city || 'this shop'}.`
            : undefined
        }
      >
        {editingBiz && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-biz-plan"
                className="block text-xs font-medium text-[#E5F1F9]/85"
              >
                Manual Plan Override
              </label>
              <select
                id="edit-biz-plan"
                disabled={busyId === `biz-${editingBiz.id}`}
                value={editingBiz.planTier}
                onChange={(e) =>
                  void handlePlanOverride(editingBiz, e.target.value as PlanId)
                }
                className={INPUT_CLS}
              >
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-biz-expiry"
                className="block text-xs font-medium text-[#E5F1F9]/85"
              >
                Subscription Expiry Date
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="edit-biz-expiry"
                  type="date"
                  value={expiryDrafts[editingBiz.id] ?? ''}
                  onChange={(e) =>
                    setExpiryDrafts((prev) => ({
                      ...prev,
                      [editingBiz.id]: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-mono`}
                />
                <button
                  type="button"
                  disabled={busyId === `biz-${editingBiz.id}`}
                  onClick={() => void handleSaveExpiry(editingBiz)}
                  className="inline-flex h-10 items-center gap-1.5 px-4 rounded-xl bg-[#5FA1CF]/20 hover:bg-[#5FA1CF]/30 border border-[#5FA1CF]/45 text-xs font-semibold text-[#F8FCFF] whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={busyId === `biz-${editingBiz.id}`}
                onClick={() =>
                  void handleUpdateBusiness(
                    editingBiz,
                    { isVerified: !editingBiz.isVerified },
                    editingBiz.isVerified ? 'Verification removed' : 'Shop verified'
                  )
                }
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  editingBiz.isVerified
                    ? 'bg-[#5FA1CF]/20 border-[#5FA1CF]/50 text-[#F8FCFF]'
                    : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/75 hover:border-[#5FA1CF]/45'
                }`}
              >
                <BadgeCheck className="w-4 h-4" />
                {editingBiz.isVerified ? 'Verified' : 'Verify Shop'}
              </button>

              <button
                type="button"
                disabled={busyId === `biz-${editingBiz.id}`}
                onClick={() =>
                  void handleUpdateBusiness(
                    editingBiz,
                    { isFeatured: !editingBiz.isFeatured },
                    editingBiz.isFeatured ? 'Removed from featured' : 'Shop marked featured'
                  )
                }
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  editingBiz.isFeatured
                    ? 'bg-[#9AC44B]/22 border-[#9AC44B]/50 text-[#F8FCFF]'
                    : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/75 hover:border-[#9AC44B]/45'
                }`}
              >
                <Star className="w-4 h-4" />
                {editingBiz.isFeatured ? 'Featured' : 'Mark Featured'}
              </button>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5F1F9]/[0.1]">
              <button
                type="button"
                onClick={() => setEditingBiz(null)}
                className="px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
