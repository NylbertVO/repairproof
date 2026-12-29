import { ArrowLeft, Check, CreditCard, Lock, Plus, ScanBarcode, Sparkles, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AccountStatusBanner } from '../components/billing/AccountStatusBanner';
import { BarcodeScannerModal } from '../components/intake/BarcodeScannerModal';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Modal } from '../components/ui/Modal';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchBusinessSubscriptionInfo } from '../services/phase11Service';
import type { BusinessSubscriptionInfo, RepairJob, RepairPriority } from '../types';
import {
  countJobsInCurrentMonth,
  isJobLimitReached,
  isRestrictedAccountStatus,
} from '../utils/phase11Helpers';

const COMMON_ACCESSORIES = [
  'Charger / Adapter',
  'Original Cable',
  'Protective Case',
  'SIM Tray',
  'S-Pen / Stylus',
  'Laptop Sleeve',
];

interface DevicePreset {
  label: string;
  deviceType: RepairJob['deviceType'];
  brand: string;
  deviceName: string;
  model: string;
}

const DEVICE_PRESETS: DevicePreset[] = [
  { label: 'iPhone', deviceType: 'Smartphone', brand: 'Apple', deviceName: 'iPhone 15 Pro', model: 'A3102' },
  { label: 'Samsung Galaxy', deviceType: 'Smartphone', brand: 'Samsung', deviceName: 'Galaxy S24 Ultra', model: 'SM-S928B' },
  { label: 'OnePlus', deviceType: 'Smartphone', brand: 'OnePlus', deviceName: 'OnePlus 12', model: 'CPH2573' },
  { label: 'Pixel', deviceType: 'Smartphone', brand: 'Google', deviceName: 'Pixel 9 Pro', model: 'GR83Y' },
  { label: 'MacBook', deviceType: 'Laptop', brand: 'Apple', deviceName: 'MacBook Pro 14" M3', model: 'A2918' },
  { label: 'ThinkPad', deviceType: 'Laptop', brand: 'Lenovo', deviceName: 'ThinkPad X1 Carbon Gen 11', model: '21HM' },
  { label: 'Dell XPS', deviceType: 'Laptop', brand: 'Dell', deviceName: 'Dell XPS 15 9530', model: 'XPS 9530' },
  { label: 'HP Spectre', deviceType: 'Laptop', brand: 'HP', deviceName: 'HP Spectre x360 14', model: '14-eu0000' },
  { label: 'ASUS ROG', deviceType: 'Laptop', brand: 'ASUS', deviceName: 'ASUS ROG Zephyrus G14', model: 'GA402XV' },
];

const REPAIR_FAULT_CHIPS = [
  'Logic Board',
  'OLED/LCD Display',
  'Battery',
  'Charging Port',
  'Hinge',
  'Thermals / Fan',
];

