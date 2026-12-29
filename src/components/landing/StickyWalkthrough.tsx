import { AnimatePresence, motion, useInView } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  IndianRupee,
  Lock,
  ReceiptIndianRupee,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EvidenceCard } from '../ui/EvidenceCard';
import { FadeInBlur, TiltStage } from '../ui/MotionPrimitives';

interface WalkthroughStep {
  id: number;
  num: string;
  tag: string;
  title: string;
  subtitle: string;
  description: string;
  accent: string;
  icon: typeof ClipboardCheck;
}

const STEPS: WalkthroughStep[] = [
  {
    id: 0,
    num: '01',
    tag: 'Counter Intake',
    title: 'Intake in under 3 minutes',
    subtitle: 'Zero paper cards. Zero device PINs.',
    description:
      'Capture customer phone, IMEI/serial, pre-existing scratches, and received accessories. Collision-free RP-2026-XXXX job IDs generate automatically inside your tenant workspace.',
    accent: '#5FA1CF',
    icon: ClipboardCheck,
  },
  {
    id: 1,
    num: '02',
    tag: 'Bench Evidence',
    title: 'Locked Evidence Vault',
    subtitle: 'Before, damage & after proof.',
    description:
      'Upload timestamped condition cards across intake, internal faults, replaced OEM parts, and final QC. Control which cards appear on the customer tracking link.',
    accent: '#9AC44B',
    icon: Camera,
  },
  {
    id: 2,
    num: '03',
    tag: 'Client Sign-Off',
    title: 'Customer Approval Link',
    subtitle: 'GST-ready itemized ₹ quotes.',
    description:
      'Share one crisp mobile link showing parts, labor, and 18% GST. Customers tap Approve or Reject with an immutable timestamp before bench work begins.',
    accent: '#5FA1CF',
    icon: FileCheck2,
  },
  {
    id: 3,
    num: '04',
    tag: 'Handover & Trust',
    title: 'Digital Receipt & Warranty',
    subtitle: 'UPI ledger & active certificate.',
    description:
      'Log partial or final UPI, Cash, Card, or Bank payments with UTR references. Issue print-ready receipts and digital warranty certificates with clear coverage dates.',
    accent: '#9AC44B',
    icon: ReceiptIndianRupee,
  },
];

