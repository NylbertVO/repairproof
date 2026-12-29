import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Laptop,
  Phone,
  Shield,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AccountStatusBanner } from '../components/billing/AccountStatusBanner';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchBusinessSubscriptionInfo } from '../services/phase11Service';
import {
  convertBookingToJobRpc,
  listBusinessBookings,
  updateBookingStatus,
} from '../services/phase8Service';
import type { BookingStatus, BusinessSubscriptionInfo, RepairBooking } from '../types';
import { isRestrictedAccountStatus } from '../utils/phase11Helpers';
import { formatBookingReference } from '../utils/phase8Helpers';
import { formatShortDate } from '../utils/repairLogic';

const STATUS_TABS: Array<'All' | BookingStatus> = [
  'All',
  'Pending',
  'Confirmed',
  'Checked In',
  'Cancelled',
];

const STATUS_STYLES: Record<BookingStatus, string> = {
  Pending: 'bg-amber-500/18 text-amber-200 border-amber-400/40',
  Confirmed: 'bg-[#5FA1CF]/18 text-[#E5F1F9] border-[#5FA1CF]/45',
  'Checked In': 'bg-[#9AC44B]/18 text-[#9AC44B] border-[#9AC44B]/45',
  Cancelled: 'bg-rose-500/16 text-rose-200 border-rose-400/35',
};