export function NewJobPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { customers, technicians, business, jobs, createJob, addCustomer } = useAppState();
  const { activeBusiness } = useAuth();

  const [subInfo, setSubInfo] = useState<BusinessSubscriptionInfo | null>(null);
  const localMonthCount = useMemo(() => countJobsInCurrentMonth(jobs), [jobs]);

  useEffect(() => {
    let active = true;
    fetchBusinessSubscriptionInfo(activeBusiness?.id ?? null, localMonthCount)
      .then((res) => {
        if (active) setSubInfo(res.info);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [activeBusiness?.id, localMonthCount]);

  const limitReached = Boolean(
    subInfo && isJobLimitReached(subInfo.jobsUsedThisMonth, subInfo.monthlyJobLimit)
  );

  const initialCustomerId = searchParams.get('customer') ?? customers[0]?.id ?? '';
  const defaultDueDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [deviceType, setDeviceType] = useState<RepairJob['deviceType']>('Smartphone');
  const [deviceName, setDeviceName] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialOrImei, setSerialOrImei] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [physicalCondition, setPhysicalCondition] = useState('');
  const [accessories, setAccessories] = useState<string[]>([]);
  const [customAccessory, setCustomAccessory] = useState('');
  const [technicianId, setTechnicianId] = useState(technicians[0]?.id ?? '');
  const [priority, setPriority] = useState<RepairPriority>('Normal');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState(defaultDueDate);
  const [error, setError] = useState('');

  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', phone: '', email: '' });
  const [quickCustError, setQuickCustError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanConfirmed, setScanConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  useEffect(() => {
    if (limitReached) {
      setUpgradeModalOpen(true);
    }
  }, [limitReached]);

  const toggleAccessory = (item: string) => {
    setAccessories((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const addCustomAccessory = () => {
    const trimmed = customAccessory.trim();
    if (!trimmed) return;
    if (!accessories.includes(trimmed)) {
      setAccessories((prev) => [...prev, trimmed]);
    }
    setCustomAccessory('');
  };

  const handleQuickCustomer = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickCust.name.trim() || !quickCust.phone.trim()) {
      setQuickCustError('Name and phone are required.');
      return;
    }
    try {
      const created = await addCustomer({
        name: quickCust.name,
        phone: quickCust.phone,
        email: quickCust.email || `${quickCust.phone.replace(/\D/g, '')}@customer.local`,
      });
      setCustomerId(created.id);
      setQuickCust({ name: '', phone: '', email: '' });
      setQuickCustError('');
      setQuickCustOpen(false);
    } catch (err) {
      setQuickCustError(err instanceof Error ? err.message : 'Unable to add customer.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (subInfo && isRestrictedAccountStatus(subInfo.accountStatus)) {
      setError('Your shop account is currently restricted. Please check Billing or Support.');
      return;
    }
    if (limitReached) {
      setError(
        `Monthly job limit reached (${subInfo?.jobsUsedThisMonth ?? 0}/${subInfo?.monthlyJobLimit ?? 0}). Upgrade your plan to log more repair jobs.`
      );
      return;
    }
    if (!customerId) {
      setError('Please select or add a customer.');
      return;
    }
    if (!deviceName.trim() || !brand.trim() || !reportedIssue.trim()) {
      setError('Device name, brand, and reported issue are required.');
      return;
    }
    const numericEstimate = Number.parseFloat(estimatedCost || '0');
    if (Number.isNaN(numericEstimate) || numericEstimate < 0) {
      setError('Estimated cost must be a valid amount in ₹.');
      return;
    }
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const created = await createJob({
        customerId,
        technicianId: technicianId || null,
        deviceType,
        deviceName,
        brand,
        model: model || deviceName,
        serialOrImei: serialOrImei || 'Not provided',
        reportedIssue,
        physicalCondition,
        accessoriesReceived: accessories,
        priority,
        estimatedCost: numericEstimate,
        expectedCompletionDate,
      });
      navigate(`/dashboard/jobs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create repair job.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

  if (subInfo && isRestrictedAccountStatus(subInfo.accountStatus)) {
    return (
      <DashboardLayout>
        <AccountStatusBanner status={subInfo.accountStatus} businessName={business.name} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard/jobs"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/72 hover:text-[#F8FCFF] mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Repair Jobs</span>
            </Link>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Create Repair Job
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              Log device details, physical intake condition, and accessories received.
            </p>
          </div>
        </div>

        {/* Privacy Guard Notice — Explicitly zero PINs/passwords */}
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#5FA1CF]/10 border border-[#5FA1CF]/25 text-xs text-[#E5F1F9]/85">
          <Lock className="w-4 h-4 text-[#9AC44B] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Privacy policy: RepairProof never collects or stores device passwords, screen PINs,
            patterns, or unlock codes. Ask the customer to unlock the device in person during pickup QC if needed.
          </p>
        </div>

        {/* Monthly Job Limit Upgrade Prompt */}
        {limitReached && subInfo && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-400/45 bg-rose-500/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[#F8FCFF]">
                  Limit Reached ({subInfo.jobsUsedThisMonth}/{subInfo.monthlyJobLimit})
                </h3>
                <p className="text-xs text-[#E5F1F9]/80 leading-relaxed">
                  Your <span className="uppercase font-semibold text-rose-200">{subInfo.planTier}</span> plan allows{' '}
                  {subInfo.monthlyJobLimit} repair jobs per month. Upgrade via manual UPI QR payment to unlock higher or unlimited capacity.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/billing"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold shadow-[0_0_24px_rgba(154,196,75,0.3)] whitespace-nowrap shrink-0 transition-all"
            >
              <CreditCard className="w-4 h-4" />
              Upgrade Plan (Pay via UPI QR)
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-sm text-rose-300" role="alert">
              {error}
            </div>
          )}

          {/* Customer Selection */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">1. Customer</h3>
              <button
                type="button"
                onClick={() => setQuickCustOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add New Customer</span>
              </button>
            </div>

            <div>
              <label htmlFor="job-customer" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Select Customer *
              </label>
              <select
                id="job-customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className={inputCls}
              >
                <option value="">Choose a customer...</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} — {customer.phone}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Device Info */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">2. Device Identification</h3>

            <div className="space-y-2">
              <span className="block text-[11px] font-medium uppercase tracking-[0.12em] text-[#E5F1F9]/55">
                Quick-Pick Smartphone &amp; Laptop Presets
              </span>
              <div className="flex flex-wrap gap-2">
                {DEVICE_PRESETS.map((preset) => {
                  const isActive = brand === preset.brand && deviceName === preset.deviceName;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDeviceType(preset.deviceType);
                        setBrand(preset.brand);
                        setDeviceName(preset.deviceName);
                        setModel(preset.model);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#9AC44B]/20 border-[#9AC44B]/55 text-[#F8FCFF]'
                          : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/80 hover:border-[#5FA1CF]/55 hover:text-[#F8FCFF]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="job-device-type" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Device Category
                </label>
                <select
                  id="job-device-type"
                  value={deviceType}
                  onChange={(e) => setDeviceType(e.target.value as RepairJob['deviceType'])}
                  className={inputCls}
                >
                  <option value="Smartphone">Smartphone</option>
                  <option value="Laptop">Laptop</option>
                </select>
              </div>

              <div>
                <label htmlFor="job-brand" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Brand *
                </label>
                <input
                  id="job-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Samsung, Apple, Dell..."
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <label htmlFor="job-device-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Device Name *
                </label>
                <input
                  id="job-device-name"
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="e.g., iPhone 15 Pro"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="job-model" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Model Number
                </label>
                <input
                  id="job-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g., A3102 / SM-S928B"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="job-serial" className="block text-xs font-medium text-[#E5F1F9]/85">
                    Serial Number / IMEI
                  </label>
                  {scanConfirmed && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9AC44B]">
                      <Check className="w-3 h-3" /> Scanned
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="job-serial"
                    type="text"
                    value={serialOrImei}
                    onChange={(e) => {
                      setSerialOrImei(e.target.value);
                      setScanConfirmed(false);
                    }}
                    placeholder="15-digit IMEI or chassis serial"
                    className={`${inputCls} font-mono flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#5FA1CF]/45 bg-[#5FA1CF]/15 hover:bg-[#5FA1CF]/25 text-xs font-semibold text-[#E5F1F9] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <ScanBarcode className="w-4 h-4 text-[#5FA1CF]" />
                    <span>Scan Barcode</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Reported Issue, Physical Condition & Accessories */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              3. Issue &amp; Intake Condition
            </h3>

            <div>
              <label htmlFor="job-issue" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Reported Issue *
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {REPAIR_FAULT_CHIPS.map((fault) => {
                  const included = reportedIssue.toLowerCase().includes(fault.toLowerCase());
                  return (
                    <button
                      key={fault}
                      type="button"
                      onClick={() =>
                        setReportedIssue((prev) => {
                          if (prev.toLowerCase().includes(fault.toLowerCase())) return prev;
                          return prev.trim() ? `${prev.trim()} · ${fault}` : fault;
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        included
                          ? 'bg-[#5FA1CF]/22 border-[#5FA1CF]/55 text-[#F8FCFF]'
                          : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/75 hover:border-[#5FA1CF]/50 hover:text-[#F8FCFF]'
                      }`}
                    >
                      + {fault}
                    </button>
                  );
                })}
              </div>
              <textarea
                id="job-issue"
                rows={3}
                value={reportedIssue}
                onChange={(e) => setReportedIssue(e.target.value)}
                placeholder="Describe symptoms reported by the customer (e.g., cracked OLED display, no power on logic board, loose hinge)..."
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="job-condition" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Physical Condition at Intake
              </label>
              <textarea
                id="job-condition"
                rows={2}
                value={physicalCondition}
                onChange={(e) => setPhysicalCondition(e.target.value)}
                placeholder="Note pre-existing scratches, frame dents, cracked back glass, missing screws..."
                className={inputCls}
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#E5F1F9]/85 mb-2">
                Accessories Received
              </span>
              <div className="flex flex-wrap gap-2">
                {COMMON_ACCESSORIES.map((acc) => {
                  const selected = accessories.includes(acc);
                  return (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => toggleAccessory(acc)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#9AC44B]/20 border-[#9AC44B]/50 text-[#E5F1F9]'
                          : 'bg-[#0E2115] border-[#E5F1F9]/[0.14] text-[#E5F1F9]/85 hover:border-white/25'
                      }`}
                    >
                      {acc}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 mt-3">
                <input
                  type="text"
                  value={customAccessory}
                  onChange={(e) => setCustomAccessory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomAccessory();
                    }
                  }}
                  aria-label="Add custom accessory"
                  placeholder="Add other accessory (e.g., SD card, pouch)"
                  className="flex-1 px-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-xs text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:border-[#5FA1CF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomAccessory}
                  className="inline-flex items-center gap-1 px-3 py-2 bg-[#193924] hover:bg-slate-700 text-xs font-medium text-[#F8FCFF] rounded-xl cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {accessories.length > 0 && (
                <p className="text-xs text-[#E5F1F9]/72 mt-2">
                  Selected: <span className="text-[#E5F1F9]">{accessories.join(' · ')}</span>
                </p>
              )}
            </div>
          </section>

          {/* Assignment & Estimate */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              4. Assignment &amp; Initial Estimate
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="job-tech" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Assign Technician
                </label>
                <select
                  id="job-tech"
                  value={technicianId}
                  onChange={(e) => setTechnicianId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Unassigned</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="job-priority" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Priority
                </label>
                <select
                  id="job-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as RepairPriority)}
                  className={inputCls}
                >
                  <option value="Low">Low</option>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label htmlFor="job-estimate" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Estimated Cost (₹ excl. GST)
                </label>
                <input
                  id="job-estimate"
                  type="number"
                  min="0"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="e.g., 4500"
                  className={`${inputCls} font-mono tabular-nums`}
                />
                <p className="text-[11px] text-[#E5F1F9]/52 mt-1">
                  +{business.defaultGstRate}% GST applied in quote
                </p>
              </div>

              <div>
                <label htmlFor="job-due" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Expected Completion
                </label>
                <input
                  id="job-due"
                  type="date"
                  value={expectedCompletionDate}
                  onChange={(e) => setExpectedCompletionDate(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3 pb-6">
            <Link
              to="/dashboard/jobs"
              className="px-4 py-2.5 text-sm font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={limitReached || submitting}
              className="px-6 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-45 disabled:cursor-not-allowed text-[#0E2115] text-sm font-semibold rounded-xl shadow-[0_0_24px_rgba(154,196,75,0.35)] transition-all cursor-pointer"
            >
              {limitReached
                ? 'Upgrade Plan to Create Job'
                : submitting
                  ? 'Creating…'
                  : 'Create Repair Record'}
            </button>
          </div>
        </form>
      </div>

      {/* Quick Customer Modal */}
      <Modal
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Quick Add Customer"
        description="Creates and selects the customer directly for this job sheet."
      >
        <form onSubmit={handleQuickCustomer} className="space-y-4">
          {quickCustError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {quickCustError}
            </p>
          )}
          <div>
            <label htmlFor="qc-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Full Name *
            </label>
            <input
              id="qc-name"
              type="text"
              value={quickCust.name}
              onChange={(e) => setQuickCust((p) => ({ ...p, name: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="qc-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Phone Number *
            </label>
            <input
              id="qc-phone"
              type="tel"
              value={quickCust.phone}
              onChange={(e) => setQuickCust((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 ..."
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="qc-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Email (optional)
            </label>
            <input
              id="qc-email"
              type="email"
              value={quickCust.email}
              onChange={(e) => setQuickCust((p) => ({ ...p, email: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setQuickCustOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-xs font-semibold rounded-xl cursor-pointer"
            >
              Save &amp; Select
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setSerialOrImei(code);
          setScanConfirmed(true);
        }}
      />

      {/* Automatic Upgrade Required Modal when Monthly Job Limit is Reached */}
      {subInfo && limitReached && (
        <Modal
          open={upgradeModalOpen}
          onClose={() => setUpgradeModalOpen(false)}
          title="Upgrade Required"
          description="Your shop has reached its monthly repair job allowance."
        >
          <div className="space-y-5">
            <div className="rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-rose-200">
                  Current Plan
                </p>
                <p className="font-display text-lg font-bold text-[#F8FCFF] capitalize mt-0.5">
                  {subInfo.planTier}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[11px] uppercase tracking-wider text-rose-200">
                  Monthly Quota
                </p>
                <p className="font-mono text-lg font-bold text-rose-300 mt-0.5 tabular-nums">
                  Limit Reached ({subInfo.jobsUsedThisMonth}/{subInfo.monthlyJobLimit})
                </p>
              </div>
            </div>

            <p className="text-sm text-[#E5F1F9]/80 leading-relaxed">
              Creating new repair jobs is paused until next month or until you upgrade your plan.
              Complete a quick manual UPI QR payment to unlock more jobs immediately after verification.
            </p>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-1">
              <Link
                to="/dashboard"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E5F1F9]/[0.16] px-4 text-xs font-semibold text-[#E5F1F9]/85 hover:bg-[#193924] transition-colors"
              >
                Back to Dashboard
              </Link>
              <Link
                to="/dashboard/billing"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] px-5 text-xs font-bold text-[#0E2115] shadow-[0_0_24px_rgba(154,196,75,0.3)] transition-all"
              >
                <CreditCard className="w-4 h-4" />
                Upgrade Plan (Pay via UPI QR)
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
}