function StageVisual({ activeIndex }: { activeIndex: number }) {
  return (
    <TiltStage maxTilt={7} className="w-full">
      <div className="relative rounded-2xl bg-[#0B1B11]/85 backdrop-blur-2xl border border-white/15 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.82),0_0_0_1px_rgba(154,196,75,0.12)] overflow-hidden min-h-[370px] sm:min-h-[410px] flex flex-col">
        {/* Specular Light River top hairline */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#5FA1CF] via-[#7CC089] to-[#9AC44B]"
        />
        {/* Subtle internal grain */}
        <div aria-hidden="true" className="bg-river-grain absolute inset-0" />

        {/* Stage header bar */}
        <div className="relative z-10 px-5 py-3.5 border-b border-white/10 bg-[#08140D]/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5E8647]/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#5FA1CF]/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#9AC44B]/80" />
            <span className="ml-2 font-mono text-[11px] text-[#E5F1F9]/60">
              stage / {STEPS[activeIndex].num} — {STEPS[activeIndex].tag.toLowerCase()}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {STEPS.map((s) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s.id === activeIndex
                    ? 'w-6 bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B]'
                    : 'w-1.5 bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Swapping 3D card body */}
        <div className="relative z-10 flex-1 p-5 sm:p-6 flex flex-col justify-center">
          <AnimatePresence mode="wait">
            {activeIndex === 0 && (
              <motion.div
                key="intake"
                initial={{ opacity: 0, y: 18, rotateX: -6, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -14, rotateX: 6, filter: 'blur(6px)' }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[#5FA1CF]">AUTO-GENERATED ID</p>
                    <h4 className="font-display text-xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
                      RP-2026-0042
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#5FA1CF]/15 text-[#E5F1F9] border border-[#5FA1CF]/40">
                    <Lock className="w-3 h-3 text-[#9AC44B]" />
                    Zero PIN Policy
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#193924]/50 border border-white/10 p-3">
                    <p className="text-[#E5F1F9]/55 uppercase tracking-wider text-[10px]">Customer</p>
                    <p className="font-semibold text-[#F8FCFF] mt-1">Ananya Deshmukh</p>
                    <p className="font-mono text-[#E5F1F9]/65 mt-0.5">+91 98204 11234</p>
                  </div>
                  <div className="rounded-xl bg-[#193924]/50 border border-white/10 p-3">
                    <p className="text-[#E5F1F9]/55 uppercase tracking-wider text-[10px]">Device</p>
                    <p className="font-semibold text-[#F8FCFF] mt-1">iPhone 15 Pro Max</p>
                    <p className="font-mono text-[#E5F1F9]/65 mt-0.5">IMEI •••• 0123</p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#193924]/40 border border-white/10 p-3 space-y-2 text-xs">
                  <p className="text-[#E5F1F9]/55 uppercase tracking-wider text-[10px]">
                    Accessories & Condition Logged
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {['SIM Tray', 'Protective Case', 'Top-Right Scuff', 'OLED Crack'].map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#0B1B11]/80 border border-white/12 text-[#E5F1F9]/85"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeIndex === 1 && (
              <motion.div
                key="evidence"
                initial={{ opacity: 0, y: 18, rotateX: -6, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -14, rotateX: 6, filter: 'blur(6px)' }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs text-[#9AC44B]">IMMUTABLE TIMELINE</p>
                    <h4 className="font-display text-xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
                      4 Evidence Cards Locked
                    </h4>
                  </div>
                  <ShieldCheck className="w-6 h-6 text-[#9AC44B]" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <EvidenceCard variant="before" badgeLabel="Before Repair" deviceTag="Intake front glass" compact />
                  <EvidenceCard variant="damage" badgeLabel="Damage Logged" deviceTag="Display crack" compact />
                  <EvidenceCard variant="replaced-part" badgeLabel="OEM Part" deviceTag="New OLED panel" compact />
                  <EvidenceCard variant="after" badgeLabel="After Repair" deviceTag="QC passed" compact />
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#E5F1F9]/70 px-1">
                  <span>Customer-visible toggle enabled</span>
                  <span className="font-mono text-[#9AC44B]">SHA-verified timestamp</span>
                </div>
              </motion.div>
            )}

            {activeIndex === 2 && (
              <motion.div
                key="approval"
                initial={{ opacity: 0, y: 18, rotateX: -6, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -14, rotateX: 6, filter: 'blur(6px)' }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-[#5FA1CF]">TRACKING LINK QUOTE</p>
                    <h4 className="font-display text-xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
                      Itemized ₹ Estimate
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-500/18 text-amber-200 border border-amber-400/45">
                    Awaiting Approval
                  </span>
                </div>

                <div className="rounded-xl bg-[#193924]/50 border border-white/10 divide-y divide-white/[0.08] text-xs">
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-[#E5F1F9]/85">OEM OLED Display Assembly</span>
                    <span className="font-mono text-[#F8FCFF] tabular-nums">₹11,400</span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-[#E5F1F9]/85">Calibration & Installation Labor</span>
                    <span className="font-mono text-[#F8FCFF] tabular-nums">₹1,227</span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-[#E5F1F9]/65">GST (18%)</span>
                    <span className="font-mono text-[#E5F1F9]/85 tabular-nums">₹2,273</span>
                  </div>
                  <div className="flex justify-between px-3.5 py-3 bg-[#0B1B11]/60 font-semibold text-sm">
                    <span className="text-[#F8FCFF]">Total Approved Scope</span>
                    <span className="font-mono text-[#9AC44B] tabular-nums">₹14,900</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="rounded-xl bg-[#9AC44B] text-[#0B1B11] text-xs font-bold py-2.5 text-center shadow-[0_0_24px_rgba(154,196,75,0.35)]">
                    ✓ Approve Estimate
                  </div>
                  <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 text-rose-200 text-xs font-semibold py-2.5 text-center">
                    Request Callback
                  </div>
                </div>
              </motion.div>
            )}

            {activeIndex === 3 && (
              <motion.div
                key="receipt"
                initial={{ opacity: 0, y: 18, rotateX: -6, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -14, rotateX: 6, filter: 'blur(6px)' }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-[#9AC44B]">SETTLED & ISSUED</p>
                    <h4 className="font-display text-xl font-bold text-[#F8FCFF] tracking-tight mt-0.5">
                      Receipt & Warranty
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#9AC44B] text-[#0B1B11]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    PAID
                  </span>
                </div>

                <div className="rounded-xl bg-[#193924]/55 border border-[#9AC44B]/30 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/60 flex items-center gap-1">
                      <IndianRupee className="w-3 h-3 text-[#9AC44B]" />
                      UPI Settlement Logged
                    </p>
                    <p className="font-mono text-2xl font-bold text-[#F8FCFF] tabular-nums mt-1">
                      ₹14,900
                    </p>
                    <p className="font-mono text-[11px] text-[#E5F1F9]/55 mt-0.5">
                      UTR 436019284412 · Print-ready
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#9AC44B]/18 border border-[#9AC44B]/40 flex items-center justify-center">
                    <ReceiptIndianRupee className="w-6 h-6 text-[#9AC44B]" />
                  </div>
                </div>

                <div className="rounded-xl bg-gradient-to-br from-[#5FA1CF]/14 to-[#193924]/60 border border-[#5FA1CF]/35 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F8FCFF] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#5FA1CF]" />
                      Warranty Certificate
                    </span>
                    <span className="font-mono text-[11px] text-[#9AC44B] font-semibold">
                      90 DAYS ACTIVE
                    </span>
                  </div>
                  <p className="font-mono text-sm text-[#E5F1F9]">RPW-2026-0042</p>
                  <p className="text-[11px] text-[#E5F1F9]/68">
                    Parts & installation labor covered. Excludes liquid spills and physical impact.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </TiltStage>
  );
}

function StepRow({
  step,
  active,
  onActivate,
}: {
  step: WalkthroughStep;
  active: boolean;
  onActivate: (id: number) => void;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const inView = useInView(ref, { margin: '-42% 0px -42% 0px' });

  useEffect(() => {
    if (inView) {
      onActivate(step.id);
    }
  }, [inView, onActivate, step.id]);

  const Icon = step.icon;

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onActivate(step.id)}
      className={`w-full text-left rounded-2xl border p-5 sm:p-6 transition-all duration-300 cursor-pointer relative overflow-hidden ${
        active
          ? 'bg-[#193924]/68 border-[#9AC44B]/45 shadow-[0_20px_50px_-24px_rgba(154,196,75,0.28)]'
          : 'bg-[#0B1B11]/45 border-white/10 hover:border-white/20 opacity-75 hover:opacity-100'
      }`}
    >
      {active && (
        <motion.div
          layoutId="stickyStepBeam"
          className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[#5FA1CF] to-[#9AC44B]"
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        />
      )}
      <div className="flex items-start gap-4">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
            active
              ? 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#9AC44B]'
              : 'bg-white/[0.04] border-white/10 text-[#E5F1F9]/60'
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold text-[#5FA1CF]">
              STEP {step.num}
            </span>
            <span className="text-[11px] text-[#E5F1F9]/50">·</span>
            <span className="text-[11px] font-medium text-[#E5F1F9]/65">{step.tag}</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-[#F8FCFF] tracking-tight mt-1">
            {step.title}
          </h3>
          <p className="text-xs font-medium text-[#9AC44B] mt-0.5">{step.subtitle}</p>
          <p className="text-sm text-[#E5F1F9]/72 leading-relaxed mt-2">{step.description}</p>
        </div>
      </div>
    </button>
  );
}

export function StickyWalkthrough() {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <section
      id="workflow"
      className="relative py-20 sm:py-28 border-t border-white/[0.08]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <FadeInBlur className="max-w-2xl mb-12 sm:mb-16">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#5FA1CF] mb-3">
            Interactive Walkthrough
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#F8FCFF] leading-tight">
            From counter drop-off to digital warranty in four clean steps.
          </h2>
          <p className="text-sm sm:text-base text-[#E5F1F9]/72 mt-3 leading-relaxed">
            Scroll through or tap any step to preview the exact timestamped workflow your team and customers experience.
          </p>
        </FadeInBlur>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Scroll-highlighted steps */}
          <div className="lg:col-span-5 space-y-4">
            {STEPS.map((step) => (
              <StepRow
                key={step.id}
                step={step}
                active={activeIndex === step.id}
                onActivate={setActiveIndex}
              />
            ))}
          </div>

          {/* Right: Sticky 3D preview stage (first on mobile for instant interactive feedback) */}
          <div className="order-first lg:order-last lg:col-span-7 lg:sticky lg:top-28">
            <StageVisual activeIndex={activeIndex} />
          </div>
        </div>
      </div>
    </section>
  );
}