export function BookingsPage() {
  const { activeBusiness } = useAuth();
  const { currentRole, customers, addCustomer, createJob, refreshData, isLiveDatabase } =
    useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<RepairBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);
  const [tab, setTab] = useState<'All' | BookingStatus>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [subInfo, setSubInfo] = useState<BusinessSubscriptionInfo | null>(null);
  const isRestricted = Boolean(subInfo && isRestrictedAccountStatus(subInfo.accountStatus));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    listBusinessBookings(activeBusiness?.id ?? null)
      .then((res) => {
        if (cancelled) return;
        setBookings(res.bookings);
        setIsFallback(res.isFallback);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load bookings.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    fetchBusinessSubscriptionInfo(activeBusiness?.id ?? null)
      .then((res) => {
        if (!cancelled) setSubInfo(res.info);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, [activeBusiness?.id]);

  const filtered = useMemo(() => {
    if (tab === 'All') return bookings;
    return bookings.filter((b) => b.status === tab);
  }, [bookings, tab]);

  if (currentRole !== 'owner') {
    return (
      <DashboardLayout>
        <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-10 text-center max-w-xl mx-auto mt-8">
          <Shield className="w-8 h-8 text-[#9AC44B] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Owner Access Required</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            Incoming self-service drop-off bookings can only be confirmed or checked in by verified
            workspace owners.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  const handleStatusChange = async (booking: RepairBooking, nextStatus: BookingStatus) => {
    if (isRestricted) return;
    setBusyId(booking.id);
    setErrorMsg('');
    try {
      await updateBookingStatus(booking.id, nextStatus, isFallback);
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: nextStatus } : b))
      );
      showToast({
        variant: nextStatus === 'Cancelled' ? 'warning' : 'success',
        title: `Booking marked ${nextStatus}`,
        description: `${booking.customerName} · ${booking.brandName} ${booking.model}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update booking status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckInAndCreateJob = async (booking: RepairBooking) => {
    if (booking.convertedRepairJobId) {
      navigate(`/dashboard/jobs/${booking.convertedRepairJobId}`);
      return;
    }
    if (isRestricted) return;

    setBusyId(booking.id);
    setErrorMsg('');
    try {
      if (!isFallback && isLiveDatabase) {
        const res = await convertBookingToJobRpc(booking.id);
        await refreshData();
        setBookings((prev) =>
          prev.map((b) =>
            b.id === booking.id
              ? { ...b, status: 'Checked In', convertedRepairJobId: res.repairJobId }
              : b
          )
        );
        showToast({
          variant: 'success',
          title: `Checked in as ${res.repairNumber}`,
          description: 'Redirecting to job detail so you can capture intake photos.',
        });
        navigate(`/dashboard/jobs/${res.repairJobId}`);
        return;
      }

      // Preview fallback: find/create local customer + repair job and redirect directly
      const phoneDigits = booking.customerPhone.replace(/\D/g, '');
      let customer = customers.find(
        (c) => c.phone.replace(/\D/g, '') === phoneDigits && phoneDigits.length > 0
      );
      if (!customer) {
        customer = await addCustomer({
          name: booking.customerName,
          phone: booking.customerPhone,
          email: booking.customerEmail ?? '',
        });
      }

      const job = await createJob({
        customerId: customer.id,
        technicianId: null,
        deviceType: booking.deviceType === 'laptop' ? 'Laptop' : 'Smartphone',
        deviceName: `${booking.brandName} ${booking.model}`.trim(),
        brand: booking.brandName,
        model: booking.model,
        serialOrImei: '',
        reportedIssue: booking.reportedIssue,
        physicalCondition: 'Checked in from online drop-off booking.',
        accessoriesReceived: ['Device Only'],
        priority: 'Normal',
        estimatedCost: 0,
        expectedCompletionDate: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
      });

      await updateBookingStatus(booking.id, 'Checked In', true, job.id);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === booking.id
            ? { ...b, status: 'Checked In', convertedRepairJobId: job.id }
            : b
        )
      );
      navigate(`/dashboard/jobs/${job.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check in booking.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        {subInfo && isRestricted && (
          <AccountStatusBanner
            variant="banner"
            status={subInfo.accountStatus}
            businessName={activeBusiness?.name}
          />
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5FA1CF]">
              Self-Service Intake Queue
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
              Drop-off Bookings
            </h2>
            <p className="text-sm text-[#E5F1F9]/70 mt-1">
              Confirm time slots or convert arriving devices straight into timestamped repair jobs.
            </p>
          </div>
          <Link
            to="/shops"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#5FA1CF]/35 bg-[#5FA1CF]/12 hover:bg-[#5FA1CF]/22 text-xs font-medium text-[#E5F1F9] transition-colors"
          >
            <span>Preview Public Finder</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#5FA1CF]" />
          </Link>
        </div>

        {isFallback && (
          <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
            Preview queue: run migration{' '}
            <span className="font-mono">006_phase8_nearby_shops_brands_bookings.sql</span> in
            Supabase SQL Editor to activate live bookings and atomic check-in RPC conversion.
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

        {/* Filter tabs */}
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => {
            const count =
              t === 'All' ? bookings.length : bookings.filter((b) => b.status === t).length;
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#9AC44B] text-[#0B1B11] border-[#9AC44B] font-semibold'
                    : 'bg-[#0E2115]/75 text-[#E5F1F9]/75 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/45'
                }`}
              >
                <span>{t}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#0B1B11]/75' : 'text-[#E5F1F9]/50'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Queue List */}
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-3 text-sm text-[#E5F1F9]/70">
            <div className="w-8 h-8 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
            <span>Loading bookings…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 p-10 text-center space-y-2">
            <CalendarClock className="w-8 h-8 text-[#5FA1CF] mx-auto" />
            <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
              No {tab === 'All' ? '' : `${tab.toLowerCase()} `}drop-off bookings
            </h3>
            <p className="text-xs text-[#E5F1F9]/65">
              When customers book a drop-off slot from the Nearby Shop Finder, requests appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((booking) => {
              const Icon = booking.deviceType === 'laptop' ? Laptop : Smartphone;
              const isBusy = busyId === booking.id;
              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/82 backdrop-blur-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#5FA1CF]">
                          {formatBookingReference(booking.id)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_STYLES[booking.status]}`}
                        >
                          {booking.status}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#F8FCFF] flex items-center gap-2">
                        <Icon className="w-4 h-4 text-[#9AC44B] shrink-0" />
                        <span>
                          {booking.brandName} {booking.model}
                        </span>
                      </h3>
                      <p className="text-xs text-[#E5F1F9]/78">{booking.reportedIssue}</p>
                    </div>

                    <div className="text-left sm:text-right shrink-0 space-y-0.5">
                      <p className="text-xs font-semibold text-[#F8FCFF]">
                        {formatShortDate(booking.preferredDropoffDate)}
                      </p>
                      <p className="font-mono text-[11px] text-[#9AC44B]">
                        {booking.preferredDropoffSlot}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-[#E5F1F9]/[0.1] text-xs text-[#E5F1F9]/75">
                    <div>
                      <span className="text-[#E5F1F9]/50">Customer: </span>
                      <span className="text-[#F8FCFF] font-medium">{booking.customerName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#5FA1CF] shrink-0" />
                      <span className="font-mono">{booking.customerPhone}</span>
                    </div>
                    <div className="truncate">
                      <span className="text-[#E5F1F9]/50">Email: </span>
                      <span>{booking.customerEmail || 'Not provided'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                    {booking.status === 'Pending' && (
                      <button
                        type="button"
                        disabled={isBusy || isRestricted}
                        onClick={() => void handleStatusChange(booking, 'Confirmed')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5FA1CF]/18 hover:bg-[#5FA1CF]/28 border border-[#5FA1CF]/45 text-xs font-semibold text-[#E5F1F9] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#5FA1CF]" />
                        Confirm Slot
                      </button>
                    )}

                    {(booking.status === 'Pending' || booking.status === 'Confirmed') && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy || isRestricted}
                          onClick={() => void handleStatusChange(booking, 'Cancelled')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || isRestricted}
                          onClick={() => void handleCheckInAndCreateJob(booking)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] shadow-[0_0_20px_rgba(154,196,75,0.28)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          {isBusy ? 'Checking In…' : 'Check In & Create Repair Job'}
                        </button>
                      </>
                    )}

                    {booking.status === 'Checked In' && booking.convertedRepairJobId && (
                      <Link
                        to={`/dashboard/jobs/${booking.convertedRepairJobId}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#193924] hover:bg-[#1F472D] border border-[#9AC44B]/45 text-xs font-semibold text-[#9AC44B] transition-colors"
                      >
                        <span>Open Repair Job</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
