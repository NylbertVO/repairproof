import { Mail, Pencil, Phone, Plus, Wrench } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { CardGridSkeleton } from '../components/ui/Skeleton';
import { useAppState } from '../context/AppContext';
import type { Technician } from '../types';
import {
  computeTechnicianWorkloads,
  formatINR,
  formatShortDate,
} from '../utils/repairLogic';

export function TechniciansPage() {
  const {
    technicians,
    jobs,
    currentRole,
    dataLoading,
    addTechnician,
    updateTechnician,
    toggleTechnicianActive,
  } = useAppState();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTech, setEditingTech] = useState<Technician | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', specialty: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const workloads = computeTechnicianWorkloads(technicians, jobs);

  const openAddModal = () => {
    setEditingTech(null);
    setForm({ name: '', phone: '', email: '', specialty: '' });
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (tech: Technician) => {
    setEditingTech(tech);
    setForm({
      name: tech.name,
      phone: tech.phone,
      email: tech.email,
      specialty: tech.specialty,
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Technician name and phone number are required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (editingTech) {
        await updateTechnician(editingTech.id, form);
      } else {
        await addTechnician(form);
      }
      setForm({ name: '', phone: '', email: '', specialty: '' });
      setEditingTech(null);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save technician.');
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
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">Technicians</h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              Manage bench specialists and balance active repair queues.
            </p>
          </div>
          {currentRole === 'owner' && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-sm font-semibold rounded-xl shadow-[0_0_20px_rgba(154,196,75,0.35)] cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add Technician</span>
            </button>
          )}
        </div>

        {dataLoading ? (
          <CardGridSkeleton cards={4} />
        ) : workloads.length === 0 ? (
          <EmptyState
            Icon={Wrench}
            title="No technicians added yet"
            description="Onboard your first bench specialist to assign jobs and monitor workload capacity."
            action={
              currentRole === 'owner' ? (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="px-4 py-2 bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Add Technician
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {workloads.map(
              ({
                technician,
                activeCount,
                awaitingPartsCount,
                readyOrDeliveredCount,
                totalAssigned,
                revenueHandled,
              }) => {
                const loadPct = Math.min(100, Math.round((activeCount / 4) * 100));
                return (
                  <article
                    key={technician.id}
                    className="bg-[#0B1B11]/75 backdrop-blur-xl border border-white/15 rounded-2xl p-6 space-y-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#9AC44B]/15 border border-[#9AC44B]/30 flex items-center justify-center shrink-0">
                          <Wrench className="w-5 h-5 text-[#5FA1CF]" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-[#F8FCFF] truncate">
                            {technician.name}
                          </h3>
                          <p className="text-xs text-[#E5F1F9]/72 mt-0.5">{technician.specialty}</p>
                          <p className="text-[11px] text-[#E5F1F9]/52 mt-1">
                            Joined {formatShortDate(technician.joinedDate)}
                          </p>
                        </div>
                      </div>

                      {currentRole === 'owner' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(technician)}
                            className="p-1.5 text-[#E5F1F9]/70 hover:text-[#9AC44B] border border-white/10 hover:border-[#9AC44B]/40 rounded-lg cursor-pointer transition-colors"
                            aria-label={`Edit ${technician.name}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleTechnicianActive(technician.id)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                              technician.active
                                ? 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]'
                                : 'bg-white/5 border-white/15 text-[#E5F1F9]/72'
                            }`}
                          >
                            {technician.active ? 'Active' : 'Inactive'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#E5F1F9]/72">
                          {technician.active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-white/12 text-xs">
                      <div>
                        <p className="text-[#E5F1F9]/72">Active</p>
                        <p className="font-mono text-base font-semibold text-[#5FA1CF] mt-0.5 tabular-nums">
                          {activeCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#E5F1F9]/72">Parts Wait</p>
                        <p className="font-mono text-base font-semibold text-amber-300 mt-0.5 tabular-nums">
                          {awaitingPartsCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#E5F1F9]/72">Completed</p>
                        <p className="font-mono text-base font-semibold text-[#9AC44B] mt-0.5 tabular-nums">
                          {readyOrDeliveredCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#E5F1F9]/72">Total Jobs</p>
                        <p className="font-mono text-base font-semibold text-[#F8FCFF] mt-0.5 tabular-nums">
                          {totalAssigned}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-[#E5F1F9]/72">Current bench load</span>
                        <span className="font-mono text-[#E5F1F9]/85 tabular-nums">{loadPct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#193924] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            activeCount >= 3 ? 'bg-amber-400' : 'bg-[#9AC44B]'
                          }`}
                          style={{ width: `${Math.max(loadPct, activeCount > 0 ? 18 : 0)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#E5F1F9]/72 pt-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Phone className="w-3.5 h-3.5 text-[#E5F1F9]/52" />
                          {technician.phone}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#E5F1F9]/52" />
                          {technician.email}
                        </span>
                      </div>
                      {currentRole === 'owner' && (
                        <span className="font-mono text-[#9AC44B] tabular-nums">
                          {formatINR(revenueHandled)} billed
                        </span>
                      )}
                    </div>
                  </article>
                );
              }
            )}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTech ? 'Edit Technician' : 'Add Technician'}
        description={
          editingTech
            ? 'Update specialist details and phone number.'
            : 'Onboard a bench technician for job assignments and workload tracking.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-xl p-2.5">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="t-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Technician Name *
            </label>
            <input
              id="t-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Rohan Kulkarni"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="t-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Phone *
              </label>
              <input
                id="t-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98450 00000"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="t-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Email
              </label>
              <input
                id="t-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="tech@deccanrepairs.in"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="t-spec" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
              Specialty
            </label>
            <input
              id="t-spec"
              type="text"
              value={form.specialty}
              onChange={(e) => setForm((p) => ({ ...p, specialty: e.target.value }))}
              placeholder="e.g., Apple Displays & Liquid Damage"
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
              {submitting ? 'Saving…' : editingTech ? 'Save Changes' : 'Add Technician'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
