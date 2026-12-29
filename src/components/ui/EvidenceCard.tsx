import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Smartphone,
  Wrench,
} from 'lucide-react';
import type { PhotoCategory } from '../../types';

interface EvidenceCardProps {
  variant: PhotoCategory;
  badgeLabel?: string;
  timestamp?: string;
  deviceTag?: string;
  compact?: boolean;
  className?: string;
}

const VARIANT_CONFIG: Record<
  PhotoCategory,
  {
    badge: string;
    badgeCls: string;
    bgGlow: string;
    gridTint: string;
  }
> = {
  before: {
    badge: 'Before Repair',
    badgeCls: 'bg-[#5FA1CF]/20 text-[#E5F1F9] border-[#5FA1CF]/45',
    bgGlow: 'from-[#5FA1CF]/20 via-[#193924]/90 to-[#0E2115]',
    gridTint: 'rgba(95, 161, 207, 0.28)',
  },
  damage: {
    badge: 'Damage Logged',
    badgeCls: 'bg-amber-500/20 text-amber-100 border-amber-400/45',
    bgGlow: 'from-amber-500/18 via-[#193924]/90 to-[#0E2115]',
    gridTint: 'rgba(245, 158, 11, 0.26)',
  },
  'in-progress': {
    badge: 'In Progress',
    badgeCls: 'bg-[#5E8647]/35 text-[#E5F1F9] border-[#9AC44B]/40',
    bgGlow: 'from-[#5E8647]/28 via-[#193924]/90 to-[#0E2115]',
    gridTint: 'rgba(154, 196, 75, 0.24)',
  },
  'replaced-part': {
    badge: 'Replaced Part',
    badgeCls: 'bg-[#5FA1CF]/18 text-[#E5F1F9] border-[#E5F1F9]/30',
    bgGlow: 'from-[#5FA1CF]/16 via-[#193924]/92 to-[#0E2115]',
    gridTint: 'rgba(229, 241, 249, 0.18)',
  },
  after: {
    badge: 'After Repair',
    badgeCls: 'bg-[#9AC44B]/22 text-[#E5F1F9] border-[#9AC44B]/50',
    bgGlow: 'from-[#9AC44B]/22 via-[#193924]/90 to-[#0E2115]',
    gridTint: 'rgba(154, 196, 75, 0.28)',
  },
};

