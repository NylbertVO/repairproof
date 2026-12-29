import {
  AlertCircle,
  ArrowRight,
  ClipboardList,
  Clock,
  IndianRupee,
  Plus,
  RefreshCw,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AccountStatusBanner } from '../components/billing/AccountStatusBanner';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Modal } from '../components/ui/Modal';
import { KpiGridSkeleton, TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchBusinessSubscriptionInfo } from '../services/phase11Service';
import type { BusinessSubscriptionInfo } from '../types';
import {
  countJobsInCurrentMonth,
  isRestrictedAccountStatus,
} from '../utils/phase11Helpers';
import {
  computeDashboardKPIs,
  computeTechnicianWorkloads,
  formatDateTime,
  formatINR,
} from '../utils/repairLogic';

export function DashboardPage() {
  const {
    business,
    jobs,
    customers,
    technicians,
    currentRole,
    dataLoading,
    dataError,
    refreshData,
    addCustomer,
    addTechnician,
  } = useAppState();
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

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [techModalOpen, setTechModalOpen] = useState(false);

  const [custForm, setCustForm] = useState({ name: '', phone: '', email: '', address: '' });
  const [custError, setCustError] = useState('');

  const [techForm, setTechForm] = useState({ name: '', phone: '', email: '', specialty: '' });
  const [techError, setTechError] = useState('');

  const kpis = computeDashboardKPIs(jobs);
  const workloads = computeTechnicianWorkloads(technicians, jobs);
  const customerMap = Object.fromEntries(customers.map((c) => [c.id, c]));

  const recentActivity = jobs
    .flatMap((job) =>
      job.updates.map((upd) => ({
        ...upd,
        repairId: job.repairId,
        deviceName: job.deviceName,
      }))
    )
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 7);

  const activeQueue = jobs
    .filter((j) => j.status !== 'Delivered' && j.status !== 'Cancelled')
    .slice(0, 5);

  const handleCreateCustomer = async (e: FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim() || !custForm.phone.trim()) {
      setCustError('Customer name and phone number are required.');
      return;
    }
    try {
      await addCustomer({
        name: custForm.name,
        phone: custForm.phone,
        email: custForm.email || `${custForm.phone.replace(/\D/g, '')}@customer.local`,
        address: custForm.address,
      });
      setCustForm({ name: '', phone: '', email: '', address: '' });
      setCustError('');
      setCustomerModalOpen(false);
    } catch (err) {
      setCustError(err instanceof Error ? err.message : 'Unable to save customer.');
    }
  };

  const handleCreateTechnician = async (e: FormEvent) => {
    e.preventDefault();
    if (!techForm.name.trim() || !techForm.phone.trim()) {
      setTechError('Technician name and phone number are required.');
      return;
    }
    try {
      await addTechnician(techForm);
      setTechForm({ name: '', phone: '', email: '', specialty: '' });
      setTechError('');
      setTechModalOpen(false);
    } catch (err) {
      setTechError(err instanceof Error ? err.message : 'Unable to add technician.');
    }
  };

  const inputCls =
    'w-full px-3.5 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

  if (subInfo && isRestrictedAccountStatus(subInfo.accountStatus)) {
    return (
      <DashboardLayout>
        <AccountStatusBanner status={subInfo.accountStatus} businessName={business.name} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Heading + Role Note */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Control Center
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              {currentRole === 'owner'
                ? 'Live overview across bench queues, customer approvals, and pending ₹ balances.'
                : 'Technician bench view — financial totals and admin settings are restricted to workspace owners.'}
            </p>
          </div>
          <Link
            to="/dashboard/jobs"
            className="text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B] inline-flex items-center gap-1 transition-colors"
          >
            <span>Open Full Job Queue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {dataError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-500/12 border border-rose-400/35 px-4 py-3 text-xs text-rose-200">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {dataError}
            </span>
            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 font-medium cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        {dataLoading ? (
          <div className="space-y-6">
            <KpiGridSkeleton />
            <TableSkeleton rows={5} />
          </div>
        ) : (
        <>
        {/* 5 KPI Cards */}
        <section
          aria-label="Key repair metrics"
          className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4"
        >
          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Total Jobs</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F8FCFF] mt-2 tabular-nums">
              {kpis.totalJobs}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">All logged records</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Active Repairs</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#5FA1CF] mt-2 tabular-nums">
              {kpis.activeRepairs}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">In workshop queue</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Completed</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#9AC44B] mt-2 tabular-nums">
              {kpis.completed}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Ready or delivered</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Pending Approvals</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-amber-400 mt-2 tabular-nums">
              {kpis.pendingApprovals}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Awaiting customer sign-off</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 col-span-2 md:col-span-1">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Pending Payments</p>
            {currentRole === 'owner' ? (
              <>
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F8FCFF] mt-2 tabular-nums">
                  {kpis.pendingPayments}
                </p>
                <p className="font-mono text-xs text-amber-300 mt-1 tabular-nums">
                  {formatINR(kpis.pendingPaymentAmount)} due
                </p>
              </>
            ) : (
              <>
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#E5F1F9]/52 mt-2">
                  —
                </p>
                <p className="text-xs text-[#E5F1F9]/52 mt-1">Owner access only</p>
              </>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <section aria-label="Quick actions" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/dashboard/jobs/new"
            className="flex items-center gap-3 p-4 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] rounded-2xl shadow-[0_0_24px_rgba(154,196,75,0.35)] transition-all"
          >
            <Plus className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">New Repair</p>
              <p className="text-xs text-[#0E2115]/75 truncate">Log device intake</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setCustomerModalOpen(true)}
            className="flex items-center gap-3 p-4 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-left text-[#F8FCFF] rounded-2xl transition-colors cursor-pointer"
          >
            <UserPlus className="w-5 h-5 text-[#9AC44B] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">Add Customer</p>
              <p className="text-xs text-[#E5F1F9]/72 truncate">{customers.length} total saved</p>
            </div>
          </button>

          <Link
            to="/dashboard/jobs"
            className="flex items-center gap-3 p-4 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] rounded-2xl transition-colors"
          >
            <ClipboardList className="w-5 h-5 text-[#9AC44B] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">View All Jobs</p>
              <p className="text-xs text-[#E5F1F9]/72 truncate">Filter &amp; search queue</p>
            </div>
          </Link>

          {currentRole === 'owner' ? (
            <button
              type="button"
              onClick={() => setTechModalOpen(true)}
              className="flex items-center gap-3 p-4 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-left text-[#F8FCFF] rounded-2xl transition-colors cursor-pointer"
            >
              <Wrench className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Add Technician</p>
                <p className="text-xs text-[#E5F1F9]/72 truncate">{technicians.length} team members</p>
              </div>
            </button>
          ) : (
            <Link
              to="/dashboard/customers"
              className="flex items-center gap-3 p-4 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] rounded-2xl transition-colors"
            >
              <Clock className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Customer Lookup</p>
                <p className="text-xs text-[#E5F1F9]/72 truncate">Search by phone</p>
              </div>
            </Link>
          )}
        </section>

        {/* Main 2-Column Workspace Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Active Repairs Snapshot */}
          <div className="xl:col-span-7 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5F1F9]/[0.14] flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Active Repair Queue</h3>
              <Link to="/dashboard/jobs" className="text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B]">
                View all
              </Link>
            </div>
            <div className="divide-y divide-[#E5F1F9]/[0.12]">
              {activeQueue.map((job) => {
                const customer = customerMap[job.customerId];
                return (
                  <Link
                    key={job.id}
                    to={`/dashboard/jobs/${job.id}`}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-6 py-3.5 hover:bg-[#1F472D]/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#5FA1CF] tabular-nums">
                          {job.repairId}
                        </span>
                        <span className="text-sm font-medium text-[#F8FCFF] truncate">
                          {job.deviceName}
                        </span>
                      </div>
                      <p className="text-xs text-[#E5F1F9]/72 mt-0.5 truncate">
                        {customer?.name ?? 'Unknown'} · {job.reportedIssue}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {currentRole === 'owner' && (
                        <span className="hidden sm:inline font-mono text-xs text-[#E5F1F9]/85 tabular-nums">
                          {formatINR(job.estimatedCost)}
                        </span>
                      )}
                      <StatusBadge status={job.status} compact />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Technician Workload */}
          <div className="xl:col-span-5 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5F1F9]/[0.14] flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Technician Workload</h3>
              {currentRole === 'owner' && (
                <Link to="/dashboard/technicians" className="text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B]">
                  Manage team
                </Link>
              )}
            </div>
            <div className="divide-y divide-[#E5F1F9]/[0.12]">
              {workloads.map(({ technician, activeCount, awaitingPartsCount, readyOrDeliveredCount }) => {
                const loadPct = Math.min(100, Math.round((activeCount / 4) * 100));
                return (
                  <div key={technician.id} className="px-6 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F8FCFF] truncate">{technician.name}</p>
                        <p className="text-xs text-[#E5F1F9]/72 truncate">{technician.specialty}</p>
                      </div>
                      <span className="font-mono text-xs text-[#E5F1F9] whitespace-nowrap shrink-0 tabular-nums">
                        {activeCount} active
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#193924] rounded-full mt-2.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          activeCount >= 3 ? 'bg-amber-400' : 'bg-[#9AC44B]'
                        }`}
                        style={{ width: `${Math.max(loadPct, activeCount > 0 ? 18 : 0)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#E5F1F9]/52 mt-1.5 tabular-nums">
                      {awaitingPartsCount} waiting parts · {readyOrDeliveredCount} completed
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5F1F9]/[0.14] flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Recent Activity</h3>
            {currentRole === 'owner' && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#E5F1F9]/85 font-mono tabular-nums">
                <IndianRupee className="w-3.5 h-3.5 text-[#9AC44B]" />
                <span>Collected: {formatINR(kpis.totalRevenue)}</span>
              </span>
            )}
          </div>
          <div className="divide-y divide-[#E5F1F9]/[0.12]">
            {recentActivity.map((item) => (
              <div
                key={item.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1F472D]/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#5FA1CF]">{item.repairId}</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-medium text-[#F8FCFF]">{item.deviceName}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-[#E5F1F9]/85">{item.status}</span>
                  </div>
                  <p className="text-xs text-[#E5F1F9]/72 mt-1">{item.note}</p>
                </div>
                <div className="text-[11px] text-[#E5F1F9]/52 whitespace-nowrap shrink-0 font-mono tabular-nums">
                  {item.updatedBy} · {formatDateTime(item.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </section>
        </>
        )}
      </div>

      {/* Add Customer Modal */}
      <Modal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        title="Add Customer"
        description="Save customer details for faster repair intake and phone lookup."
      >
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          {custError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {custError}
            </p>
          )}
          <div>
            <label htmlFor="dash-cust-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Full Name *
            </label>
            <input
              id="dash-cust-name"
              type="text"
              value={custForm.name}
              onChange={(e) => setCustForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Kavita Rao"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dash-cust-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Phone Number *
              </label>
              <input
                id="dash-cust-phone"
                type="tel"
                value={custForm.phone}
                onChange={(e) => setCustForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+91 98204 00000"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="dash-cust-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Email
              </label>
              <input
                id="dash-cust-email"
                type="email"
                value={custForm.email}
                onChange={(e) => setCustForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="customer@email.com"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="dash-cust-address" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Area / Address
            </label>
            <input
              id="dash-cust-address"
              type="text"
              value={custForm.address}
              onChange={(e) => setCustForm((prev) => ({ ...prev, address: e.target.value }))}
              placeholder="Locality, City"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCustomerModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-xs font-semibold rounded-xl cursor-pointer"
            >
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Technician Modal */}
      <Modal
        open={techModalOpen}
        onClose={() => setTechModalOpen(false)}
        title="Add Technician"
        description="Add a bench technician to assign incoming repair jobs."
      >
        <form onSubmit={handleCreateTechnician} className="space-y-4">
          {techError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {techError}
            </p>
          )}
          <div>
            <label htmlFor="dash-tech-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Technician Name *
            </label>
            <input
              id="dash-tech-name"
              type="text"
              value={techForm.name}
              onChange={(e) => setTechForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Deepak Menon"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dash-tech-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Phone *
              </label>
              <input
                id="dash-tech-phone"
                type="tel"
                value={techForm.phone}
                onChange={(e) => setTechForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+91 98450 00000"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="dash-tech-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Email
              </label>
              <input
                id="dash-tech-email"
                type="email"
                value={techForm.email}
                onChange={(e) => setTechForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="tech@deccanrepairs.in"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="dash-tech-spec" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Specialty
            </label>
            <input
              id="dash-tech-spec"
              type="text"
              value={techForm.specialty}
              onChange={(e) => setTechForm((prev) => ({ ...prev, specialty: e.target.value }))}
              placeholder="e.g., Micro-soldering & Logic Boards"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTechModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-xs font-semibold rounded-xl cursor-pointer"
            >
              Add Technician
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
