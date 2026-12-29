import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Laptop,
  Lock,
  MapPin,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChipAssemblyBackdrop } from '../components/ui/ChipAssemblyBackdrop';
import { AuroraBackdrop } from '../components/ui/MotionPrimitives';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { useAuth } from '../contexts/AuthContext';
import { fetchPublicShopDetail, submitRepairBooking } from '../services/phase8Service';
import type { BookingConfirmation, PublicRepairShop } from '../types';
import { buildDirectionsUrl } from '../utils/phase6Helpers';
import {
  DROPOFF_TIME_SLOTS,
  filterBrandsForDeviceType,
  validateBookingInput,
} from '../utils/phase8Helpers';
import { formatShortDate } from '../utils/repairLogic';

export function BookDropOffPage() {
  const { shopId = '' } = useParams<{ shopId: string }>();
  const { user } = useAuth();

  const [shop, setShop] = useState<PublicRepairShop | null>(null);
  const [isFallbackShop, setIsFallbackShop] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [deviceType, setDeviceType] = useState<'smartphone' | 'laptop'>('smartphone');
  const [brandName, setBrandName] = useState('');
  const [model, setModel] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [preferredDate, setPreferredDate] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  );
  const [preferredSlot, setPreferredSlot] = useState<string>(DROPOFF_TIME_SLOTS[0]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);

  useEffect(() => {
    if (user) {
      if (typeof user.user_metadata?.full_name === 'string' && !customerName) {
        setCustomerName(user.user_metadata.full_name);
      }
      if (user.email && !customerEmail) {
        setCustomerEmail(user.email);
      }
    }
  }, [user, customerName, customerEmail]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetchPublicShopDetail(shopId)
      .then((res) => {
        if (cancelled) return;
        if (!res.shop) {
          setNotFound(true);
        } else {
          setShop(res.shop);
          setIsFallbackShop(res.isFallback);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shopId]);

  const availableBrands = useMemo(() => {
    if (!shop) return [];
    return filterBrandsForDeviceType(shop.supportedBrands, deviceType);
  }, [shop, deviceType]);

  // Reset selected brand when switching device type if incompatible
  useEffect(() => {
    if (availableBrands.length > 0 && !availableBrands.some((b) => b.name === brandName)) {
      setBrandName(availableBrands[0].name);
    } else if (availableBrands.length === 0) {
      setBrandName('');
    }
  }, [availableBrands, brandName]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleNextFromStep1 = () => {
    setErrorMsg('');
    if (!brandName.trim()) {
      setErrorMsg('Please select a supported brand for this device.');
      return;
    }
    if (model.trim().length < 2) {
      setErrorMsg('Please enter your device model (e.g., iPhone 15 or Dell Inspiron 15).');
      return;
    }
    if (reportedIssue.trim().length < 5) {
      setErrorMsg('Please briefly describe the issue.');
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setErrorMsg('');
    if (!preferredDate || preferredDate < todayIso) {
      setErrorMsg('Please pick today or a future date.');
      return;
    }
    if (!preferredSlot) {
      setErrorMsg('Please select a preferred drop-off slot.');
      return;
    }
    setStep(3);
  };

  const handleSubmit = async () => {
    if (!shop) return;
    setErrorMsg('');
    const validationError = validateBookingInput({
      deviceType,
      brandName,
      model,
      reportedIssue,
      preferredDropoffDate: preferredDate,
      preferredDropoffSlot: preferredSlot,
      customerName,
      customerPhone,
      customerEmail,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitRepairBooking({
        shop,
        customerUserId: user?.id ?? null,
        customerName,
        customerPhone,
        customerEmail,
        deviceType,
        brandName,
        model,
        reportedIssue,
        preferredDropoffDate: preferredDate,
        preferredDropoffSlot: preferredSlot,
        isFallbackShop,
      });
      setConfirmation(res.confirmation);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-xl bg-[#0B1B11] border border-[#E5F1F9]/[0.16] text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/44 focus:border-[#5FA1CF] focus:ring-2 focus:ring-[#5FA1CF]/30 focus:outline-none';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0B1B11] to-[#0B1B11] text-[#E5F1F9] overflow-x-clip relative pb-16">
      <ChipAssemblyBackdrop />
      <AuroraBackdrop subtle />

      <header className="sticky top-0 z-40 h-16 border-b border-[#E5F1F9]/[0.14] bg-[#0E2115]/84 backdrop-blur-xl">
        <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <RepairProofLogo size="sm" />
          </Link>
          <Link
            to="/shops"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/75 hover:text-[#F8FCFF] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Shops
          </Link>
        </div>
      </header>

      <main className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-sm text-[#E5F1F9]/70">
            <div className="w-8 h-8 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
            <span>Loading shop booking form…</span>
          </div>
        ) : notFound || !shop ? (
          <div className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/85 p-10 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#F8FCFF]">Shop Not Found</h1>
            <p className="text-sm text-[#E5F1F9]/70">
              This repair shop is unavailable or not currently accepting online drop-off bookings.
            </p>
            <Link
              to="/shops"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] text-[#0B1B11] text-xs font-bold"
            >
              Browse Nearby Shops
            </Link>
          </div>
        ) : confirmation ? (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-[#9AC44B]/45 bg-[#0E2115]/88 backdrop-blur-2xl p-6 sm:p-10 space-y-6 shadow-[0_28px_80px_-28px_rgba(0,0,0,0.8)]"
          >
            <div className="text-center space-y-2.5">
              <div className="w-14 h-14 rounded-2xl bg-[#9AC44B]/18 border border-[#9AC44B]/45 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7 text-[#9AC44B]" />
              </div>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#9AC44B]">
                Drop-off Request Received
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FCFF]">
                You&apos;re booked in!
              </h1>
              <p className="text-sm text-[#E5F1F9]/72">
                Share this reference code when you arrive at the service counter.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5F1F9]/[0.14] bg-[#0B1B11]/85 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[#E5F1F9]/52">Booking Reference</p>
                <p className="font-mono text-lg font-bold text-[#9AC44B] mt-0.5">
                  {confirmation.referenceCode}
                </p>
              </div>
              <div>
                <p className="text-[#E5F1F9]/52">Preferred Slot</p>
                <p className="font-medium text-[#F8FCFF] mt-0.5">
                  {formatShortDate(confirmation.preferredDropoffDate)}
                </p>
                <p className="font-mono text-[#5FA1CF]">{confirmation.preferredDropoffSlot}</p>
              </div>
              <div>
                <p className="text-[#E5F1F9]/52">Device</p>
                <p className="text-[#F8FCFF] font-medium mt-0.5">
                  {brandName} {model} ({deviceType === 'laptop' ? 'Laptop' : 'Smartphone'})
                </p>
              </div>
              <div>
                <p className="text-[#E5F1F9]/52">Shop Address</p>
                <p className="text-[#F8FCFF] mt-0.5">
                  {confirmation.shop.name} ·{' '}
                  {[
                    confirmation.shop.addressLine,
                    confirmation.shop.city,
                    confirmation.shop.pincode,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(() => {
                const mapsUrl = buildDirectionsUrl({
                  googleMapsUrl: confirmation.shop.googleMapsUrl,
                  latitude: confirmation.shop.latitude,
                  longitude: confirmation.shop.longitude,
                  address: confirmation.shop.addressLine,
                  city: confirmation.shop.city,
                  pincode: confirmation.shop.pincode,
                });
                return mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#193924] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.18] text-xs font-semibold text-[#F8FCFF] transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-[#5FA1CF]" />
                    Get Directions
                    <ExternalLink className="w-3.5 h-3.5 text-[#5FA1CF]" />
                  </a>
                ) : null;
              })()}
              <Link
                to={user ? '/customer/dashboard' : '/customer/login'}
                className="inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] shadow-[0_0_22px_rgba(154,196,75,0.3)] transition-all"
              >
                <UserCheck className="w-4 h-4" />
                Track in Customer Portal
              </Link>
            </div>
          </motion.section>
        ) : (
          <div className="space-y-6">
            {/* Shop Banner */}
            <div className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/82 backdrop-blur-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5FA1CF]">
                  Drop-off Booking
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FCFF] leading-snug">
                  {shop.name}
                </h1>
                <p className="text-xs text-[#E5F1F9]/68 mt-0.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#9AC44B] shrink-0" />
                  <span>
                    {[shop.addressLine, shop.city, shop.pincode].filter(Boolean).join(', ')}
                  </span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#193924] border border-[#9AC44B]/35 text-[11px] font-mono text-[#9AC44B] shrink-0">
                <Lock className="w-3 h-3" />
                Zero PIN Required
              </span>
            </div>

            {/* 3-Step Indicator */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { n: 1 as const, label: 'Device Details' },
                { n: 2 as const, label: 'Drop-off Slot' },
                { n: 3 as const, label: 'Contact Info' },
              ].map((s) => (
                <div
                  key={s.n}
                  className={`rounded-xl px-3 py-2.5 border text-center font-medium transition-colors ${
                    step === s.n
                      ? 'bg-[#9AC44B]/18 border-[#9AC44B]/55 text-[#F8FCFF]'
                      : step > s.n
                        ? 'bg-[#5FA1CF]/15 border-[#5FA1CF]/40 text-[#5FA1CF]'
                        : 'bg-[#0E2115]/60 border-[#E5F1F9]/[0.1] text-[#E5F1F9]/48'
                  }`}
                >
                  <span className="font-mono mr-1">{s.n}.</span>
                  {s.label}
                </div>
              ))}
            </div>

            {/* Wizard Card */}
            <div className="rounded-2xl border border-[#E5F1F9]/[0.16] bg-[#0E2115]/86 backdrop-blur-2xl p-6 space-y-5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)]">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/35 text-xs text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#E5F1F9]/85 mb-2">Device Type</p>
                      <div className="grid grid-cols-2 gap-3">
                        {(
                          [
                            { id: 'smartphone', label: 'Smartphone', icon: Smartphone },
                            { id: 'laptop', label: 'Laptop', icon: Laptop },
                          ] as const
                        ).map(({ id, label, icon: Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setDeviceType(id)}
                            className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-semibold cursor-pointer transition-all ${
                              deviceType === id
                                ? 'bg-[#9AC44B] text-[#0B1B11] border-[#9AC44B]'
                                : 'bg-[#0B1B11] text-[#E5F1F9]/80 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/50'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="bk-brand"
                        className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                      >
                        Brand (serviced by {shop.name})
                      </label>
                      {availableBrands.length > 0 ? (
                        <select
                          id="bk-brand"
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          className={inputCls}
                        >
                          {availableBrands.map((b) => (
                            <option key={b.id} value={b.name}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="bk-brand"
                          type="text"
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          placeholder={
                            deviceType === 'laptop' ? 'e.g. Dell, HP, Lenovo' : 'e.g. Apple, Samsung'
                          }
                          className={inputCls}
                        />
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="bk-model"
                        className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                      >
                        Model Name
                      </label>
                      <input
                        id="bk-model"
                        type="text"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        placeholder={
                          deviceType === 'laptop'
                            ? 'e.g. Dell Inspiron 15 5530 or MacBook Air M2'
                            : 'e.g. iPhone 15 Pro or OnePlus 12R'
                        }
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="bk-issue"
                        className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                      >
                        Reported Issue
                      </label>
                      <textarea
                        id="bk-issue"
                        rows={3}
                        value={reportedIssue}
                        onChange={(e) => setReportedIssue(e.target.value)}
                        placeholder="Describe screen damage, battery drain, charging port fault, overheating, hinge crack…"
                        className={inputCls}
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={handleNextFromStep1}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] cursor-pointer transition-all"
                      >
                        Choose Drop-off Slot
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div>
                      <label
                        htmlFor="bk-date"
                        className="flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                      >
                        <CalendarDays className="w-3.5 h-3.5 text-[#5FA1CF]" />
                        Preferred Drop-off Date
                      </label>
                      <input
                        id="bk-date"
                        type="date"
                        min={todayIso}
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className={`${inputCls} font-mono`}
                      />
                    </div>

                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/85 mb-2">
                        <Clock className="w-3.5 h-3.5 text-[#9AC44B]" />
                        Preferred Time Slot
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {DROPOFF_TIME_SLOTS.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setPreferredSlot(slot)}
                            className={`px-4 py-3 rounded-xl border text-xs font-mono font-semibold cursor-pointer transition-all ${
                              preferredSlot === slot
                                ? 'bg-[#9AC44B] text-[#0B1B11] border-[#9AC44B]'
                                : 'bg-[#0B1B11] text-[#E5F1F9]/80 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/55'
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#193924] text-xs font-medium text-[#E5F1F9] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleNextFromStep2}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] cursor-pointer"
                      >
                        Enter Contact Info
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="bk-name"
                        className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                      >
                        Your Full Name
                      </label>
                      <input
                        id="bk-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Kavya Rao"
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="bk-phone"
                          className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                        >
                          Mobile Number
                        </label>
                        <input
                          id="bk-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+91 98450 00000"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="bk-email"
                          className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                        >
                          Email (for Customer Portal tracking)
                        </label>
                        <input
                          id="bk-email"
                          type="email"
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <p className="flex items-center gap-2 text-xs text-[#E5F1F9]/62 bg-[#193924]/45 border border-[#E5F1F9]/[0.1] rounded-xl px-3.5 py-2.5">
                      <Lock className="w-3.5 h-3.5 text-[#9AC44B] shrink-0" />
                      <span>
                        We never collect device passwords, screen PINs, or unlock patterns online or
                        at the counter.
                      </span>
                    </p>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#193924] text-xs font-medium text-[#E5F1F9] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmit()}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-xs font-bold text-[#0B1B11] shadow-[0_0_24px_rgba(154,196,75,0.32)] cursor-pointer transition-all"
                      >
                        {submitting ? 'Booking Slot…' : 'Confirm Drop-off Booking'}
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