export function EvidenceCard({
  variant,
  badgeLabel,
  timestamp,
  deviceTag,
  compact = false,
  className = '',
}: EvidenceCardProps) {
  const cfg = VARIANT_CONFIG[variant];

  return (
    <div
      className={`relative ${
        compact ? 'aspect-[4/3] sm:aspect-video' : 'aspect-video'
      } w-full overflow-hidden rounded-xl border border-[#E5F1F9]/[0.14] bg-gradient-to-br ${cfg.bgGlow} select-none ${className}`}
    >
      {/* Subtle geometric bench grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.2]"
        style={{
          backgroundImage: `linear-gradient(to right, ${cfg.gridTint} 1px, transparent 1px), linear-gradient(to bottom, ${cfg.gridTint} 1px, transparent 1px)`,
          backgroundSize: compact ? '14px 14px' : '22px 22px',
        }}
      />

      {/* Crisp centered SVG / icon composition */}
      <div
        className={`relative z-10 h-full w-full flex items-center justify-center ${
          compact ? 'pt-6 pb-1.5 px-1.5 sm:pt-5 sm:px-2' : 'pt-8 pb-7 px-3'
        }`}
      >
        {variant === 'before' && (
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 88 120"
              className={compact ? 'w-7 h-10' : 'w-11 h-14'}
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="14"
                y="6"
                width="60"
                height="108"
                rx="11"
                className="fill-[#0E2115]/92 stroke-[#5FA1CF]/70"
                strokeWidth="2"
              />
              <rect x="20" y="18" width="48" height="82" rx="4" className="fill-[#193924]/90" />
              <line x1="34" y1="12" x2="54" y2="12" stroke="#E5F1F9" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
              <path
                d="M26 30 L52 62 L40 72 L60 94"
                stroke="#5FA1CF"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {!compact && (
              <Smartphone className="w-3.5 h-3.5 text-[#5FA1CF] absolute -right-5 -bottom-0.5" />
            )}
          </div>
        )}

        {variant === 'damage' && (
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 110 110"
              className={compact ? 'w-9 h-9' : 'w-14 h-14'}
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="22"
                y="10"
                width="66"
                height="90"
                rx="10"
                className="fill-[#0E2115]/92 stroke-amber-400/65"
                strokeWidth="2"
              />
              <path
                d="M36 24 L56 46 L44 58 L70 86 M56 46 L74 38 M44 58 L32 72"
                stroke="#F59E0B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="56" cy="46" r="14" stroke="#F59E0B" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="3 3" />
            </svg>
            <AlertTriangle
              className={`${compact ? 'w-3 h-3 -right-3.5 top-0' : 'w-4 h-4 -right-5 top-0.5'} text-amber-400 absolute`}
            />
          </div>
        )}

        {variant === 'in-progress' && (
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#0E2115]/85 border border-[#9AC44B]/35">
            <Wrench className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#9AC44B]`} />
            <div className="space-y-1">
              <div className={`${compact ? 'w-8 h-1' : 'w-14 h-1.5'} rounded-full bg-[#9AC44B]/80`} />
              <div className={`${compact ? 'w-5 h-1' : 'w-9 h-1.5'} rounded-full bg-[#5E8647]`} />
            </div>
          </div>
        )}

        {variant === 'replaced-part' && (
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#0E2115]/85 border border-[#5FA1CF]/35">
            <Cpu className={`${compact ? 'w-4 h-4' : 'w-6 h-6'} text-[#5FA1CF]`} />
            {!compact && (
              <div className="text-left">
                <p className="font-mono text-[10px] font-semibold text-[#E5F1F9]">OEM MODULE</p>
                <p className="font-mono text-[9px] text-[#E5F1F9]/55">Serial verified</p>
              </div>
            )}
          </div>
        )}

        {variant === 'after' && (
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 88 120"
              className={compact ? 'w-7 h-10' : 'w-11 h-14'}
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="14"
                y="6"
                width="60"
                height="108"
                rx="11"
                className="fill-[#0E2115]/92 stroke-[#9AC44B]/75"
                strokeWidth="2"
              />
              <rect x="20" y="18" width="48" height="82" rx="4" fill="rgba(154,196,75,0.16)" />
              <line x1="34" y1="12" x2="54" y2="12" stroke="#E5F1F9" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
              <path
                d="M33 60 L42 69 L57 50"
                stroke="#9AC44B"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {!compact && (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#9AC44B] absolute -right-5 -bottom-0.5" />
            )}
          </div>
        )}
      </div>

      {/* Overlay badge */}
      <div className={`absolute ${compact ? 'top-1.5 left-1.5' : 'top-3 left-3'} z-20`}>
        <span
          className={`inline-flex items-center gap-1 rounded-full border backdrop-blur-md font-medium ${
            compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]'
          } ${cfg.badgeCls}`}
        >
          {variant === 'after' && <ShieldCheck className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} />}
          <span>{badgeLabel ?? cfg.badge}</span>
        </span>
      </div>

      {/* Bottom metadata overlay */}
      {(timestamp || deviceTag) && !compact && (
        <div className="absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 text-[10px] font-mono text-[#E5F1F9]/85">
          <span className="truncate">{deviceTag ?? ''}</span>
          {timestamp && (
            <span className="px-1.5 py-0.5 rounded bg-[#0E2115]/80 border border-[#E5F1F9]/[0.14] shrink-0 tabular-nums">
              {timestamp}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
