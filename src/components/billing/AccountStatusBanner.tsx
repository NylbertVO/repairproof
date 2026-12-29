import { AlertOctagon, CreditCard, LifeBuoy, PauseCircle, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AccountStatus } from '../../types';
import { getRestrictionCopy } from '../../utils/phase11Helpers';

interface AccountStatusBannerProps {
  status: AccountStatus;
  businessName?: string;
  variant?: 'card' | 'banner';
}

export function AccountStatusBanner({
  status,
  businessName,
  variant = 'card',
}: AccountStatusBannerProps) {
  const copy = getRestrictionCopy(status);
  const Icon =
    status === 'paused' ? PauseCircle : status === 'suspended' ? AlertOctagon : ShieldAlert;

  const toneClass =
    status === 'paused'
      ? 'border-amber-400/40 bg-amber-500/12 text-amber-200'
      : 'border-rose-400/40 bg-rose-500/12 text-rose-200';

  if (variant === 'banner') {
    return (
      <div
        role="alert"
        className={`w-full rounded-2xl border p-5 backdrop-blur-xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          status === 'paused'
            ? 'border-amber-400/45 bg-amber-500/12'
            : 'border-rose-400/45 bg-rose-500/12'
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-[#F8FCFF]">{copy.title}</h3>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${toneClass}`}
              >
                {status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#E5F1F9]/85 leading-relaxed">
              {copy.description}
            </p>
            {businessName && (
              <p className="text-[11px] font-medium text-[#5FA1CF]">{businessName}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/dashboard/billing"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] px-4 text-xs font-bold text-[#0E2115] shadow-[0_0_20px_rgba(154,196,75,0.28)] transition-all whitespace-nowrap"
          >
            <CreditCard className="h-4 w-4" />
            Pay via UPI QR
          </Link>
          <Link
            to="/dashboard/support"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#E5F1F9]/[0.18] bg-[#0E2115]/80 hover:bg-[#1F472D] px-4 text-xs font-semibold text-[#E5F1F9] transition-colors whitespace-nowrap"
          >
            <LifeBuoy className="h-4 w-4 text-[#5FA1CF]" />
            Contact Admin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-[#E5F1F9]/[0.16] bg-[#0E2115]/92 backdrop-blur-2xl p-8 text-center shadow-2xl space-y-5">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${toneClass}`}
        >
          <Icon className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider ${toneClass}`}
          >
            Account {status.replace('_', ' ')}
          </span>
          <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">
            {copy.title}
          </h2>
          {businessName && (
            <p className="text-xs font-medium text-[#5FA1CF]">{businessName}</p>
          )}
          <p className="text-sm text-[#E5F1F9]/75 leading-relaxed max-w-md mx-auto">
            {copy.description}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/dashboard/billing"
            className="inline-flex w-full sm:w-auto h-11 items-center justify-center gap-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] px-5 text-sm font-bold text-[#0E2115] shadow-[0_0_24px_rgba(154,196,75,0.3)] transition-all"
          >
            <CreditCard className="h-4 w-4" />
            Pay via UPI QR
          </Link>
          <Link
            to="/dashboard/support"
            className="inline-flex w-full sm:w-auto h-11 items-center justify-center gap-2 rounded-xl border border-[#E5F1F9]/[0.16] bg-[#193924]/70 hover:bg-[#1F472D] px-5 text-sm font-semibold text-[#E5F1F9] transition-colors"
          >
            <LifeBuoy className="h-4 w-4 text-[#5FA1CF]" />
            Contact Admin
          </Link>
        </div>
      </div>
    </div>
  );
}
