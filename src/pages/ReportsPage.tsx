import { Calendar, Laptop, Shield, Smartphone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchSqlBusinessReports } from '../services/phase6Service';
import { ALL_REPAIR_STATUSES, type BusinessReportPayload, type PaymentMethod } from '../types';
import {
  computeAverageTurnaroundHours,
  computeDeviceCategoryBreakdown,
  filterJobsByDateRange,
  formatTurnaroundDisplay,
  type ReportDateRange,
} from '../utils/phase6Helpers';
import {
  computeDashboardKPIs,
  computeTechnicianWorkloads,
  formatINR,
} from '../utils/repairLogic';

const RANGE_OPTIONS: Array<{ value: ReportDateRange; label: string }> = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All Time' },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#0E2115',
  border: '1px solid rgba(229, 241, 249, 0.16)',
  borderRadius: '12px',
  color: '#E5F1F9',
  fontSize: '12px',
};

export function ReportsPage() {
  const { jobs, technicians, currentRole } = useAppState();
  const { activeBusiness } = useAuth();
  const [range, setRange] = useState<ReportDateRange>('30d');
  const [sqlReport, setSqlReport] = useState<BusinessReportPayload | null>(null);
  const [loadingSql, setLoadingSql] = useState(false);

  useEffect(() => {
    if (currentRole !== 'owner' || !activeBusiness?.id) {
      setSqlReport(null);
      return;
    }
    let cancelled = false;
    setLoadingSql(true);
    fetchSqlBusinessReports(activeBusiness.id, range)
      .then((res) => {
        if (cancelled) return;
        if (res.status === 'ok' && res.data) {
          setSqlReport(res.data);
        } else {
          setSqlReport(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSql(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBusiness?.id, currentRole, range]);

  const filteredJobs = useMemo(() => filterJobsByDateRange(jobs, range), [jobs, range]);

  const report = useMemo<BusinessReportPayload>(() => {
    if (sqlReport) return sqlReport;

    const kpis = computeDashboardKPIs(filteredJobs);
    const cancelledJobs = filteredJobs.filter((j) => j.status === 'Cancelled').length;
    const avgTurnaroundHours = computeAverageTurnaroundHours(filteredJobs);
    const workloads = computeTechnicianWorkloads(technicians, filteredJobs);
    const categories = computeDeviceCategoryBreakdown(filteredJobs);

    const statusCounts = ALL_REPAIR_STATUSES.map((status) => ({
      status,
      count: filteredJobs.filter((j) => j.status === status).length,
    })).filter((row) => row.count > 0);

    const methodMap: Record<PaymentMethod, { amount: number; count: number }> = {
      UPI: { amount: 0, count: 0 },
      Cash: { amount: 0, count: 0 },
      Card: { amount: 0, count: 0 },
      'Bank Transfer': { amount: 0, count: 0 },
    };
    for (const job of filteredJobs) {
      for (const pm of job.payments) {
        methodMap[pm.method].amount += pm.amount;
        methodMap[pm.method].count += 1;
      }
    }

    return {
      totalJobs: kpis.totalJobs,
      completedJobs: kpis.completed,
      pendingJobs: kpis.activeRepairs,
      cancelledJobs,
      totalRevenue: kpis.totalRevenue,
      pendingPayments: kpis.pendingPaymentAmount,
      avgTurnaroundHours,
      statusCounts,
      paymentMethods: (Object.entries(methodMap) as [PaymentMethod, { amount: number; count: number }][]).map(
        ([method, stats]) => ({ method, amount: stats.amount, count: stats.count })
      ),
      categories,
      technicianWorkload: workloads.map((w) => ({
        technicianId: w.technician.id,
        name: w.technician.name,
        specialization: w.technician.specialty,
        assigned: w.totalAssigned,
        active: w.activeCount,
        waitingParts: w.awaitingPartsCount,
        completed: w.readyOrDeliveredCount,
        collected: w.revenueHandled,
      })),
    };
  }, [sqlReport, filteredJobs, technicians]);

  if (currentRole !== 'owner') {
    return (
      <DashboardLayout>
        <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-10 text-center max-w-xl mx-auto mt-8">
          <Shield className="w-8 h-8 text-[#9AC44B] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Owner Access Required</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            Revenue reports and pending payment analytics are restricted to verified workspace
            owners.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  const categoryColors = ['#9AC44B', '#5FA1CF'];
  const statusBarData = report.statusCounts.map((s) => ({
    name: s.status.replace('Waiting for Parts', 'Wait Parts').replace('Ready for Pickup', 'Ready').replace('Awaiting Approval', 'Approval'),
    fullStatus: s.status,
    count: s.count,
  }));

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Reports &amp; Analytics
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              Operational throughput, collected revenue, pending balances, and bench turnaround.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 rounded-xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/85 p-1"
            role="group"
            aria-label="Date range filter"
          >
            <Calendar className="w-3.5 h-3.5 text-[#5FA1CF] ml-2 mr-1 hidden sm:block" />
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                  range === opt.value
                    ? 'bg-[#9AC44B] text-[#0B1B11] font-semibold shadow-[0_0_16px_rgba(154,196,75,0.28)]'
                    : 'text-[#E5F1F9]/72 hover:text-[#F8FCFF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <section className={`grid grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity ${loadingSql ? 'opacity-70' : ''}`}>
          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Collected Revenue</p>
            <p className="font-mono text-2xl font-semibold text-[#9AC44B] mt-2 tabular-nums">
              {formatINR(report.totalRevenue)}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Verified payments received</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Pending Payments</p>
            <p className="font-mono text-2xl font-semibold text-amber-300 mt-2 tabular-nums">
              {formatINR(report.pendingPayments)}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1 tabular-nums">
              {report.pendingJobs} active jobs in pipeline
            </p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Avg. Turnaround</p>
            <p className="font-mono text-2xl font-semibold text-[#F8FCFF] mt-2 tabular-nums">
              {formatTurnaroundDisplay(report.avgTurnaroundHours)}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1">Intake to ready/delivered</p>
          </div>

          <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5">
            <p className="text-xs font-medium text-[#E5F1F9]/72">Total Jobs</p>
            <p className="font-mono text-2xl font-semibold text-[#5FA1CF] mt-2 tabular-nums">
              {report.totalJobs}
            </p>
            <p className="text-xs text-[#E5F1F9]/52 mt-1 tabular-nums">
              {report.completedJobs} completed · {report.cancelledJobs} cancelled
            </p>
          </div>
        </section>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Job Status Distribution Bar Chart */}
          <section className="lg:col-span-7 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-4">
              Job Distribution by Status
            </h3>
            {statusBarData.length > 0 ? (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusBarData} margin={{ top: 8, right: 8, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(229,241,249,0.08)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'rgba(229,241,249,0.72)', fontSize: 11 }}
                      axisLine={{ stroke: 'rgba(229,241,249,0.14)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'rgba(229,241,249,0.6)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{ fill: 'rgba(95,161,207,0.10)' }}
                      formatter={(value) => [value, 'Jobs']}
                    />
                    <Bar dataKey="count" fill="#9AC44B" radius={[8, 8, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[260px] flex items-center justify-center text-sm text-[#E5F1F9]/55">
                No jobs recorded in this date range.
              </div>
            )}
          </section>

          {/* Smartphone vs Laptop Category Donut */}
          <section className="lg:col-span-5 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 flex flex-col">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-4">
              Smartphone vs Laptop Breakdown
            </h3>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={report.categories}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={4}
                    stroke="rgba(11,27,17,0.9)"
                    strokeWidth={2}
                  >
                    {report.categories.map((entry, idx) => (
                      <Cell key={entry.category} fill={categoryColors[idx % categoryColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val, name) => [`${val} jobs`, String(name)]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-auto pt-2">
              {report.categories.map((cat, idx) => {
                const isPhone = cat.category === 'Smartphone';
                return (
                  <div
                    key={cat.category}
                    className="rounded-xl border border-[#E5F1F9]/[0.12] bg-[#0B1B11]/65 p-3"
                  >
                    <div className="flex items-center gap-1.5 text-xs text-[#E5F1F9]/75">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: categoryColors[idx % categoryColors.length] }}
                      />
                      {isPhone ? (
                        <Smartphone className="w-3.5 h-3.5 text-[#9AC44B]" />
                      ) : (
                        <Laptop className="w-3.5 h-3.5 text-[#5FA1CF]" />
                      )}
                      <span className="font-medium truncate">{cat.category}</span>
                    </div>
                    <p className="mt-1.5 font-mono text-base font-semibold text-[#F8FCFF] tabular-nums">
                      {cat.count} jobs
                    </p>
                    <p className="text-[11px] font-mono text-[#E5F1F9]/55 tabular-nums">
                      {formatINR(cat.value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Collections by Payment Mode */}
        <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-4">
            Collections by Payment Mode (₹)
          </h3>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.paymentMethods} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(229,241,249,0.08)" vertical={false} />
                <XAxis
                  dataKey="method"
                  tick={{ fill: 'rgba(229,241,249,0.78)', fontSize: 12 }}
                  axisLine={{ stroke: 'rgba(229,241,249,0.14)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgba(229,241,249,0.62)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(154,196,75,0.08)' }}
                  formatter={(value) => [formatINR(Number(value) || 0), 'Collected']}
                />
                <Bar dataKey="amount" fill="#5FA1CF" radius={[8, 8, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Technician Workload Table */}
        <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5F1F9]/[0.14]">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              Technician Workload &amp; Revenue Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5F1F9]/[0.14] bg-[#0E2115] text-xs font-medium text-[#E5F1F9]/72">
                  <th className="py-3 px-6">Technician</th>
                  <th className="py-3 px-4 text-right">Assigned</th>
                  <th className="py-3 px-4 text-right">Active</th>
                  <th className="py-3 px-4 text-right">Waiting Parts</th>
                  <th className="py-3 px-4 text-right">Completed</th>
                  <th className="py-3 px-6 text-right">Collected (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5F1F9]/[0.12] text-sm">
                {report.technicianWorkload.map((row) => (
                  <tr key={row.technicianId} className="hover:bg-[#1F472D]/50">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-[#F8FCFF]">{row.name}</p>
                      <p className="text-xs text-[#E5F1F9]/72">{row.specialization}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#E5F1F9] tabular-nums">
                      {row.assigned}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#5FA1CF] tabular-nums">
                      {row.active}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-amber-300 tabular-nums">
                      {row.waitingParts}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#9AC44B] tabular-nums">
                      {row.completed}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#F8FCFF] tabular-nums">
                      {formatINR(row.collected)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
