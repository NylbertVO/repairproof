import {
  motion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Lock,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { StickyWalkthrough } from '../components/landing/StickyWalkthrough';
import { EvidenceCard } from '../components/ui/EvidenceCard';
import { useAuth } from '../contexts/AuthContext';
import {
  AnimatedCounter,
  AuroraBackdrop,
  FadeInBlur,
  MagneticWrap,
  ScrollProgressBeam,
  SpotlightCard,
  StaggerContainer,
  StaggerItem,
  TiltStage,
} from '../components/ui/MotionPrimitives';
import { ChipAssemblyBackdrop } from '../components/ui/ChipAssemblyBackdrop';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';

const REPAIR_VERTICALS = [
  'iPhone & OLED Displays',
  'Samsung Galaxy',
  'OnePlus & Pixel',
  'MacBook Logic Boards',
  'ThinkPad & Dell XPS',
  'HP Spectre',
  'ASUS ROG Thermals',
  'Batteries & Charging Ports',
  'Laptop Hinges & Fans',
];

function HeroShowcase3D() {
  const heroWrapRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroWrapRef,
    offset: ['start start', 'end start'],
  });

  const cardTopRightY = useTransform(scrollYProgress, [0, 1], [0, -56]);
  const cardBottomLeftY = useTransform(scrollYProgress, [0, 1], [0, -34]);
  const cardBottomRightY = useTransform(scrollYProgress, [0, 1], [0, -72]);

  return (
    <div
      ref={heroWrapRef}
      className="relative w-full max-w-[610px] mx-auto lg:ml-auto lg:mr-0 pt-16 pb-20 sm:pt-20 sm:pb-24 px-2 sm:px-6"
    >
      {/* Focused River Blue + Lime Meadow ambient halo behind 3D stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[40px] blur-3xl opacity-80"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(95,161,207,0.26) 0%, rgba(154,196,75,0.2) 45%, transparent 74%)',
        }}
      />

      <TiltStage maxTilt={8}>
        {/* Main Frosted Pine Glass Workspace Card */}
        <motion.div
          initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.78, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="relative rounded-2xl bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] shadow-[0_36px_90px_-24px_rgba(0,0,0,0.8),0_0_0_1px_rgba(154,196,75,0.14)] overflow-hidden"
          style={{ transform: 'translateZ(0px)' }}
        >
          {/* Specular Light River top hairline */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5FA1CF]/75 to-[#9AC44B]/70"
          />

          {/* Window chrome */}
          <div className="px-4 py-3 border-b border-[#E5F1F9]/[0.12] bg-[#0B1B11]/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5E8647]/65" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#5FA1CF]/55" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#9AC44B]/65" />
              <span className="ml-2 font-mono text-[11px] text-[#E5F1F9]/55 truncate">
                <span className="hidden sm:inline">workspace / </span>RP-2026-0042
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-500/18 text-amber-200 border border-amber-400/45 whitespace-nowrap shrink-0">
              <Clock className="w-3 h-3" />
              Awaiting Approval
            </span>
          </div>

          {/* Card interior */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-[#5FA1CF] tabular-nums">
                  RP-2026-0042
                </p>
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#F8FCFF] tracking-tight mt-0.5">
                  iPhone 15 Pro Max
                </h3>
                <p className="text-xs text-[#E5F1F9]/70 mt-0.5">
                  OLED Display &amp; True Tone · Zero PIN stored
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] text-[#E5F1F9]/52">Estimate Total</p>
                <p className="font-mono text-lg sm:text-xl font-semibold text-[#F8FCFF] tabular-nums">
                  ₹14,900
                </p>
              </div>
            </div>

            {/* Customer approval progress bar */}
            <div className="p-3 rounded-xl bg-[#193924]/55 border border-[#E5F1F9]/[0.12] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#E5F1F9]/75 font-medium">Customer Approval Progress</span>
                <span className="font-mono text-[#9AC44B] tabular-nums">Stage 3 of 4</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E5F1F9]/[0.12] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 0.72 }}
                  transition={{ duration: 1.0, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#5FA1CF] via-[#7CC089] to-[#9AC44B]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div>
                  <p className="text-[#E5F1F9]/52">Parts</p>
                  <p className="font-mono text-[#F8FCFF] tabular-nums">₹11,400</p>
                </div>
                <div>
                  <p className="text-[#E5F1F9]/52">Labor</p>
                  <p className="font-mono text-[#F8FCFF] tabular-nums">₹1,227</p>
                </div>
                <div>
                  <p className="text-[#E5F1F9]/52">GST (18%)</p>
                  <p className="font-mono text-[#F8FCFF] tabular-nums">₹2,273</p>
                </div>
              </div>
            </div>

            {/* Evidence Thumbnails */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-2">
                <span className="text-[#E5F1F9]/78 font-medium inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#5FA1CF]" />
                  Evidence Vault (4 Locked)
                </span>
                <span className="font-mono text-[#E5F1F9]/52 tabular-nums">11:42 AM IST</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <EvidenceCard variant="before" badgeLabel="Before" compact />
                <EvidenceCard variant="damage" badgeLabel="Damage" compact />
                <EvidenceCard variant="after" badgeLabel="After" compact />
              </div>
            </div>

            {/* Technician footer */}
            <div className="pt-3 border-t border-[#E5F1F9]/[0.12] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5FA1CF] to-[#9AC44B] flex items-center justify-center text-[11px] font-bold text-[#0E2115] shrink-0 ring-2 ring-[#0E2115]">
                  AM
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F8FCFF] truncate">Aarav Mehta</p>
                  <p className="text-[11px] text-[#E5F1F9]/55 truncate">Lead Display Technician</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#193924]/70 border border-[#9AC44B]/35 text-[11px] text-[#9AC44B] font-mono shrink-0">
                <Lock className="w-3 h-3" />
                PIN-Free
              </span>
            </div>
          </div>
        </motion.div>

        {/* Floating Depth Card 1: Top-Right — Estimate Approved (#9AC44B) */}
        <motion.div
          style={{ y: cardTopRightY, transform: 'translateZ(48px)' }}
          initial={{ opacity: 0, x: 24, y: -10 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.65, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="hidden sm:flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0E2115]/92 backdrop-blur-xl border border-[#9AC44B]/45 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.75),0_0_24px_rgba(154,196,75,0.2)] absolute -right-4 -top-14 z-20"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#9AC44B] opacity-75 animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#9AC44B]" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#F8FCFF] whitespace-nowrap">
              Estimate Approved • ₹2,800
            </p>
            <p className="font-mono text-[10px] text-[#9AC44B]">Verified by customer link</p>
          </div>
        </motion.div>

        {/* Floating Depth Card 2: Bottom-Left — 4 Evidence Photos Locked (#5FA1CF) */}
        <motion.div
          style={{ y: cardBottomLeftY, transform: 'translateZ(36px)' }}
          initial={{ opacity: 0, x: -24, y: 12 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.65, delay: 0.58, ease: [0.22, 1, 0.36, 1] }}
          className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#0E2115]/92 backdrop-blur-xl border border-[#5FA1CF]/45 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.75),0_0_24px_rgba(95,161,207,0.2)] absolute -left-6 -bottom-14 z-20"
        >
          <span className="w-7 h-7 rounded-lg bg-[#5FA1CF]/20 border border-[#5FA1CF]/45 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#5FA1CF]" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#F8FCFF] whitespace-nowrap">
              4 Evidence Photos Locked
            </p>
            <p className="font-mono text-[10px] text-[#5FA1CF]">Timestamped &amp; immutable</p>
          </div>
        </motion.div>

        {/* Floating Depth Card 3: Bottom-Right — Warranty Active (#E5F1F9) */}
        <motion.div
          style={{ y: cardBottomRightY, transform: 'translateZ(56px)' }}
          initial={{ opacity: 0, x: 20, y: 16 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.65, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#0E2115]/92 backdrop-blur-xl border border-[#E5F1F9]/30 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.75)] absolute -right-4 -bottom-16 z-20"
        >
          <span className="w-7 h-7 rounded-lg bg-[#E5F1F9]/14 border border-[#E5F1F9]/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#E5F1F9]" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#F8FCFF] whitespace-nowrap">
              Warranty Active • 90 Days
            </p>
            <p className="font-mono text-[10px] text-[#E5F1F9]/75">RPW-2026-0042 issued</p>
          </div>
        </motion.div>
      </TiltStage>

      {/* Stacked mobile equivalent */}
      <div className="sm:hidden grid grid-cols-1 gap-2.5 mt-5">
        <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#0E2115]/82 border border-[#9AC44B]/40">
          <span className="w-2.5 h-2.5 rounded-full bg-[#9AC44B] shrink-0" />
          <p className="text-xs font-medium text-[#F8FCFF]">Estimate Approved • ₹2,800</p>
        </div>
        <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#0E2115]/82 border border-[#5FA1CF]/40">
          <ShieldCheck className="w-4 h-4 text-[#5FA1CF] shrink-0" />
          <p className="text-xs font-medium text-[#F8FCFF]">4 Evidence Photos Locked</p>
        </div>
        <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#0E2115]/82 border border-[#E5F1F9]/25">
          <Sparkles className="w-4 h-4 text-[#E5F1F9] shrink-0" />
          <p className="text-xs font-medium text-[#F8FCFF]">Warranty Active • 90 Days</p>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { user, loading, isPlatformAdmin, platformAdminLoading } = useAuth();

  if (!loading && !platformAdminLoading && user) {
    return <Navigate to={isPlatformAdmin ? '/super-admin' : '/dashboard'} replace />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0B1B11] to-[#0B1B11] text-[#E5F1F9] overflow-x-clip relative">
      {/* Scroll-driven 3D silicon processor assembly backdrop */}
      <ChipAssemblyBackdrop />

      {/* Top 2px glowing Scroll Progress Beam (#5FA1CF → #9AC44B) */}
      <ScrollProgressBeam />

      {/* Top Navigation Bar (3-zone contract with bespoke RepairProofLogo) */}
      <header className="sticky top-0 z-50 h-16 border-b border-[#E5F1F9]/[0.14] bg-[#0E2115]/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <Link to="/" className="shrink-0">
            <RepairProofLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#E5F1F9]/75" aria-label="Primary navigation">
            <a href="#features" className="hover:text-[#F8FCFF] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <Link to="/shops" className="hover:text-[#9AC44B] transition-colors whitespace-nowrap shrink-0">
              Find a Shop
            </Link>
            <Link to="/track/rp-2026-0002" className="hover:text-[#5FA1CF] transition-colors whitespace-nowrap shrink-0">
              Tracking Demo
            </Link>
            <Link to="/customer/login" className="hover:text-[#5FA1CF] transition-colors whitespace-nowrap shrink-0">
              Customer Login
            </Link>
            <Link to="/login" className="hover:text-[#F8FCFF] transition-colors whitespace-nowrap shrink-0">
              Shop Login
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <MagneticWrap strength={0.18}>
              <Link
                to="/signup"
                className="btn-shimmer btn-lime-glow inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0"
              >
                <span>Start Free</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </MagneticWrap>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Dramatic Grainy Light River Hero Section */}
        <section className="relative min-h-[calc(100vh-4rem)] flex items-center pt-10 pb-16 sm:pt-14 sm:pb-20 px-5 sm:px-8 border-b border-[#E5F1F9]/[0.12] overflow-hidden">
          <AuroraBackdrop />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-fine-grid opacity-80"
          />

          <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <motion.p
                initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.45 }}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#9AC44B] tracking-wide"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#9AC44B]" aria-hidden="true" />
                Built for India&apos;s smartphone &amp; laptop repair shops
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 20, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="font-display text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-[-0.035em] leading-[1.05] text-[#F8FCFF]"
              >
                Every repair deserves{' '}
                <span className="bg-gradient-to-r from-[#5FA1CF] via-[#B8E074] to-[#9AC44B] bg-clip-text text-transparent">
                  a verifiable record.
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="text-base sm:text-lg text-[#E5F1F9]/75 max-w-xl leading-relaxed"
              >
                Replace paper job cards and disputed WhatsApp quotes with locked photo evidence,
                GST-ready ₹ approvals, live customer tracking links, and digital warranties.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center gap-3.5 pt-2"
              >
                <MagneticWrap>
                  <Link
                    to="/signup"
                    className="btn-shimmer btn-lime-glow inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-xl transition-all whitespace-nowrap"
                  >
                    <span>Start Free Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </MagneticWrap>
                <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    to="/track/rp-2026-0002"
                    className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#0E2115]/68 hover:bg-[#193924]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.18] hover:border-[#5FA1CF]/55 text-sm font-medium text-[#F8FCFF] rounded-xl transition-all whitespace-nowrap"
                  >
                    <span>Live Tracking Demo</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#5FA1CF]" />
                  </Link>
                </motion.div>
                <Link
                  to="/shops"
                  className="text-xs font-medium text-[#9AC44B] hover:text-[#B8E074] underline underline-offset-4 transition-colors whitespace-nowrap"
                >
                  Find a Shop →
                </Link>
                <Link
                  to="/customer/login"
                  className="text-xs font-medium text-[#E5F1F9]/72 hover:text-[#5FA1CF] underline underline-offset-4 transition-colors whitespace-nowrap"
                >
                  Customer Login →
                </Link>
              </motion.div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.38 }}
                className="text-xs text-[#E5F1F9]/55 flex items-center gap-2 pt-1"
              >
                <Lock className="w-3.5 h-3.5 text-[#9AC44B] shrink-0" />
                <span>Zero device passwords, PINs, or unlock patterns ever collected.</span>
              </motion.p>
            </div>

            <div className="lg:col-span-6">
              <HeroShowcase3D />
            </div>
          </div>
        </section>

        {/* Continuous Marquee / Ticker Strip */}
        <section
          aria-label="Supported repair verticals"
          className="border-b border-[#E5F1F9]/[0.12] bg-[#0E2115]/65 py-5 overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center gap-6">
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E5F1F9]/52 shrink-0 whitespace-nowrap pr-2">
              Trusted across
            </span>
            <div className="w-full overflow-hidden mask-fade-x marquee-wrapper">
              <div className="marquee-track items-center gap-10">
                {[...REPAIR_VERTICALS, ...REPAIR_VERTICALS].map((vertical, i) => (
                  <div
                    key={`${vertical}-${i}`}
                    className="flex items-center gap-10 shrink-0"
                  >
                    <span className="font-display text-sm font-medium text-[#E5F1F9]/75 hover:text-[#F8FCFF] transition-colors whitespace-nowrap">
                      {vertical}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-1 h-1 rounded-full bg-[#9AC44B]/70"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Animated Stat Counters Row */}
        <section
          aria-label="Key platform commitments"
          className="border-b border-[#E5F1F9]/[0.12] bg-[#122B1B]/65 py-14 px-5 sm:px-8"
        >
          <StaggerContainer className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-8">
            <StaggerItem className="space-y-1.5">
              <p className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight tabular-nums">
                <AnimatedCounter value={100} suffix="%" />
              </p>
              <p className="text-sm font-medium text-[#9AC44B]">Traceable Records</p>
              <p className="text-xs text-[#E5F1F9]/55">From intake bench to customer handover</p>
            </StaggerItem>

            <StaggerItem className="space-y-1.5">
              <p className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight tabular-nums">
                Zero
              </p>
              <p className="text-sm font-medium text-[#5FA1CF]">Lost Receipts</p>
              <p className="text-xs text-[#E5F1F9]/55">Digital GST &amp; UPI payment ledger</p>
            </StaggerItem>

            <StaggerItem className="space-y-1.5">
              <p className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight tabular-nums">
                <AnimatedCounter value={3} suffix="-Min" />
              </p>
              <p className="text-sm font-medium text-[#E5F1F9]">Counter Intake</p>
              <p className="text-xs text-[#E5F1F9]/55">Phone lookup, IMEI, condition &amp; tags</p>
            </StaggerItem>

            <StaggerItem className="space-y-1.5">
              <p className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight tabular-nums">
                <AnimatedCounter value={12} />
              </p>
              <p className="text-sm font-medium text-[#9AC44B]">Live Repair Stages</p>
              <p className="text-xs text-[#E5F1F9]/55">Synced instantly to tracking links</p>
            </StaggerItem>
          </StaggerContainer>
        </section>

        {/* Spotlight Bento Grid (Features) */}
        <section id="features" className="py-24 sm:py-28 px-5 sm:px-8 border-b border-[#E5F1F9]/[0.12] relative">
          <div className="max-w-7xl mx-auto">
            <FadeInBlur className="max-w-2xl mb-14">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9AC44B]">
                Core Platform
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight mt-3">
                Everything a modern service desk needs to stay dispute-free.
              </h2>
              <p className="text-[#E5F1F9]/72 text-base mt-3 leading-relaxed">
                Purpose-built for smartphone and laptop service benches handling OLED displays,
                logic boards, batteries, charging ports, hinges, and thermals across India.
              </p>
            </FadeInBlur>

            <StaggerContainer className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Bento 1: Evidence Vault */}
              <StaggerItem className="lg:col-span-7">
                <SpotlightCard
                  className="p-6 sm:p-8 h-full"
                  spotlightColor="rgba(95, 161, 207, 0.14)"
                  borderGlowColor="rgba(95, 161, 207, 0.55)"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-[#5FA1CF]/18 border border-[#5FA1CF]/40 flex items-center justify-center mb-4">
                        <Camera className="w-5 h-5 text-[#5FA1CF]" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#F8FCFF] tracking-tight">
                        Evidence Vault
                      </h3>
                      <p className="text-sm text-[#E5F1F9]/72 mt-2 max-w-lg leading-relaxed">
                        Protect your shop from “that scratch wasn’t there before.” Log locked
                        timestamped cards across Before Repair, Damage Logged, Replaced Part, and
                        After Repair — and control exactly what customers see.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <EvidenceCard
                        variant="before"
                        deviceTag="Intake #042"
                        timestamp="10:12 AM"
                      />
                      <EvidenceCard
                        variant="damage"
                        deviceTag="Glass crack"
                        timestamp="10:15 AM"
                      />
                      <EvidenceCard
                        variant="after"
                        deviceTag="QC Passed"
                        timestamp="04:40 PM"
                      />
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>

              {/* Bento 2: Customer Tracking Portal */}
              <StaggerItem className="lg:col-span-5">
                <SpotlightCard
                  className="p-6 sm:p-8 h-full"
                  spotlightColor="rgba(154, 196, 75, 0.16)"
                  borderGlowColor="rgba(154, 196, 75, 0.52)"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-[#5E8647]/30 border border-[#9AC44B]/40 flex items-center justify-center mb-4">
                        <Smartphone className="w-5 h-5 text-[#9AC44B]" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#F8FCFF] tracking-tight">
                        Customer Tracking Portal
                      </h3>
                      <p className="text-sm text-[#E5F1F9]/72 mt-2 leading-relaxed">
                        Stop answering status calls all day. Share one crisp mobile tracking link
                        with a live progress stepper, locked evidence, and pickup details.
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#0E2115]/75 border border-[#E5F1F9]/[0.12] p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-[#5FA1CF]">RP-2026-0002</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-200 border border-amber-400/45 text-[10px] font-medium">
                          Awaiting Approval
                        </span>
                      </div>
                      <div className="space-y-2 text-[11px]">
                        <div className="flex items-center gap-2 text-[#9AC44B]">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Received &amp; logged with charger</span>
                        </div>
                        <div className="flex items-center gap-2 text-[#5FA1CF]">
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                          <span>Diagnosed · Thermal inspection complete</span>
                        </div>
                        <div className="flex items-center gap-2 text-[#E5F1F9]/55">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Awaiting customer quote sign-off</span>
                        </div>
                      </div>
                      <Link
                        to="/track/rp-2026-0002"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5FA1CF] hover:text-[#9AC44B] pt-1 transition-colors"
                      >
                        <span>Open live portal</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>

              {/* Bento 3: Versioned Approvals */}
              <StaggerItem className="lg:col-span-5">
                <SpotlightCard
                  className="p-6 sm:p-8 h-full"
                  spotlightColor="rgba(154, 196, 75, 0.16)"
                  borderGlowColor="rgba(154, 196, 75, 0.48)"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-[#9AC44B]/18 border border-[#9AC44B]/40 flex items-center justify-center mb-4">
                        <FileCheck2 className="w-5 h-5 text-[#9AC44B]" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#F8FCFF] tracking-tight">
                        Versioned Approvals
                      </h3>
                      <p className="text-sm text-[#E5F1F9]/72 mt-2 leading-relaxed">
                        Send itemized parts, labor, and 18% GST quotes in ₹. Customers tap Approve
                        or Reject right on the link with an immutable timestamp.
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#0E2115]/75 border border-[#E5F1F9]/[0.12] p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between text-[#E5F1F9]/72">
                        <span>Dell 86Wh Battery Pack</span>
                        <span className="font-mono text-[#F8FCFF] tabular-nums">₹6,800</span>
                      </div>
                      <div className="flex items-center justify-between text-[#E5F1F9]/72">
                        <span>Thermal Repaste &amp; Cleanup</span>
                        <span className="font-mono text-[#F8FCFF] tabular-nums">₹2,200</span>
                      </div>
                      <div className="pt-2 border-t border-[#E5F1F9]/[0.12] flex items-center justify-between font-semibold">
                        <span className="text-[#F8FCFF]">Total incl. GST</span>
                        <span className="font-mono text-[#9AC44B] tabular-nums">₹11,210</span>
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>

              {/* Bento 4: Digital Receipts & Warranty */}
              <StaggerItem className="lg:col-span-7">
                <SpotlightCard
                  className="p-6 sm:p-8 h-full"
                  spotlightColor="rgba(95, 161, 207, 0.14)"
                  borderGlowColor="rgba(95, 161, 207, 0.52)"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-[#5FA1CF]/18 border border-[#5FA1CF]/40 flex items-center justify-center mb-4">
                        <ShieldCheck className="w-5 h-5 text-[#5FA1CF]" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-[#F8FCFF] tracking-tight">
                        Digital Receipts &amp; Warranty
                      </h3>
                      <p className="text-sm text-[#E5F1F9]/72 mt-2 max-w-lg leading-relaxed">
                        Record UPI, Cash, Card, or Bank Transfer payments with UTR references. Issue
                        print-ready receipts and verifiable warranty certificates with clear
                        validity dates and exclusions.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#0E2115]/75 border border-[#E5F1F9]/[0.12] p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#F8FCFF] font-medium">
                            <Receipt className="w-3.5 h-3.5 text-[#9AC44B]" />
                            Payment Verified
                          </span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#9AC44B]/20 text-[#9AC44B] border border-[#9AC44B]/45">
                            PAID
                          </span>
                        </div>
                        <p className="font-mono text-lg font-semibold text-[#F8FCFF] tabular-nums">
                          ₹14,900
                        </p>
                        <p className="font-mono text-[11px] text-[#E5F1F9]/55">
                          UPI · Ref 436019284412
                        </p>
                      </div>

                      <div className="rounded-xl bg-gradient-to-br from-[#5FA1CF]/16 via-[#193924]/85 to-[#9AC44B]/14 border border-[#5FA1CF]/35 p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#F8FCFF] font-medium">
                            <Wrench className="w-3.5 h-3.5 text-[#5FA1CF]" />
                            Warranty Certificate
                          </span>
                          <span className="font-mono text-[10px] text-[#9AC44B]">90 DAYS</span>
                        </div>
                        <p className="font-mono text-sm font-semibold text-[#E5F1F9] tabular-nums">
                          RPW-2026-0042
                        </p>
                        <p className="text-[11px] text-[#E5F1F9]/72">
                          Parts &amp; labor covered · Excludes liquid/impact
                        </p>
                      </div>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>
            </StaggerContainer>
          </div>
        </section>

        {/* Sticky Split-Screen 3D Storytelling Walkthrough */}
        <StickyWalkthrough />

        {/* High-Trust Conversion CTA */}
        <section className="py-24 sm:py-28 px-5 sm:px-8 relative overflow-hidden">
          <div className="max-w-4xl mx-auto">
            <FadeInBlur>
              <div className="relative rounded-3xl bg-[#193924]/55 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] p-8 sm:p-14 text-center overflow-hidden shadow-[0_32px_90px_-24px_rgba(0,0,0,0.75)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[260px] rounded-full blur-3xl"
                  style={{
                    background:
                      'linear-gradient(120deg, rgba(95,161,207,0.3) 0%, rgba(154,196,75,0.24) 65%, transparent 100%)',
                  }}
                />
                <div className="bg-river-grain pointer-events-none absolute inset-0" />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5FA1CF]/75 to-[#9AC44B]/70"
                />
                <div className="relative z-10 space-y-5">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F8FCFF] tracking-tight">
                    Run your repair desk with lasting proof.
                  </h2>
                  <p className="text-[#E5F1F9]/72 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
                    Launch your multi-tenant workspace in under two minutes with owner and
                    technician roles protected by strict server-side security.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
                    <MagneticWrap>
                      <Link
                        to="/signup"
                        className="btn-shimmer btn-lime-glow inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-xl transition-all"
                      >
                        <span>Create Free Shop Workspace</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </MagneticWrap>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#0E2115]/75 hover:bg-[#193924]/85 border border-[#E5F1F9]/[0.18] text-sm font-medium text-[#F8FCFF] rounded-xl transition-all"
                    >
                      Sign In
                    </Link>
                  </div>
                </div>
              </div>
            </FadeInBlur>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-[#E5F1F9]/[0.12] bg-[#0E2115]/92 backdrop-blur-xl py-9 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#E5F1F9]/55">
          <div className="flex items-center gap-2.5">
            <RepairProofLogo size="sm" />
            <span>·</span>
            <span>Every repair deserves a record.</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-6">
            <Link to="/shops" className="hover:text-[#9AC44B] transition-colors">
              Find a Shop
            </Link>
            <Link to="/login" className="hover:text-[#F8FCFF] transition-colors">
              Sign In
            </Link>
            <Link to="/signup" className="hover:text-[#F8FCFF] transition-colors">
              Register Shop
            </Link>
            <Link to="/customer/login" className="hover:text-[#5FA1CF] transition-colors">
              Customer Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
