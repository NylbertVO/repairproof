import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createSupportTicket,
  fetchPlatformSettings,
  listBusinessSupportTickets,
} from '../services/phase11Service';
import type { PlatformSettings, SupportTicket } from '../types';
import { buildWhatsAppSupportUrl } from '../utils/phase11Helpers';
import { formatDateTime } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

export function SupportPage() {
  const { activeBusiness, user } = useAuth();
  const { business } = useAppState();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [setRes, tktRes] = await Promise.all([
          fetchPlatformSettings(),
          listBusinessSupportTickets(activeBusiness?.id ?? null),
        ]);
        if (!active) return;
        setSettings(setRes.settings);
        setTickets(tktRes.tickets);
        setIsFallback(setRes.isFallback || tktRes.isFallback);
      } catch (err) {
        if (!active) return;
        showToast({
          variant: 'error',
          title: 'Could not load support center',
          description: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeBusiness?.id, showToast]);

  const waUrl = buildWhatsAppSupportUrl(
    settings?.supportWhatsapp,
    `Hi RepairProof team, I need help with ${activeBusiness?.name ?? business.name}.`
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createSupportTicket({
        businessId: activeBusiness?.id ?? null,
        businessName: activeBusiness?.name ?? business.name,
        userId: user?.id ?? null,
        subject,
        message,
        isFallbackMode: isFallback,
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSubject('');
      setMessage('');
      showToast({
        variant: 'success',
        title: 'Support ticket sent',
        description: 'Our platform team will reply right here shortly.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not submit ticket',
        description: err instanceof Error ? err.message : 'Check your input and retry.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">
            Support &amp; Contact Us
          </h2>
          <p className="mt-1 text-sm text-[#E5F1F9]/68">
            Reach the RepairProof platform team directly for billing verification, account reactivation, or technical help.
          </p>
        </div>

        {/* Quick Contact Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <a
            href={waUrl ?? '#'}
            target={waUrl ? '_blank' : undefined}
            rel={waUrl ? 'noopener noreferrer' : undefined}
            className={`${CARD_CLS} p-5 flex items-start gap-3.5 hover:border-[#9AC44B]/50 transition-colors ${
              !waUrl ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9AC44B]/18 border border-[#9AC44B]/40 text-[#9AC44B]">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F8FCFF]">WhatsApp Support</h3>
              <p className="mt-0.5 font-mono text-xs text-[#9AC44B] truncate">
                {settings?.supportWhatsapp ? `+${settings.supportWhatsapp.replace(/^\+/, '')}` : 'Not configured'}
              </p>
              <p className="mt-1 text-[11px] text-[#E5F1F9]/55">Fastest response for QR verification</p>
            </div>
          </a>

          <a
            href={settings?.supportPhone ? `tel:${settings.supportPhone.replace(/\s+/g, '')}` : '#'}
            className={`${CARD_CLS} p-5 flex items-start gap-3.5 hover:border-[#5FA1CF]/50 transition-colors ${
              !settings?.supportPhone ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5FA1CF]/18 border border-[#5FA1CF]/40 text-[#5FA1CF]">
              <Phone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F8FCFF]">Call Us</h3>
              <p className="mt-0.5 font-mono text-xs text-[#5FA1CF] truncate">
                {settings?.supportPhone ?? 'Not configured'}
              </p>
              <p className="mt-1 text-[11px] text-[#E5F1F9]/55">Business hours assistance</p>
            </div>
          </a>

          <a
            href={settings?.supportEmail ? `mailto:${settings.supportEmail}` : '#'}
            className={`${CARD_CLS} p-5 flex items-start gap-3.5 hover:border-[#5FA1CF]/50 transition-colors ${
              !settings?.supportEmail ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5E8647]/25 border border-[#5E8647]/50 text-[#E5F1F9]">
              <Mail className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F8FCFF]">Email Support</h3>
              <p className="mt-0.5 text-xs text-[#E5F1F9]/85 truncate">
                {settings?.supportEmail ?? 'Not configured'}
              </p>
              <p className="mt-1 text-[11px] text-[#E5F1F9]/55">Billing receipts &amp; onboarding</p>
            </div>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Ticket Form */}
          <section className={`${CARD_CLS} lg:col-span-5 p-6 space-y-4 h-fit`}>
            <div className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-[#9AC44B]" />
              <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
                Send a Message
              </h3>
            </div>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="tkt-subject" className="mb-1.5 block text-xs font-medium text-[#E5F1F9]/80">
                  Subject *
                </label>
                <input
                  id="tkt-subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Payment submitted for Pro upgrade"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="tkt-message" className="mb-1.5 block text-xs font-medium text-[#E5F1F9]/80">
                  Message *
                </label>
                <textarea
                  id="tkt-message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share details, UTR reference, or questions for our team…"
                  className={INPUT_CLS}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-sm font-bold text-[#0E2115] shadow-[0_0_20px_rgba(154,196,75,0.28)] cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Sending…' : 'Submit Support Ticket'}
              </button>
            </form>
          </section>

          {/* Past Tickets */}
          <section className={`${CARD_CLS} lg:col-span-7 p-6 space-y-4`}>
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              Your Support Tickets
            </h3>
            {loading ? (
              <p className="text-sm text-[#E5F1F9]/55">Loading tickets…</p>
            ) : tickets.length === 0 ? (
              <p className="text-sm text-[#E5F1F9]/55">
                No tickets submitted yet. Send a message using the form if you need help.
              </p>
            ) : (
              <div className="space-y-3">
                {tickets.map((tkt) => {
                  const statusTone =
                    tkt.status === 'resolved'
                      ? 'bg-[#9AC44B]/18 border-[#9AC44B]/40 text-[#9AC44B]'
                      : tkt.status === 'in_progress'
                        ? 'bg-[#5FA1CF]/18 border-[#5FA1CF]/40 text-[#5FA1CF]'
                        : 'bg-amber-400/18 border-amber-400/40 text-amber-200';
                  return (
                    <article
                      key={tkt.id}
                      className="rounded-xl border border-[#E5F1F9]/12 bg-[#07120B]/55 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-[#F8FCFF]">{tkt.subject}</h4>
                          <p className="text-[11px] font-mono text-[#E5F1F9]/50 mt-0.5">
                            {formatDateTime(tkt.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusTone}`}
                        >
                          {tkt.status === 'resolved' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {tkt.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#E5F1F9]/80 leading-relaxed whitespace-pre-wrap">
                        {tkt.message}
                      </p>
                      {tkt.adminReply && (
                        <div className="rounded-lg border border-[#5FA1CF]/30 bg-[#5FA1CF]/10 px-3.5 py-2.5 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5FA1CF]">
                            Platform Admin Reply
                          </span>
                          <p className="text-xs text-[#F8FCFF]/90 leading-relaxed">
                            {tkt.adminReply}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
