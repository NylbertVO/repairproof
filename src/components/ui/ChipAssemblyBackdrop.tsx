import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

/**
 * Scroll-driven 3D silicon processor assembly backdrop built purely with
 * GPU-composited CSS 3D layers, inline SVGs, and Framer Motion useScroll/useTransform.
 *
 * Scroll choreography:
 * - Top of page (0.00 → 0.14): Exploded floating stack
 * - Mid-scroll (0.32 → 0.55): Assembled & locked unified core (Lime Meadow power glow peaks)
 * - Deep scroll (0.72 → 1.00): Disassembled outward again into diagnostic layers
 */
export function ChipAssemblyBackdrop() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 24,
    restDelta: 0.001,
  });

  // Exploded Z-axis spacing curve: open -> locked -> open
  const pinLayerZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [-125, -92, -16, -12, -108, -148]);
  const substrateZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [-62, -46, -6, -4, -52, -74]);
  const traceLayerZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [-10, -4, 1, 2, -6, -14]);
  const smdLayerZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [38, 28, 5, 6, 36, 56]);
  const dieLayerZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [86, 64, 11, 13, 82, 118]);
  const spreaderZ = useTransform(smoothProgress, [0, 0.14, 0.34, 0.54, 0.74, 1], [148, 112, 18, 21, 134, 186]);

  // Subtle orbital rotation across scroll for genuine 3D depth
  const stageRotateX = useTransform(smoothProgress, [0, 0.45, 1], [58, 52, 61]);
  const stageRotateZ = useTransform(smoothProgress, [0, 0.45, 1], [-38, -28, -46]);
  const stageScale = useTransform(smoothProgress, [0, 0.44, 1], [0.92, 1.04, 0.9]);
  const stageOpacity = useTransform(smoothProgress, [0, 0.1, 0.44, 0.85, 1], [0.22, 0.34, 0.48, 0.34, 0.24]);
  const coreGlowOpacity = useTransform(smoothProgress, [0, 0.24, 0.44, 0.65, 1], [0.35, 0.5, 0.95, 0.5, 0.3]);

  const pinOffsets = Array.from({ length: 7 }, (_, i) => i);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden flex items-center justify-center"
    >
      {/* Subtle atmospheric radial pine/river wash so the chip blends behind text */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 58% at 50% 48%, rgba(25,57,36,0.38) 0%, rgba(11,27,17,0.12) 55%, rgba(11,27,17,0.72) 100%)',
        }}
      />

      {/* Film grain overlay to match Light River texture */}
      <div className="bg-river-grain absolute inset-0 opacity-60" />

      {/* 3D Isometric Stage */}
      <motion.div
        style={{
          opacity: prefersReducedMotion ? 0.24 : stageOpacity,
          scale: prefersReducedMotion ? 0.9 : stageScale,
        }}
        className="relative w-[300px] h-[300px] sm:w-[440px] sm:h-[440px] lg:w-[540px] lg:h-[540px] [perspective:1600px]"
      >
        <motion.div
          style={{
            rotateX: prefersReducedMotion ? 56 : stageRotateX,
            rotateZ: prefersReducedMotion ? -34 : stageRotateZ,
            transformStyle: 'preserve-3d',
          }}
          className="relative w-full h-full will-change-transform"
        >
          {/* LAYER 1: Corner BGA / PGA Contact Pin Array */}
          <motion.div
            style={{
              z: prefersReducedMotion ? -20 : pinLayerZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[10%] rounded-[22px] bg-[#0B1B11]/65 border border-[#5E8647]/45 shadow-[0_30px_70px_rgba(0,0,0,0.65)]"
          >
            <svg viewBox="0 0 240 240" className="w-full h-full opacity-90">
              {pinOffsets.map((row) =>
                pinOffsets.map((col) => {
                  const isInner = row >= 2 && row <= 4 && col >= 2 && col <= 4;
                  if (isInner) return null;
                  const cx = 24 + col * 32;
                  const cy = 24 + row * 32;
                  return (
                    <g key={`${row}-${col}`}>
                      <circle cx={cx} cy={cy} r="5.2" fill="#0B1B11" stroke="#5E8647" strokeWidth="1.2" />
                      <circle cx={cx} cy={cy} r="2.6" fill="#9AC44B" fillOpacity="0.68" />
                    </g>
                  );
                })
              )}
              <rect
                x="78"
                y="78"
                width="84"
                height="84"
                rx="10"
                fill="rgba(25,57,36,0.55)"
                stroke="#5FA1CF"
                strokeOpacity="0.35"
                strokeDasharray="4 4"
              />
            </svg>
          </motion.div>

          {/* LAYER 2: PCB Substrate Base with Mist Ice Silkscreen Labels */}
          <motion.div
            style={{
              z: prefersReducedMotion ? -6 : substrateZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[8%] rounded-[26px] bg-gradient-to-br from-[#193924]/92 via-[#0F2617]/95 to-[#0B1B11]/95 border border-[#E5F1F9]/22 shadow-[0_24px_60px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(229,241,249,0.2)]"
          >
            <svg viewBox="0 0 320 320" className="w-full h-full">
              {/* Outer beveled frame */}
              <rect
                x="10"
                y="10"
                width="300"
                height="300"
                rx="22"
                fill="none"
                stroke="#5E8647"
                strokeOpacity="0.5"
                strokeWidth="1.5"
              />
              {/* Mounting notches */}
              <circle cx="28" cy="28" r="5" fill="#0B1B11" stroke="#E5F1F9" strokeOpacity="0.35" />
              <circle cx="292" cy="28" r="5" fill="#0B1B11" stroke="#E5F1F9" strokeOpacity="0.35" />
              <circle cx="28" cy="292" r="5" fill="#0B1B11" stroke="#E5F1F9" strokeOpacity="0.35" />
              <circle cx="292" cy="292" r="5" fill="#0B1B11" stroke="#E5F1F9" strokeOpacity="0.35" />

              {/* Pin-1 orientation triangle */}
              <polygon points="34,54 44,44 34,44" fill="#9AC44B" fillOpacity="0.9" />

              {/* Mist Ice Silkscreen markings */}
              <text
                x="50"
                y="49"
                fill="#E5F1F9"
                fillOpacity="0.72"
                fontSize="9"
                fontFamily="monospace"
                letterSpacing="1.6"
              >
                PIN-1 // RP-SILICON
              </text>
              <text
                x="28"
                y="274"
                fill="#E5F1F9"
                fillOpacity="0.58"
                fontSize="8"
                fontFamily="monospace"
                letterSpacing="1.4"
              >
                LPDDR5 · NPU-CORE
              </text>
              <text
                x="212"
                y="274"
                fill="#5FA1CF"
                fillOpacity="0.75"
                fontSize="8"
                fontFamily="monospace"
                letterSpacing="1.2"
              >
                REV 2026.3
              </text>
            </svg>
          </motion.div>

          {/* LAYER 3: Forest Moss & River Blue Copper Trace Lines */}
          <motion.div
            style={{
              z: prefersReducedMotion ? 2 : traceLayerZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[11%] rounded-[22px] border border-[#5FA1CF]/22"
          >
            <svg viewBox="0 0 300 300" className="w-full h-full">
              <g strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {/* River Blue high-speed differential buses */}
                <path d="M150 96 L150 24 L132 14" stroke="#5FA1CF" strokeOpacity="0.82" />
                <path d="M164 96 L164 34 L182 18" stroke="#5FA1CF" strokeOpacity="0.68" />
                <path d="M136 96 L136 44 L112 22" stroke="#5FA1CF" strokeOpacity="0.6" />
                <path d="M150 204 L150 276 L168 286" stroke="#5FA1CF" strokeOpacity="0.82" />
                <path d="M136 204 L136 268 L118 284" stroke="#5FA1CF" strokeOpacity="0.68" />
                <path d="M164 204 L164 256 L186 278" stroke="#5FA1CF" strokeOpacity="0.6" />

                {/* Forest Moss / Lime Meadow power rails */}
                <path d="M96 138 L46 138 L22 114" stroke="#5E8647" strokeOpacity="0.9" />
                <path d="M96 150 L28 150" stroke="#9AC44B" strokeOpacity="0.72" />
                <path d="M96 162 L46 162 L22 186" stroke="#5E8647" strokeOpacity="0.9" />
                <path d="M204 138 L254 138 L278 114" stroke="#5E8647" strokeOpacity="0.9" />
                <path d="M204 150 L272 150" stroke="#9AC44B" strokeOpacity="0.72" />
                <path d="M204 162 L254 162 L278 186" stroke="#5E8647" strokeOpacity="0.9" />

                {/* Diagonal signal fan-outs */}
                <path d="M96 106 L52 62 L28 62" stroke="#5FA1CF" strokeOpacity="0.55" />
                <path d="M204 106 L248 62 L272 62" stroke="#9AC44B" strokeOpacity="0.5" />
                <path d="M96 194 L52 238 L28 238" stroke="#9AC44B" strokeOpacity="0.5" />
                <path d="M204 194 L248 238 L272 238" stroke="#5FA1CF" strokeOpacity="0.55" />
              </g>
              {/* Micro via rings */}
              {[
                [132, 14],
                [182, 18],
                [168, 286],
                [118, 284],
                [28, 150],
                [272, 150],
                [28, 62],
                [272, 238],
              ].map(([cx, cy], idx) => (
                <circle key={idx} cx={cx} cy={cy} r="3.4" fill="#0E2115" stroke="#9AC44B" strokeWidth="1.2" />
              ))}
            </svg>
          </motion.div>

          {/* LAYER 4: SMD Capacitor & Resistor Perimeter Ring */}
          <motion.div
            style={{
              z: prefersReducedMotion ? 7 : smdLayerZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[17%] rounded-[20px] border border-[#E5F1F9]/14"
          >
            <svg viewBox="0 0 260 260" className="w-full h-full">
              {/* Top & Bottom SMD banks */}
              {[42, 68, 94, 120, 146, 172, 198].map((x) => (
                <g key={`tb-${x}`}>
                  <rect x={x} y="14" width="16" height="8" rx="2" fill="#193924" stroke="#E5F1F9" strokeOpacity="0.48" strokeWidth="0.9" />
                  <rect x={x} y="14" width="4" height="8" rx="1" fill="#9AC44B" fillOpacity="0.72" />
                  <rect x={x + 12} y="14" width="4" height="8" rx="1" fill="#5FA1CF" fillOpacity="0.72" />

                  <rect x={x} y="238" width="16" height="8" rx="2" fill="#193924" stroke="#E5F1F9" strokeOpacity="0.48" strokeWidth="0.9" />
                  <rect x={x} y="238" width="4" height="8" rx="1" fill="#5FA1CF" fillOpacity="0.72" />
                  <rect x={x + 12} y="238" width="4" height="8" rx="1" fill="#9AC44B" fillOpacity="0.72" />
                </g>
              ))}
              {/* Left & Right SMD banks */}
              {[48, 76, 104, 132, 160, 188].map((y) => (
                <g key={`lr-${y}`}>
                  <rect x="14" y={y} width="8" height="16" rx="2" fill="#193924" stroke="#E5F1F9" strokeOpacity="0.45" strokeWidth="0.9" />
                  <rect x="14" y={y} width="8" height="4" rx="1" fill="#9AC44B" fillOpacity="0.65" />
                  <rect x="238" y={y} width="8" height="16" rx="2" fill="#193924" stroke="#E5F1F9" strokeOpacity="0.45" strokeWidth="0.9" />
                  <rect x="238" y={y + 12} width="8" height="4" rx="1" fill="#5FA1CF" fillOpacity="0.65" />
                </g>
              ))}
            </svg>
          </motion.div>

          {/* LAYER 5: Active Silicon Die Core (#9AC44B Lime Meadow power glow) */}
          <motion.div
            style={{
              z: prefersReducedMotion ? 12 : dieLayerZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[28%] rounded-[18px] bg-gradient-to-br from-[#0F2417] via-[#193924] to-[#0B1B11] border border-[#9AC44B]/65 shadow-[0_0_55px_rgba(154,196,75,0.42),inset_0_0_24px_rgba(95,161,207,0.3)] overflow-hidden"
          >
            <motion.div
              style={{ opacity: prefersReducedMotion ? 0.45 : coreGlowOpacity }}
              className="absolute inset-0"
              aria-hidden="true"
            >
              <div
                className="w-full h-full"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(154,196,75,0.45) 0%, rgba(95,161,207,0.22) 48%, transparent 76%)',
                }}
              />
            </motion.div>
            <svg viewBox="0 0 180 180" className="relative w-full h-full">
              {/* Die core quadrants */}
              <rect x="20" y="20" width="64" height="64" rx="6" fill="#0B1B11" fillOpacity="0.72" stroke="#5FA1CF" strokeOpacity="0.55" />
              <rect x="96" y="20" width="64" height="64" rx="6" fill="#0B1B11" fillOpacity="0.72" stroke="#9AC44B" strokeOpacity="0.65" />
              <rect x="20" y="96" width="64" height="64" rx="6" fill="#0B1B11" fillOpacity="0.72" stroke="#9AC44B" strokeOpacity="0.65" />
              <rect x="96" y="96" width="64" height="64" rx="6" fill="#0B1B11" fillOpacity="0.72" stroke="#5FA1CF" strokeOpacity="0.55" />

              {/* Center clock nexus */}
              <rect x="74" y="74" width="32" height="32" rx="6" fill="#9AC44B" fillOpacity="0.22" stroke="#9AC44B" strokeWidth="1.5" />
              <circle cx="90" cy="90" r="6" fill="#9AC44B" />
              <circle cx="90" cy="90" r="11" fill="none" stroke="#E5F1F9" strokeOpacity="0.65" strokeDasharray="3 3" />

              {/* Quadrant micro-grid */}
              <path d="M32 40 H72 M32 52 H72 M32 64 H72 M108 40 H148 M108 52 H148 M108 64 H148" stroke="#5FA1CF" strokeOpacity="0.38" strokeWidth="1" />
              <path d="M32 116 H72 M32 128 H72 M32 140 H72 M108 116 H148 M108 128 H148 M108 140 H148" stroke="#9AC44B" strokeOpacity="0.38" strokeWidth="1" />
            </svg>
          </motion.div>

          {/* LAYER 6: Brushed IHS Thermal Spreader & Heatsink Fins */}
          <motion.div
            style={{
              z: prefersReducedMotion ? 19 : spreaderZ,
              transformStyle: 'preserve-3d',
            }}
            className="absolute inset-[20%] rounded-[24px] bg-gradient-to-br from-[#E5F1F9]/14 via-[#193924]/50 to-[#5FA1CF]/14 backdrop-blur-[2px] border border-[#E5F1F9]/34 shadow-[0_32px_70px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(229,241,249,0.48)]"
          >
            <svg viewBox="0 0 240 240" className="w-full h-full">
              {/* Machined thermal spreader border */}
              <rect x="14" y="14" width="212" height="212" rx="18" fill="none" stroke="#E5F1F9" strokeOpacity="0.28" strokeWidth="1.2" />

              {/* Heatsink fin slots */}
              {[38, 58, 78, 162, 182, 202].map((y) => (
                <rect
                  key={y}
                  x="30"
                  y={y - 3}
                  width="180"
                  height="6"
                  rx="3"
                  fill="#0B1B11"
                  fillOpacity="0.45"
                  stroke="#5FA1CF"
                  strokeOpacity="0.28"
                  strokeWidth="0.8"
                />
              ))}

              {/* Center laser-etched emblem */}
              <rect
                x="76"
                y="96"
                width="88"
                height="48"
                rx="10"
                fill="rgba(14,33,21,0.52)"
                stroke="#E5F1F9"
                strokeOpacity="0.42"
              />
              <text
                x="120"
                y="118"
                textAnchor="middle"
                fill="#E5F1F9"
                fillOpacity="0.9"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="700"
                letterSpacing="2.2"
              >
                RP-CORE
              </text>
              <text
                x="120"
                y="133"
                textAnchor="middle"
                fill="#9AC44B"
                fillOpacity="0.9"
                fontSize="7.5"
                fontFamily="monospace"
                letterSpacing="1.8"
              >
                LOGIC · OLED
              </text>
            </svg>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}
