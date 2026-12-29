import { Pencil, Search, UserPlus, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useAppState } from '../context/AppContext';
import type { Customer } from '../types';
import { formatINR, formatShortDate, getPaidAmount } from '../utils/repairLogic';

export function CustomersPage() {
  const { customers, jobs, currentRole, dataLoading, addCustomer, updateCustomer } = useAppState();
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const customerStats = useMemo(() => {
    const map: Record<string, { totalJobs: number; activeJobs: number; totalSpent: number }> = {};
    for (const job of jobs) {
      if (!map[job.customerId]) {
        map[job.customerId] = { totalJobs: 0, activeJobs: 0, totalSpent: 0 };
      }
      map[job.customerId].totalJobs += 1;
      if (job.status !== 'Delivered' && job.status !== 'Cancelled') {
        map[job.customerId].activeJobs += 1;
      }
      map[job.customerId].totalSpent += getPaidAmount(job.payments);
    }
    return map;
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digitsOnly = q.replace(/\D/g, '');
    if (!q) return customers;
    return customers.filter((customer) => {
      const phoneDigits = customer.phone.replace(/\D/g, '');
      return (
        customer.name.toLowerCase().includes(q) ||
        customer.email.toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        (digitsOnly.length > 0 && phoneDigits.includes(digitsOnly))
      );
    });
  }, [customers, query]);

  const openAddModal = () => {
    setEditingCustomer(null);
    setForm({ name: '', phone: '', email: '', address: '', notes: '' });
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (customer: Customer) => {
    setEditingCustomer(customer);
    setForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address ?? '',
      notes: customer.notes ?? '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Customer name and phone number are required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        name: form.name,
        phone: form.phone,
        email: form.email || `${form.phone.replace(/\D/g, '')}@customer.local`,
        address: form.address,
        notes: form.notes,
      };
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, payload);
      } else {
        await addCustomer(payload);
      }
      setForm({ name: '', phone: '', email: '', address: '', notes: '' });
      setEditingCustomer(null);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2 bg-[#0B1B11] border border-white/15 rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">Customers</h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1 tabular-nums">
              {customers.length} customer profiles registered
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-sm font-semibold rounded-xl shadow-[0_0_20px_rgba(154,196,75,0.35)] cursor-pointer transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>

        <div className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl p-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#E5F1F9]/52 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search customers by phone number or name"
              placeholder="Search by phone number, name, or email..."
              className="w-full pl-10 pr-3.5 py-2 bg-[#0B1B11] border border-white/15 rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
            />
          </div>
        </div>

        {dataLoading ? (
          <TableSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            Icon={Users}
            title={customers.length === 0 ? 'No customers yet' : 'No matching customers'}
            description={
              customers.length === 0
                ? 'Register your first customer to start logging repair jobs and issuing tracking links.'
                : 'No customer matches that phone number or name.'
            }
            action={
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-xs font-semibold rounded-xl cursor-pointer"
              >
                Add Customer
              </button>
            }
          />
        ) : (
          <div className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/12 bg-[#0B1B11] text-xs font-medium text-[#E5F1F9]/72">
                    <th className="py-3 px-5">Customer</th>
                    <th className="py-3 px-5">Phone</th>
                    <th className="py-3 px-5 hidden md:table-cell">Email</th>
                    <th className="py-3 px-5 text-right">Jobs</th>
                    {currentRole === 'owner' && (
                      <th className="py-3 px-5 text-right">Total Paid</th>
                    )}
                    <th className="py-3 px-5 hidden sm:table-cell">Since</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-sm">
                  {filtered.map((customer) => {
                    const stats = customerStats[customer.id] ?? {
                      totalJobs: 0,
                      activeJobs: 0,
                      totalSpent: 0,
                    };
                    return (
                      <tr key={customer.id} className="hover:bg-[#193924]/55 transition-colors">
                        <td className="py-3.5 px-5">
                          <Link
                            to={`/dashboard/customers/${customer.id}`}
                            className="font-semibold text-[#F8FCFF] hover:text-[#9AC44B]"
                          >
                            {customer.name}
                          </Link>
                          {customer.address && (
                            <p className="text-xs text-[#E5F1F9]/70 mt-0.5 truncate max-w-[240px]">
                              {customer.address}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#E5F1F9] whitespace-nowrap">
                          {customer.phone}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#E5F1F9]/70 hidden md:table-cell">
                          {customer.email}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-xs tabular-nums">
                          <span className="text-[#F8FCFF]">{stats.totalJobs}</span>
                          {stats.activeJobs > 0 && (
                            <span className="text-[#5FA1CF] ml-1">({stats.activeJobs} active)</span>
                          )}
                        </td>
                        {currentRole === 'owner' && (
                          <td className="py-3.5 px-5 text-right font-mono text-xs text-[#9AC44B] tabular-nums whitespace-nowrap">
                            {formatINR(stats.totalSpent)}
                          </td>
                        )}
                        <td className="py-3.5 px-5 font-mono text-xs text-[#E5F1F9]/70 hidden sm:table-cell whitespace-nowrap">
                          {formatShortDate(customer.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#E5F1F9]/80 hover:text-[#9AC44B] border border-white/10 hover:border-[#9AC44B]/40 rounded-lg transition-colors cursor-pointer"
                            aria-label={`Edit ${customer.name}`}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
        description={
          editingCustomer
            ? 'Update customer contact details across your workspace.'
            : 'Register a customer profile for instant phone lookup during intake.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="c-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Full Name *
            </label>
            <input
              id="c-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Suresh Nair"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Phone Number *
              </label>
              <input
                id="c-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98204 00000"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="c-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Email
              </label>
              <input
                id="c-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="c-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Address / Locality
            </label>
            <input
              id="c-addr"
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="c-notes" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Notes
            </label>
            <textarea
              id="c-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Preferred contact window, GST requirement..."
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/85 hover:text-[#F8FCFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0B1B11] text-xs font-semibold rounded-xl cursor-pointer"
            >
              {submitting ? 'Saving…' : editingCustomer ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
