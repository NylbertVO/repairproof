import { ClipboardList, Plus, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { PriorityLabel } from '../components/ui/PriorityLabel';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import {
  ALL_REPAIR_STATUSES,
  type RepairPriority,
  type RepairStatus,
} from '../types';
import {
  filterJobs,
  formatINR,
  formatShortDate,
  getPaymentBalance,
} from '../utils/repairLogic';

export function JobsListPage() {
  const { jobs, customers, technicians, currentRole, dataLoading } = useAppState();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<RepairPriority | 'All'>('All');
  const [techFilter, setTechFilter] = useState<string>('All');

  const customerMap = useMemo(
    () => Object.fromEntries(customers.map((c) => [c.id, { name: c.name, phone: c.phone }])),
    [customers]
  );

  const techMap = useMemo(
    () => Object.fromEntries(technicians.map((t) => [t.id, t.name])),
    [technicians]
  );

  const filtered = useMemo(
    () =>
      filterJobs(
        jobs,
        {
          query,
          status: statusFilter,
          priority: priorityFilter,
          technicianId: techFilter,
        },
        customerMap
      ),
    [jobs, query, statusFilter, priorityFilter, techFilter, customerMap]
  );

  const hasFilters =
    query.trim().length > 0 ||
    statusFilter !== 'All' ||
    priorityFilter !== 'All' ||
    techFilter !== 'All';

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setPriorityFilter('All');
    setTechFilter('All');
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Repair Jobs
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1 tabular-nums">
              Showing {filtered.length} of {jobs.length} records
            </p>
          </div>
          <Link
            to="/dashboard/jobs/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold text-sm font-semibold rounded-xl shadow-[0_0_20px_rgba(154,196,75,0.35)] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Repair Job</span>
          </Link>
        </div>

        {/* Search & Filters Bar */}
        <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-[#E5F1F9]/52 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search repair jobs"
                placeholder="Search Repair ID, phone, customer, model, IMEI..."
                className="w-full pl-10 pr-3.5 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as RepairStatus | 'All')}
                aria-label="Filter by status"
                className="w-full px-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#E5F1F9] focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
              >
                <option value="All">All Statuses</option>
                {ALL_REPAIR_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as RepairPriority | 'All')}
                aria-label="Filter by priority"
                className="w-full px-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#E5F1F9] focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
              >
                <option value="All">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Normal">Normal</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={techFilter}
                onChange={(e) => setTechFilter(e.target.value)}
                aria-label="Filter by technician"
                className="w-full px-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#E5F1F9] focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
              >
                <option value="All">All Technicians</option>
                <option value="unassigned">Unassigned</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex items-center justify-end">
              <button
                type="button"
                onClick={resetFilters}
                disabled={!hasFilters}
                aria-label="Reset filters"
                className="w-full md:w-auto px-3 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#E5F1F9]/85 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl hover:text-[#F8FCFF] hover:border-white/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="md:hidden">Reset</span>
              </button>
            </div>
          </div>
        </section>

        {dataLoading ? (
          <TableSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            Icon={ClipboardList}
            title={jobs.length === 0 ? 'No repair jobs logged yet' : 'No repair jobs match your filters'}
            description={
              jobs.length === 0
                ? 'Log your first device intake to generate a collision-free RP-2026-0001 record.'
                : 'Try clearing your search term or switching the status, priority, or technician filter.'
            }
            action={
              jobs.length === 0 ? (
                <Link
                  to="/dashboard/jobs/new"
                  className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-xs font-semibold rounded-xl"
                >
                  New Repair Job
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Reset Filters
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5F1F9]/[0.14] bg-[#0E2115] text-xs font-medium text-[#E5F1F9]/72">
                      <th className="py-3 px-4">Repair ID</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Device</th>
                      <th className="py-3 px-4">Technician</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Due Date</th>
                      {currentRole === 'owner' && (
                        <th className="py-3 px-4 text-right">Amount</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5F1F9]/[0.12] text-sm">
                    {filtered.map((job) => {
                      const customer = customerMap[job.customerId];
                      const { billable, status: paymentStatus } = getPaymentBalance(job);
                      return (
                        <tr
                          key={job.id}
                          className="hover:bg-[#1F472D]/60 transition-colors"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <Link
                              to={`/dashboard/jobs/${job.id}`}
                              className="font-mono text-xs font-semibold text-[#5FA1CF] hover:text-[#9AC44B] tabular-nums"
                            >
                              {job.repairId}
                            </Link>
                          </td>
                          <td className="py-3 px-4">
                            <Link
                              to={`/dashboard/customers/${job.customerId}`}
                              className="font-medium text-[#F8FCFF] hover:text-[#9AC44B] block"
                            >
                              {customer?.name ?? 'Unknown'}
                            </Link>
                            <span className="font-mono text-[11px] text-[#E5F1F9]/72">
                              {customer?.phone ?? ''}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <Link
                              to={`/dashboard/jobs/${job.id}`}
                              className="text-[#F8FCFF] hover:text-[#F8FCFF] block font-medium"
                            >
                              {job.deviceName}
                            </Link>
                            <span className="text-xs text-[#E5F1F9]/72">
                              {job.brand} · {job.model}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#E5F1F9]/85 whitespace-nowrap">
                            {job.technicianId ? techMap[job.technicianId] ?? 'Unknown' : 'Unassigned'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <PriorityLabel priority={job.priority} />
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <StatusBadge status={job.status} compact />
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#E5F1F9]/85 whitespace-nowrap tabular-nums">
                            {formatShortDate(job.expectedCompletionDate)}
                          </td>
                          {currentRole === 'owner' && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span className="font-mono text-xs font-semibold text-[#F8FCFF] tabular-nums block">
                                {formatINR(billable)}
                              </span>
                              <span
                                className={`text-[11px] ${
                                  paymentStatus === 'Paid'
                                    ? 'text-[#9AC44B]'
                                    : paymentStatus === 'Partial'
                                      ? 'text-amber-400'
                                      : 'text-[#E5F1F9]/72'
                                }`}
                              >
                                {paymentStatus}
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Card List */}
            <div className="lg:hidden space-y-3">
              {filtered.map((job) => {
                const customer = customerMap[job.customerId];
                const { billable } = getPaymentBalance(job);
                return (
                  <Link
                    key={job.id}
                    to={`/dashboard/jobs/${job.id}`}
                    className="block bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] hover:border-white/20 rounded-2xl p-4 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-[#5FA1CF] tabular-nums">
                          {job.repairId}
                        </p>
                        <p className="text-sm font-semibold text-[#F8FCFF] mt-0.5 truncate">
                          {job.deviceName}
                        </p>
                      </div>
                      <StatusBadge status={job.status} compact />
                    </div>
                    <p className="text-xs text-[#E5F1F9]/72 mt-2">
                      {customer?.name ?? 'Unknown'} · {customer?.phone ?? ''}
                    </p>
                    <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-[#E5F1F9]/[0.14] text-xs">
                      <span className="text-[#E5F1F9]/72">
                        Due <span className="font-mono text-[#E5F1F9]">{formatShortDate(job.expectedCompletionDate)}</span>
                      </span>
                      <div className="flex items-center gap-3">
                        <PriorityLabel priority={job.priority} />
                        {currentRole === 'owner' && (
                          <span className="font-mono font-semibold text-[#F8FCFF] tabular-nums">
                            {formatINR(billable)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
