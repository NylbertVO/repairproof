import { ArrowLeft, Mail, MapPin, Pencil, Phone, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Modal } from '../components/ui/Modal';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAppState } from '../context/AppContext';
import {
  formatINR,
  formatShortDate,
  getPaidAmount,
  getPaymentBalance,
} from '../utils/repairLogic';

export function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { customers, jobs, currentRole, dataLoading, updateCustomer } = useAppState();
  const customer = customers.find((c) => c.id === id);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (dataLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <TableSkeleton rows={4} />
        </div>
      </DashboardLayout>
    );
  }

  if (!customer) {
    return (
      <DashboardLayout>
        <div className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl p-10 text-center">
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Customer not found</h2>
          <Link
            to="/dashboard/customers"
            className="inline-flex mt-5 px-4 py-2 bg-[#9AC44B] text-[#0B1B11] text-sm font-semibold rounded-xl"
          >
            Back to Customers
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const openEdit = () => {
    setForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address ?? '',
      notes: customer.notes ?? '',
    });
    setError('');
    setEditOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Name and phone number are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateCustomer(customer.id, form);
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update customer.');
    } finally {
      setSaving(false);
    }
  };

  const history = jobs.filter((job) => job.customerId === customer.id);
  const totalPaid = history.reduce((sum, job) => sum + getPaidAmount(job.payments), 0);
  const totalDue = history.reduce((sum, job) => sum + getPaymentBalance(job).balance, 0);

  const inputCls =
    'w-full px-3.5 py-2 bg-[#0B1B11] border border-white/15 rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/dashboard/customers"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/72 hover:text-[#F8FCFF] mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Customers</span>
            </Link>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">{customer.name}</h2>
            <p className="text-xs text-[#E5F1F9]/72 mt-1">
              Customer since {formatShortDate(customer.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-white/15 bg-[#0B1B11]/70 hover:bg-[#193924]/70 text-sm font-medium text-[#E5F1F9] rounded-xl cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>
            <Link
              to={`/dashboard/jobs/new?customer=${customer.id}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-sm font-semibold rounded-xl shadow-[0_0_20px_rgba(154,196,75,0.35)]"
            >
              <Plus className="w-4 h-4" />
              <span>New Repair for Customer</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl p-6 space-y-3 text-sm">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF] mb-2">
                Contact Information
              </h3>
              <div className="flex items-center gap-2.5 text-[#E5F1F9]/85">
                <Phone className="w-4 h-4 text-[#E5F1F9]/52 shrink-0" />
                <span className="font-mono text-xs">{customer.phone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-[#E5F1F9]/85">
                <Mail className="w-4 h-4 text-[#E5F1F9]/52 shrink-0" />
                <span className="text-xs">{customer.email}</span>
              </div>
              {customer.address && (
                <div className="flex items-start gap-2.5 text-[#E5F1F9]/85">
                  <MapPin className="w-4 h-4 text-[#E5F1F9]/52 shrink-0 mt-0.5" />
                  <span className="text-xs">{customer.address}</span>
                </div>
              )}
              {customer.notes && (
                <p className="text-xs text-[#E5F1F9]/72 pt-3 border-t border-white/12 leading-relaxed">
                  {customer.notes}
                </p>
              )}
            </div>

            {currentRole === 'owner' && (
              <div className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl p-6 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Total Paid</p>
                  <p className="font-mono text-lg font-semibold text-[#9AC44B] mt-1 tabular-nums">
                    {formatINR(totalPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#E5F1F9]/72">Balance Due</p>
                  <p className="font-mono text-lg font-semibold text-amber-300 mt-1 tabular-nums">
                    {formatINR(totalDue)}
                  </p>
                </div>
              </div>
            )}
          </aside>

          <section className="lg:col-span-8 bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/12">
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                Repair History ({history.length})
              </h3>
            </div>
            {history.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-[#E5F1F9]/72">
                  No repair jobs logged for this customer yet.
                </p>
                <Link
                  to={`/dashboard/jobs/new?customer=${customer.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#9AC44B] text-[#0B1B11] text-xs font-semibold rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log First Repair</span>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.08]">
                {history.map((job) => {
                  const { billable, status: payStatus } = getPaymentBalance(job);
                  return (
                    <Link
                      key={job.id}
                      to={`/dashboard/jobs/${job.id}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 hover:bg-[#193924]/55 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold text-[#5FA1CF]">
                            {job.repairId}
                          </span>
                          <span className="text-sm font-semibold text-[#F8FCFF]">
                            {job.deviceName}
                          </span>
                        </div>
                        <p className="text-xs text-[#E5F1F9]/72 mt-1">{job.reportedIssue}</p>
                        <p className="font-mono text-[11px] text-[#E5F1F9]/52 mt-1">
                          Logged {formatShortDate(job.createdAt)} · Warranty {job.warranty.certificateNumber}
                        </p>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <StatusBadge status={job.status} compact />
                        {currentRole === 'owner' && (
                          <span className="font-mono text-xs text-[#E5F1F9]/85 tabular-nums">
                            {formatINR(billable)} · {payStatus}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Customer Profile"
        description="Update contact details or notes."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="cp-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Full Name *
            </label>
            <input
              id="cp-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Phone *
              </label>
              <input
                id="cp-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="cp-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Email
              </label>
              <input
                id="cp-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="cp-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Address
            </label>
            <input
              id="cp-addr"
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="cp-notes" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Notes
            </label>
            <textarea
              id="cp-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0B1B11] text-xs font-semibold rounded-xl cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
