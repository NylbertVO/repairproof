import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  Link2,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppContext';
import {
  listEstimateVersionsForJob,
  listTrackingTokensForJob,
} from '../../services/trackingService';
import type { EstimateItem, EstimateVersion, RepairJob } from '../../types';
import { formatDateTime, formatINR, formatShortDate } from '../../utils/repairLogic';
import {
  ESTIMATE_PRESETS,
  buildWhatsAppShareUrl,
  computeEstimateVersionTotal,
  getNextEstimateVersion,
  getTokenStatus,
} from '../../utils/trackingHelpers';

interface EstimateSharingTabProps {
  job: RepairJob;
}

const INPUT_CLS =
  'w-full px-3 py-2 bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

function getDecisionBadge(decision: EstimateVersion['decision']) {
  if (decision === 'approved') {
    return {
      label: 'Approved',
      Icon: CheckCircle2,
      cls: 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]',
    };
  }
  if (decision === 'rejected') {
    return {
      label: 'Rejected',
      Icon: XCircle,
      cls: 'bg-rose-500/16 border-rose-400/40 text-rose-200',
    };
  }
  return {
    label: 'Pending',
    Icon: Clock,
    cls: 'bg-amber-500/16 border-amber-400/40 text-amber-200',
  };
}

export function EstimateSharingTab({ job }: EstimateSharingTabProps) {
  const {
    business,
    customers,
    currentRole,
    isLiveDatabase,
    createEstimateVersionEntry,
    setJobEstimateVersions,
    setJobTrackingTokenRecords,
    rotateJobTrackingToken,
    revokeJobTrackingToken,
  } = useAppState();

  const isOwner = currentRole === 'owner';
  const customer = customers.find((c) => c.id === job.customerId);

  const [draftItems, setDraftItems] = useState<EstimateItem[]>(() =>
    job.approval.items.length > 0
      ? job.approval.items
      : [
          {
            id: `ei-init-${job.id}`,
            description: 'Bench Diagnostic & Power-Rail Inspection',
            type: 'diagnostic',
            quantity: 1,
            unitPrice: 600,
          },
        ]
  );
  const [submittingVersion, setSubmittingVersion] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [revokingToken, setRevokingToken] = useState(false);
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [expiryDays, setExpiryDays] = useState<number>(30);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Sync live version history & token records from Supabase when connected
  useEffect(() => {
    let active = true;
    if (!isLiveDatabase) return undefined;
    (async () => {
      try {
        const [versions, tokens] = await Promise.all([
          listEstimateVersionsForJob(job.id),
          isOwner ? listTrackingTokensForJob(job.id) : Promise.resolve([]),
        ]);
        if (!active) return;
        setJobEstimateVersions(job.id, versions);
        if (isOwner) {
          setJobTrackingTokenRecords(job.id, tokens);
        }
      } catch {
        // Retain current state gracefully
      }
    })();
    return () => {
      active = false;
    };
  }, [job.id, isLiveDatabase, isOwner, setJobEstimateVersions, setJobTrackingTokenRecords]);

  // Build unified version history (works cleanly in both live & demo fallback mode)
  const versionHistory: EstimateVersion[] =
    job.estimateVersions && job.estimateVersions.length > 0
      ? [...job.estimateVersions].sort((a, b) => b.estimateVersion - a.estimateVersion)
      : job.approval.items.length > 0
        ? [
            {
              id: job.approval.id,
              jobId: job.id,
              estimateVersion: 1,
              lineItems: job.approval.items,
              estimatedAmount:
                job.approval.totalAmount || computeEstimateVersionTotal(job.approval.items),
              decision: job.approval.status,
              customerNote: job.approval.customerNote,
              decidedAt: job.approval.respondedAt,
              createdAt: job.approval.sentAt ?? job.createdAt,
            },
          ]
        : [];

  const nextVersionNumber = getNextEstimateVersion(versionHistory);
  const draftTotal = computeEstimateVersionTotal(draftItems);

  const tokenRecords = job.trackingTokenRecords ?? [];
  const latestToken = tokenRecords[0] ?? null;
  const tokenStatus = latestToken ? getTokenStatus(latestToken) : 'active';
  const trackingPath = `/track/${job.trackingToken}`;
  const fullTrackingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${trackingPath}`
      : trackingPath;

  const whatsappUrl = buildWhatsAppShareUrl(
    customer?.phone ?? '',
    job.repairId,
    fullTrackingUrl,
    business.name
  );

  const addPresetLine = (presetId: string) => {
    const preset = ESTIMATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraftItems((prev) => [
      ...prev,
      {
        id: `ei-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: preset.description,
        type: preset.type,
        quantity: 1,
        unitPrice: preset.defaultUnitPrice,
      },
    ]);
  };

  const addBlankLine = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        id: `ei-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: '',
        type: 'part',
        quantity: 1,
        unitPrice: 0,
      },
    ]);
  };

  const updateLine = (lineId: string, patch: Partial<EstimateItem>) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === lineId ? { ...item, ...patch } : item))
    );
  };

  const removeLine = (lineId: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== lineId));
  };

  const handleSendNewVersion = async () => {
    setNotice(null);
    const valid = draftItems.filter((item) => item.description.trim().length > 0);
    if (valid.length === 0) {
      setNotice({ kind: 'err', text: 'Add at least one repair line item before sending.' });
      return;
    }
    setSubmittingVersion(true);
    try {
      const created = await createEstimateVersionEntry(job.id, valid);
      setNotice({
        kind: 'ok',
        text: `Estimate v${created.estimateVersion} (${formatINR(created.estimatedAmount)}) published to the customer tracking portal.`,
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to send estimate version.',
      });
    } finally {
      setSubmittingVersion(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullTrackingUrl);
    } catch {
      // Clipboard fallback silently handled
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleRegenerateLink = async () => {
    setNotice(null);
    setRotatingToken(true);
    try {
      await rotateJobTrackingToken(job.id, expiryDays);
      setNotice({
        kind: 'ok',
        text: 'Generated a new 256-bit tracking link. Any previous link has been revoked.',
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to regenerate tracking link.',
      });
    } finally {
      setRotatingToken(false);
    }
  };

  const handleConfirmRevoke = async () => {
    setRevokingToken(true);
    try {
      await revokeJobTrackingToken(job.id, latestToken?.id);
      setShowRevokeModal(false);
      setNotice({
        kind: 'ok',
        text: 'Tracking link revoked. Customers using the old URL will see a revoked-link notice.',
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to revoke tracking link.',
      });
    } finally {
      setRevokingToken(false);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 ${
            notice.kind === 'ok'
              ? 'bg-[#9AC44B]/16 border-[#9AC44B]/45 text-[#F8FCFF]'
              : 'bg-rose-500/14 border-rose-400/40 text-rose-200'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-[#9AC44B] shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Customer Tracking Link Card */}
      <section className="relative bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5FA1CF]/70 to-[#9AC44B]/65"
        />

        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5F1F9]/[0.12]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link2 className="w-4 h-4 text-[#5FA1CF]" />
              <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
                Customer Tracking Link
              </h3>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  tokenStatus === 'active'
                    ? 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]'
                    : tokenStatus === 'revoked'
                      ? 'bg-rose-500/16 border-rose-400/40 text-rose-200'
                      : 'bg-amber-500/16 border-amber-400/40 text-amber-200'
                }`}
              >
                {tokenStatus === 'active'
                  ? 'Active'
                  : tokenStatus === 'revoked'
                    ? 'Revoked'
                    : 'Expired'}
              </span>
            </div>
            <p className="text-xs text-[#E5F1F9]/68 mt-1">
              Cryptographically random 256-bit link hashed with SHA-256. Raw tokens are never saved in Postgres.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#E5F1F9]/70">
            <Clock className="w-3.5 h-3.5 text-[#5FA1CF]" />
            <span>
              {latestToken
                ? tokenStatus === 'revoked'
                  ? `Revoked ${formatShortDate(latestToken.revokedAt ?? '')}`
                  : `Expires ${formatShortDate(latestToken.expiresAt)}`
                : 'Default 30-day window'}
            </span>
          </div>
        </div>

        {/* Shareable URL Row */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="flex-1 min-w-0 px-3.5 py-2.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.12] rounded-xl font-mono text-xs text-[#E5F1F9] truncate">
            {tokenStatus === 'revoked' ? 'Link revoked — regenerate to issue a fresh URL' : fullTrackingUrl}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={tokenStatus === 'revoked'}
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#193924] hover:bg-[#234C31] disabled:opacity-45 border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#F8FCFF] rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-[#9AC44B]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#5FA1CF]" />
              )}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>

            <a
              href={tokenStatus === 'revoked' ? undefined : whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={tokenStatus === 'revoked'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                tokenStatus === 'revoked'
                  ? 'bg-[#9AC44B]/30 text-[#0B1B11]/60 pointer-events-none'
                  : 'bg-[#9AC44B] hover:bg-[#A9D259] text-[#0B1B11] shadow-[0_0_20px_rgba(154,196,75,0.3)]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share via WhatsApp</span>
            </a>

            <Link
              to={trackingPath}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[#0B1B11] hover:bg-[#193924] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#5FA1CF] rounded-xl transition-colors"
            >
              <span>Preview</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Owner Security Controls */}
        {isOwner ? (
          <div className="mt-4 pt-4 border-t border-[#E5F1F9]/[0.1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#E5F1F9]/72">
              <label htmlFor="tok-expiry">Validity:</label>
              <select
                id="tok-expiry"
                value={expiryDays}
                onChange={(e) => setExpiryDays(Number(e.target.value) || 30)}
                className="px-2.5 py-1.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.14] rounded-lg text-xs text-[#F8FCFF] focus:outline-none focus:border-[#5FA1CF]"
              >
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {tokenStatus !== 'revoked' && (
                <button
                  type="button"
                  onClick={() => setShowRevokeModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/35 text-xs font-medium text-rose-200 rounded-xl transition-colors cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Revoke Link</span>
                </button>
              )}
              <button
                type="button"
                disabled={rotatingToken}
                onClick={handleRegenerateLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1B11] hover:bg-[#193924] border border-[#5FA1CF]/40 text-xs font-semibold text-[#5FA1CF] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotatingToken ? 'animate-spin' : ''}`} />
                <span>{rotatingToken ? 'Regenerating…' : 'Regenerate Link'}</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-4 pt-3 border-t border-[#E5F1F9]/[0.1] text-[11px] text-[#E5F1F9]/55">
            Revoking or regenerating public tracking links is restricted to workspace owners.
          </p>
        )}
      </section>

      {/* Main Split: Itemized Estimate Builder + Version History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Itemized Estimate Builder */}
        <section className="xl:col-span-7 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5F1F9]/[0.12]">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
                Itemized Estimate Builder
              </h3>
              <p className="text-xs text-[#E5F1F9]/68 mt-0.5">
                {isOwner
                  ? `Drafting version v${nextVersionNumber} — previous approvals stay locked in history.`
                  : 'Read-only view for assigned technician.'}
              </p>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={addBlankLine}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#193924] hover:bg-[#234C31] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#F8FCFF] rounded-xl cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Custom Item</span>
              </button>
            )}
          </div>

          {/* Laptop & Smartphone Quick-Add Preset Chips */}
          {isOwner && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#E5F1F9]/52 mb-2.5">
                Quick-Add Laptop &amp; Phone Repair Presets
              </p>
              <div className="flex flex-wrap gap-2">
                {ESTIMATE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => addPresetLine(preset.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1B11] hover:bg-[#193924] border border-[#E5F1F9]/[0.14] hover:border-[#9AC44B]/45 rounded-xl text-xs text-[#E5F1F9] transition-all cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#9AC44B]" />
                    <span>{preset.label}</span>
                    <span className="font-mono text-[10px] text-[#E5F1F9]/55 tabular-nums">
                      {formatINR(preset.defaultUnitPrice)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Line Items */}
          <div className="space-y-2.5">
            {draftItems.length === 0 ? (
              <p className="text-xs text-[#E5F1F9]/55 py-6 text-center border border-dashed border-[#E5F1F9]/[0.14] rounded-xl">
                Pick a preset above or add a custom repair line item.
              </p>
            ) : (
              draftItems.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 bg-[#0B1B11]/75 border border-[#E5F1F9]/[0.12] rounded-xl"
                >
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      disabled={!isOwner}
                      value={item.description}
                      onChange={(e) => updateLine(item.id, { description: e.target.value })}
                      aria-label="Line item description"
                      placeholder="Part or labor description"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <select
                      disabled={!isOwner}
                      value={item.type}
                      onChange={(e) =>
                        updateLine(item.id, { type: e.target.value as EstimateItem['type'] })
                      }
                      aria-label="Line item type"
                      className={`${INPUT_CLS} text-xs`}
                    >
                      <option value="part">Part</option>
                      <option value="labor">Labor</option>
                      <option value="diagnostic">Diagnostic</option>
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <input
                      type="number"
                      min="1"
                      disabled={!isOwner}
                      value={item.quantity}
                      onChange={(e) =>
                        updateLine(item.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      aria-label="Quantity"
                      className={`${INPUT_CLS} text-xs font-mono tabular-nums px-2`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min="0"
                      disabled={!isOwner}
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateLine(item.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                      }
                      aria-label="Unit price in INR"
                      className={`${INPUT_CLS} text-xs font-mono tabular-nums`}
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                    <span className="font-mono text-xs font-semibold text-[#F8FCFF] tabular-nums">
                      {formatINR(item.quantity * item.unitPrice)}
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => removeLine(item.id)}
                        aria-label="Remove line item"
                        className="p-1.5 text-[#E5F1F9]/50 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Live Total + Publish Button */}
          <div className="pt-4 border-t border-[#E5F1F9]/[0.12] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#E5F1F9]/65">Live Estimate Total (INR)</p>
              <p className="font-mono text-2xl font-bold text-[#9AC44B] tabular-nums mt-0.5">
                {formatINR(draftTotal)}
              </p>
            </div>

            {isOwner && (
              <button
                type="button"
                disabled={submittingVersion || draftItems.length === 0}
                onClick={handleSendNewVersion}
                className="btn-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-45 text-[#0B1B11] text-sm font-bold rounded-xl shadow-[0_0_24px_rgba(154,196,75,0.35)] transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submittingVersion
                    ? 'Publishing…'
                    : `Send New Estimate Version (v${nextVersionNumber})`}
                </span>
              </button>
            )}
          </div>
        </section>

        {/* Version History List */}
        <section className="xl:col-span-5 bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-4 border-b border-[#E5F1F9]/[0.12]">
            <History className="w-4 h-4 text-[#5FA1CF]" />
            <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
              Version History ({versionHistory.length})
            </h3>
          </div>

          {versionHistory.length === 0 ? (
            <p className="text-xs text-[#E5F1F9]/60 py-6 text-center">
              No estimate versions published yet. Send v1 to capture a timestamped customer approval.
            </p>
          ) : (
            <div className="space-y-3">
              {versionHistory.map((ver, idx) => {
                const badge = getDecisionBadge(ver.decision);
                const BadgeIcon = badge.Icon;
                return (
                  <div
                    key={ver.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      idx === 0
                        ? 'bg-[#0B1B11] border-[#5FA1CF]/35'
                        : 'bg-[#0B1B11]/60 border-[#E5F1F9]/[0.1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-[#5FA1CF]/18 border border-[#5FA1CF]/35 text-[#5FA1CF]">
                          v{ver.estimateVersion}
                        </span>
                        {idx === 0 && (
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[#E5F1F9]/55">
                            Latest
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 mt-3">
                      <span className="font-mono text-base font-bold text-[#F8FCFF] tabular-nums">
                        {formatINR(ver.estimatedAmount)}
                      </span>
                      <span className="font-mono text-[11px] text-[#E5F1F9]/52">
                        {formatShortDate(ver.createdAt)}
                      </span>
                    </div>

                    <ul className="mt-2.5 space-y-1 text-xs text-[#E5F1F9]/75 border-t border-[#E5F1F9]/[0.08] pt-2.5">
                      {ver.lineItems.map((li) => (
                        <li key={li.id} className="flex justify-between gap-3">
                          <span className="truncate">
                            {li.description}
                            {li.quantity > 1 ? ` ×${li.quantity}` : ''}
                          </span>
                          <span className="font-mono text-[#E5F1F9]/60 tabular-nums shrink-0">
                            {formatINR(li.quantity * li.unitPrice)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {ver.decidedAt && (
                      <p className="mt-2.5 pt-2 border-t border-[#E5F1F9]/[0.08] text-[11px] text-[#E5F1F9]/60">
                        Decided {formatDateTime(ver.decidedAt)}
                        {ver.customerNote ? (
                          <span className="block text-[#F8FCFF]/90 mt-1 italic">
                            &ldquo;{ver.customerNote}&rdquo;
                          </span>
                        ) : null}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Revoke Link Confirmation Modal */}
      <AnimatePresence>
        {showRevokeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="revoke-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-md bg-[#0E2115] border border-[#E5F1F9]/[0.16] rounded-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/18 border border-rose-400/35 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                  </div>
                  <h4 id="revoke-modal-title" className="font-display text-lg font-bold text-[#F8FCFF]">
                    Revoke Tracking Link?
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRevokeModal(false)}
                  aria-label="Close modal"
                  className="p-1 text-[#E5F1F9]/55 hover:text-[#F8FCFF] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-[#E5F1F9]/75 leading-relaxed">
                The current link for <span className="font-mono text-[#F8FCFF]">{job.repairId}</span> will stop working immediately. Customers opening it will see a revoked-link notice until you regenerate a new link.
              </p>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRevokeModal(false)}
                  className="px-4 py-2 bg-[#193924] hover:bg-[#234C31] text-xs font-medium text-[#F8FCFF] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={revokingToken}
                  onClick={handleConfirmRevoke}
                  className="px-4 py-2 bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-xs font-bold text-white rounded-xl cursor-pointer"
                >
                  {revokingToken ? 'Revoking…' : 'Revoke Link'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
