import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Modal } from '../components/ui/Modal';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createServiceReminder,
  deleteServiceReminder,
  listServiceReminders,
  updateServiceReminderStatus,
  type ServiceReminderView,
} from '../services/phase10Service';
import type { DbReminderType } from '../types/database';
import {
  addDaysToIsoDate,
  buildReminderWhatsAppUrl,
  getReminderBucket,
  getTodayIsoDate,
  type ReminderBucket,
} from '../utils/phase10Helpers';
import { formatShortDate } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

const TYPE_LABELS: Record<DbReminderType, string> = {
  warranty_expiring: 'Warranty Expiring',
  pickup_followup: 'Pickup Follow-up',
  battery_check: 'Battery Check',
  service_due: 'Health Checkup',
  payment_followup: 'Payment Follow-up',
  custom: 'Custom Reminder',
};

export function RemindersPage() {
  const { business, customers, jobs, currentRole } = useAppState();
  const { activeBusiness, user } = useAuth();
  const { showToast } = useToast();
  const businessId = activeBusiness?.id ?? business.id;
  const isOwner = currentRole === 'owner';

  const [tab, setTab] = useState<ReminderBucket>('upcoming');
  const [rows, setRows] = useState<ServiceReminderView[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    repairJobId: '',
    reminderType: 'service_due' as DbReminderType,
    title: '',
    message: '',
    dueDate: addDaysToIsoDate(getTodayIsoDate(), 30),
  });

  const loadReminders = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await listServiceReminders(businessId);
      setRows(res.rows);
      setIsFallback(res.isFallback);
      if (res.error) setErrorMsg(res.error);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load reminders.');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadReminders();
  }, [loadReminders]);

  const enrichedRows = useMemo(() => {
    const custMap = new Map(customers.map((c) => [c.id, c]));
    const jobMap = new Map(jobs.map((j) => [j.id, j]));
    return rows.map((r) => {
      const cust = r.customer_id ? custMap.get(r.customer_id) : undefined;
      const job = r.repair_job_id ? jobMap.get(r.repair_job_id) : undefined;
      return {
        ...r,
        customerName: r.customerName ?? cust?.name ?? 'Customer',
        customerPhone: r.customerPhone ?? cust?.phone ?? '',
        repairNumber: r.repairNumber ?? job?.repairId,
        deviceName: r.deviceName ?? job?.deviceName,
      };
    });
  }, [rows, customers, jobs]);

  const todayIso = getTodayIsoDate();
  const counts = useMemo(() => {
    const c = { upcoming: 0, overdue: 0, completed: 0 };
    for (const r of enrichedRows) {
      c[getReminderBucket(r.status, r.due_date, todayIso)] += 1;
    }
    return c;
  }, [enrichedRows, todayIso]);

  const filtered = useMemo(
    () =>
      enrichedRows
        .filter((r) => getReminderBucket(r.status, r.due_date, todayIso) === tab)
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [enrichedRows, tab, todayIso]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      setErrorMsg('Enter a reminder title.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const cust = customers.find((c) => c.id === form.customerId);
      const job = jobs.find((j) => j.id === form.repairJobId);
      const created = await createServiceReminder({
        businessId,
        userId: user?.id ?? null,
        customerId: form.customerId || null,
        repairJobId: form.repairJobId || null,
        reminderType: form.reminderType,
        title: form.title,
        message:
          form.message.trim() ||
          `Hi ${cust?.name ?? 'there'}, this is ${business.name}. Reminder: ${form.title.trim()}.`,
        dueDate: form.dueDate,
        channel: 'whatsapp',
        customerName: cust?.name,
        customerPhone: cust?.phone,
        repairNumber: job?.repairId,
        deviceName: job?.deviceName,
        isFallbackMode: isFallback,
      });
      setRows((prev) => [...prev, created]);
      setModalOpen(false);
      showToast({ variant: 'success', title: 'Reminder scheduled', description: created.title });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create reminder.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkSent = async (r: ServiceReminderView) => {
    const msg =
      r.message || `Hi ${r.customerName ?? 'there'}, reminder from ${business.name}: ${r.title}`;
    const url = buildReminderWhatsAppUrl(r.customerPhone ?? '', msg);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    try {
      const updated = await updateServiceReminderStatus({
        id: r.id,
        businessId,
        status: 'sent',
        markSent: true,
        isFallbackMode: isFallback,
      });
      setRows((prev) => prev.map((item) => (item.id === r.id ? { ...item, ...updated } : item)));
      showToast({
        variant: 'success',
        title: url ? 'WhatsApp opened & marked sent' : 'Marked as sent',
        description: r.title,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update reminder status.');
    }
  };

  const handleMarkDone = async (r: ServiceReminderView) => {
    try {
      const updated = await updateServiceReminderStatus({
        id: r.id,
        businessId,
        status: 'completed',
        isFallbackMode: isFallback,
      });
      setRows((prev) => prev.map((item) => (item.id === r.id ? { ...item, ...updated } : item)));
      showToast({ variant: 'success', title: 'Reminder marked done', description: r.title });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update reminder status.');
    }
  };

  const handleDelete = async (r: ServiceReminderView) => {
    try {
      await deleteServiceReminder(r.id, businessId, isFallback);
      setRows((prev) => prev.filter((item) => item.id !== r.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete reminder.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5FA1CF]">
              Retention &amp; Follow-Ups
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
              Service Reminders
            </h2>
            <p className="text-sm text-[#E5F1F9]/68 mt-1">
              Keep customers returning with one-click WhatsApp health checkups and warranty alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setForm({
                customerId: customers[0]?.id ?? '',
                repairJobId: '',
                reminderType: 'service_due',
                title: '',
                message: '',
                dueDate: addDaysToIsoDate(getTodayIsoDate(), 30),
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold shadow-[0_0_20px_rgba(154,196,75,0.28)] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Reminder
          </button>
        </div>

        {isFallback && (
          <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
            Preview queue: run migration{' '}
            <span className="font-mono">008_phase10_enterprise_and_super_admin.sql</span> in
            Supabase SQL Editor to persist service reminders across devices.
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

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-[#9AC44B] text-[#0E2115] border-[#9AC44B]'
                  : 'bg-[#0E2115] text-[#E5F1F9]/75 border-[#E5F1F9]/[0.14]'
              }`}
            >
              <span>{label}</span>
              <span className="font-mono text-[10px] opacity-80">{counts[id]}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className={`${CARD_CLS} p-12 text-center text-sm text-[#E5F1F9]/65`}>
            Loading reminders…
          </div>
        ) : filtered.length === 0 ? (
          <div className={`${CARD_CLS} p-10 text-center space-y-2`}>
            <BellRing className="w-8 h-8 text-[#5FA1CF] mx-auto" />
            <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
              No {tab} reminders
            </h3>
            <p className="text-xs text-[#E5F1F9]/62">
              Schedule follow-ups here or from any Delivered repair job page.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filtered.map((r) => {
              const bucket = getReminderBucket(r.status, r.due_date, todayIso);
              const waUrl = buildReminderWhatsAppUrl(
                r.customerPhone ?? '',
                r.message || `Hi ${r.customerName}, reminder from ${business.name}: ${r.title}`
              );
              return (
                <article
                  key={r.id}
                  className={`${CARD_CLS} p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#5FA1CF]/16 border border-[#5FA1CF]/35 text-[#5FA1CF]">
                        {TYPE_LABELS[r.reminder_type]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                          bucket === 'overdue'
                            ? 'text-rose-300 font-semibold'
                            : bucket === 'completed'
                              ? 'text-[#9AC44B]'
                              : 'text-[#E5F1F9]/68'
                        }`}
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        Due {formatShortDate(r.due_date)}
                      </span>
                      {r.status === 'sent' && (
                        <span className="text-[11px] text-[#9AC44B] font-medium">
                          WhatsApp Sent
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#F8FCFF]">{r.title}</h3>
                    <p className="text-xs text-[#E5F1F9]/75 leading-relaxed">
                      {r.message || 'Follow up with the customer via WhatsApp.'}
                    </p>
                    <p className="text-[11px] text-[#E5F1F9]/55">
                      {r.customerName}
                      {r.customerPhone ? ` · ${r.customerPhone}` : ''}
                      {r.repair_job_id && r.repairNumber && (
                        <>
                          {' · '}
                          <Link
                            to={`/dashboard/jobs/${r.repair_job_id}`}
                            className="text-[#5FA1CF] hover:underline font-mono"
                          >
                            {r.repairNumber}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {bucket !== 'completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleMarkSent(r)}
                          disabled={!waUrl}
                          title={waUrl ? 'Open WhatsApp with pre-filled reminder' : 'Add customer phone number first'}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-45"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Send via WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMarkDone(r)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1B11] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#9AC44B]" />
                          Mark Done
                        </button>
                      </>
                    )}
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(r)}
                        aria-label={`Delete reminder ${r.title}`}
                        className="p-2 rounded-xl border border-rose-400/25 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Service Reminder"
        description="Creates a follow-up task with one-click WhatsApp outreach."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-type" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Reminder Type
              </label>
              <select
                id="rem-type"
                value={form.reminderType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, reminderType: e.target.value as DbReminderType }))
                }
                className={INPUT_CLS}
              >
                {Object.entries(TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rem-due" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Due Date *
              </label>
              <input
                id="rem-due"
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rem-cust" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Customer
              </label>
              <select
                id="rem-cust"
                value={form.customerId}
                onChange={(e) => setForm((p) => ({ ...p, customerId: e.target.value }))}
                className={INPUT_CLS}
              >
                <option value="">None / General</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rem-job" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Repair Job (optional)
              </label>
              <select
                id="rem-job"
                value={form.repairJobId}
                onChange={(e) => setForm((p) => ({ ...p, repairJobId: e.target.value }))}
                className={INPUT_CLS}
              >
                <option value="">None</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.repairId} — {j.deviceName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="rem-title" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Title *
            </label>
            <input
              id="rem-title"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., 90-Day Battery Health Checkup"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="rem-msg" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Pre-filled WhatsApp Message
            </label>
            <textarea
              id="rem-msg"
              rows={3}
              value={form.message}
              onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Optional custom WhatsApp message…"
              className={INPUT_CLS}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#9AC44B] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
            >
              {saving ? 'Scheduling…' : 'Schedule Reminder'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
