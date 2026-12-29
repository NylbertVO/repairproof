import { useId } from 'react';

interface RepairProofLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-7 h-7', svg: 28, text: 'text-base' },
  md: { box: 'w-9 h-9', svg: 36, text: 'text-[19px]' },
  lg: { box: 'w-11 h-11', svg: 44, text: 'text-2xl' },
};

/**
 * Signature RepairProof brand mark:
 * A precision-faceted Deep Pine shield with a flowing River Blue → Lime Meadow
 * verification ribbon representing tamper-proof repair records.
 */
export function RepairProofLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: RepairProofLogoProps) {
  const uid = useId().replace(/:/g, '');
  const s = SIZE_MAP[size];
  const shieldGrad = `rp-shield-${uid}`;
  const accentGrad = `rp-accent-${uid}`;
  const bgGrad = `rp-bg-${uid}`;
  const shineGrad = `rp-shine-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group ${className}`}>
      <span
        className={`relative ${s.box} rounded-xl shrink-0 flex items-center justify-center shadow-[0_0_24px_rgba(95,161,207,0.28),0_0_12px_rgba(154,196,75,0.2)] transition-transform duration-300 group-hover:scale-[1.06]`}
      >
        <svg
          width={s.svg}
          height={s.svg}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id={bgGrad} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#193924" />
              <stop offset="55%" stopColor="#0E2115" />
              <stop offset="100%" stopColor="#132F26" />
            </linearGradient>
            <linearGradient id={shieldGrad} x1="7" y1="5" x2="33" y2="35" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5FA1CF" />
              <stop offset="52%" stopColor="#5E8647" />
              <stop offset="100%" stopColor="#9AC44B" />
            </linearGradient>
            <linearGradient id={accentGrad} x1="11" y1="26" x2="30" y2="12" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5FA1CF" />
              <stop offset="55%" stopColor="#B8E074" />
              <stop offset="100%" stopColor="#9AC44B" />
            </linearGradient>
            <linearGradient id={shineGrad} x1="0" y1="0" x2="40" y2="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E5F1F9" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#E5F1F9" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Outer rounded square tile */}
          <rect
            x="0.75"
            y="0.75"
            width="38.5"
            height="38.5"
            rx="10.5"
            fill={`url(#${bgGrad})`}
            stroke="rgba(229,241,249,0.22)"
            strokeWidth="1.2"
          />

          {/* Subtle top specular glass sheen */}
          <path
            d="M11.25 1.35H28.75C34.22 1.35 38.65 5.78 38.65 11.25V13.5C29.5 18 11 18 1.35 13.5V11.25C1.35 5.78 5.78 1.35 11.25 1.35Z"
            fill={`url(#${shineGrad})`}
          />

          {/* Faceted inner shield silhouette */}
          <path
            d="M20 6.2L30.8 10.6V19.6C30.8 26.6 26.1 31.8 20 34.1C13.9 31.8 9.2 26.6 9.2 19.6V10.6L20 6.2Z"
            fill="#0E2115"
            fillOpacity="0.88"
            stroke={`url(#${shieldGrad})`}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />

          {/* Internal subtle shield center facet */}
          <path
            d="M20 7.5V32.7C14.8 30.6 10.6 25.9 10.6 19.6V11.5L20 7.5Z"
            fill="#5FA1CF"
            fillOpacity="0.08"
          />

          {/* Flowing Light River check / proof wave ribbon */}
          <path
            d="M13.8 20.5L18.1 24.7L27.2 14.8"
            stroke={`url(#${accentGrad})`}
            strokeWidth="2.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Crisp luminous apex verification dot */}
          <circle cx="20" cy="11.2" r="1.4" fill="#E5F1F9" fillOpacity="0.9" />
        </svg>
      </span>

      {showWordmark && (
        <span className={`font-display ${s.text} font-bold tracking-[-0.03em] leading-none`}>
          <span className="text-[#F8FCFF]">Repair</span>
          <span className="bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B] bg-clip-text text-transparent">
            Proof
          </span>
        </span>
      )}
    </span>
  );
}
