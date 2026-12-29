import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

type CustomerAuthTab = 'signin' | 'signup' | 'magic';

const FIREFLIES = [
  { id: 1, x: '22%', y: '32%', delay: 0, dur: 4.5, size: 3, color: '#5FA1CF' },
  { id: 2, x: '48%', y: '46%', delay: 0.8, dur: 5.2, size: 3.5, color: '#9AC44B' },
  { id: 3, x: '68%', y: '36%', delay: 1.5, dur: 4.9, size: 2.6, color: '#E5F1F9' },
  { id: 4, x: '34%', y: '60%', delay: 0.5, dur: 5.5, size: 3, color: '#9AC44B' },
  { id: 5, x: '58%', y: '66%', delay: 1.8, dur: 4.7, size: 2.8, color: '#5FA1CF' },
];

export function CustomerLoginPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { user, loading, isConfigured, signIn } = useAuth();

  const [tab, setTab] = useState<CustomerAuthTab>('signin');
  const [lampOn, setLampOn] = useState(true);
  const [pullOffset, setPullOffset] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!loading && user) {
    return <Navigate to="/customer/dashboard" replace />;
  }

  const toggleLamp = () => {
    setPullOffset(true);
    setLampOn((prev) => !prev);
    window.setTimeout(() => setPullOffset(false), 260);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!isConfigured || !supabase) {
      setError('Customer authentication requires Supabase configuration.');
      return;
    }

    setSubmitting(true);

    if (tab === 'magic') {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/customer/dashboard`,
        },
      });
      setSubmitting(false);
      if (otpError) {
        setError(otpError.message || 'Unable to send magic link.');
        return;
      }
      setSuccessMsg(
        `Check ${cleanEmail} for your one-time sign-in link to view all your repairs.`
      );
      return;
    }

    if (!password || password.length < 6) {
      setSubmitting(false);
      setError('Password must be at least 6 characters.');
      return;
    }

    if (tab === 'signin') {
      const res = await signIn(cleanEmail, password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      navigate('/customer/dashboard', { replace: true });
      return;
    }

    // Customer Sign Up (never assigns business_id or staff role!)
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/customer/dashboard`,
        data: {
          full_name: fullName.trim() || 'Customer',
          account_type: 'customer',
        },
      },
    });
    setSubmitting(false);

    if (signUpErr) {
      setError(signUpErr.message || 'Could not create customer account.');
      return;
    }

    if (data.session) {
      navigate('/customer/dashboard', { replace: true });
      return;
    }

    setSuccessMsg(
      `Account created! Please verify ${cleanEmail} from your inbox, then sign in.`
    );
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-[#0A1810]/85 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 transition-all focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none';

  return (
    <div className="min-h-screen bg-[#07120C] text-[#E5F1F9] flex flex-col relative overflow-x-clip">
      <div className="bg-river-grain pointer-events-none fixed inset-0 opacity-50" aria-hidden="true" />

      <header className="relative z-20 h-16 px-5 sm:px-8 border-b border-[#E5F1F9]/[0.1] bg-[#07120C]/80 backdrop-blur-xl flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0">
          <RepairProofLogo size="md" />
        </Link>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleLamp}
            aria-pressed={lampOn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#E5F1F9]/[0.16] bg-[#0E2115]/80 hover:border-[#5FA1CF]/55 text-[#E5F1F9] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lightbulb
              className={`w-3.5 h-3.5 transition-colors ${
                lampOn ? 'text-[#9AC44B]' : 'text-[#E5F1F9]/45'
              }`}
            />
            <span className="hidden sm:inline">Lamp: {lampOn ? 'ON' : 'OFF'}</span>
          </button>
          <Link
            to="/login"
            className="text-xs font-medium text-[#E5F1F9]/70 hover:text-[#F8FCFF] transition-colors whitespace-nowrap"
          >
            Shop Staff Login
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Panel: Interactive Lamp Scene */}
        <section
          aria-label="Customer repair portal ambient display"
          className="relative lg:col-span-6 min-h-[240px] sm:min-h-[300px] lg:min-h-full overflow-hidden border-b lg:border-b-0 lg:border-r border-[#E5F1F9]/[0.08] flex flex-col justify-between p-6 sm:p-10 select-none"
          style={{
            background: lampOn
              ? 'radial-gradient(ellipse 76% 70% at 50% 26%, rgba(95,161,207,0.22) 0%, rgba(154,196,75,0.09) 42%, #07120C 80%)'
              : 'linear-gradient(180deg, #060E09 0%, #050C08 100%)',
            transition: 'background 0.55s ease',
          }}
        >
          <div className="relative z-20 max-w-sm space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5FA1CF]">
              Customer Repair Portal
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FCFF] leading-tight">
              Track every phone &amp; laptop repair in one place.
            </h1>
            <p className="text-xs sm:text-sm text-[#E5F1F9]/68 leading-relaxed">
              Sign in with the email you gave the repair counter to inspect bench photos, approve
              estimates, print receipts, and view warranties.
            </p>
          </div>

          <div className="relative flex-1 flex items-center lg:items-end justify-center pt-6 pb-4 lg:pb-12">
            <motion.div
              aria-hidden="true"
              animate={{ opacity: lampOn ? 0.9 : 0.08, scale: lampOn ? 1 : 0.72 }}
              transition={{ duration: 0.5 }}
              className="pointer-events-none absolute bottom-4 lg:bottom-10 w-[280px] sm:w-[400px] h-[58px] rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(229,241,249,0.26) 0%, rgba(95,161,207,0.24) 44%, rgba(154,196,75,0.18) 72%, transparent 100%)',
              }}
            />

            {lampOn && !prefersReducedMotion && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {FIREFLIES.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 0, y: 0 }}
                    animate={{
                      opacity: [0, 0.75, 0.25, 0.8, 0],
                      y: [-6, -26, -12, -40, -52],
                    }}
                    transition={{
                      duration: p.dur,
                      delay: p.delay,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="absolute rounded-full"
                    style={{
                      left: p.x,
                      top: p.y,
                      width: p.size,
                      height: p.size,
                      backgroundColor: p.color,
                      boxShadow: `0 0 10px ${p.color}`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Minimal stylized floor lamp */}
            <button
              type="button"
              onClick={toggleLamp}
              aria-label="Toggle lamp light"
              className="relative z-20 flex flex-col items-center cursor-pointer focus:outline-none group"
            >
              <div className="relative">
                {/* Volumetric cone */}
                <motion.div
                  aria-hidden="true"
                  animate={{ opacity: lampOn ? 1 : 0 }}
                  transition={{ duration: 0.45 }}
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-14 lg:top-16 w-[280px] sm:w-[390px] h-[155px] sm:h-[220px] lg:h-[320px]"
                  style={{
                    clipPath: 'polygon(28% 0%, 72% 0%, 100% 100%, 0% 100%)',
                    background:
                      'linear-gradient(180deg, rgba(229,241,249,0.28) 0%, rgba(95,161,207,0.14) 48%, rgba(154,196,75,0.03) 96%, transparent 100%)',
                  }}
                />
                {/* Shade */}
                <div
                  className="relative w-32 sm:w-44 lg:w-48 h-14 sm:h-16 lg:h-20 rounded-t-[44px] rounded-b-lg border border-[#E5F1F9]/25 transition-all"
                  style={{
                    background: lampOn
                      ? 'linear-gradient(180deg, #1F472D 0%, #5E8647 72%, #9AC44B 100%)'
                      : 'linear-gradient(180deg, #132A1B 0%, #0E2115 100%)',
                    boxShadow: lampOn
                      ? '0 10px 44px rgba(154,196,75,0.4), inset 0 -6px 14px rgba(229,241,249,0.42)'
                      : 'none',
                  }}
                />
                {/* Pull chain */}
                <motion.div
                  animate={{ y: pullOffset ? 10 : 0 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 18 }}
                  className="absolute right-6 top-14 lg:top-20 flex flex-col items-center"
                >
                  <div className="w-[1.5px] h-10 lg:h-14 bg-[#E5F1F9]/60" />
                  <div className="w-2.5 h-2.5 rounded-full bg-[#9AC44B] shadow-[0_0_8px_rgba(154,196,75,0.75)]" />
                </motion.div>
              </div>
              <div className="w-2 h-28 sm:h-40 lg:h-72 bg-gradient-to-b from-[#5E8647] to-[#193924]" />
              <div className="w-28 lg:w-36 h-3 rounded-full bg-[#193924] border border-[#E5F1F9]/15 shadow-lg" />
            </button>
          </div>
        </section>

        {/* Right Panel: Customer Auth Card */}
        <section className="lg:col-span-6 flex items-center justify-center p-5 sm:p-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-2xl border border-[#E5F1F9]/[0.15] bg-[#0E2115]/82 backdrop-blur-2xl p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.55)] space-y-6"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9AC44B]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Customer Repair Portal
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F8FCFF]">
                {tab === 'signin'
                  ? 'Welcome back'
                  : tab === 'signup'
                    ? 'Create customer account'
                    : 'Sign in with magic link'}
              </h2>
              <p className="text-xs text-[#E5F1F9]/68 leading-relaxed">
                No tracking link needed — view all active and past repairs linked to your email.
              </p>
            </div>

            {/* Auth mode tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#07120C]/80 border border-[#E5F1F9]/[0.1]">
              {(
                [
                  { id: 'signin', label: 'Sign In' },
                  { id: 'magic', label: 'Magic Link' },
                  { id: 'signup', label: 'Sign Up' },
                ] as Array<{ id: CustomerAuthTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#9AC44B] text-[#0B1B11] shadow-[0_0_16px_rgba(154,196,75,0.28)]'
                      : 'text-[#E5F1F9]/70 hover:text-[#F8FCFF]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.form
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/12 p-3 text-xs text-rose-200"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-[#9AC44B]/45 bg-[#9AC44B]/14 p-3 text-xs text-[#E5F1F9]"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#9AC44B] shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {tab === 'signup' && (
                  <div>
                    <label
                      htmlFor="cust-name"
                      className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="cust-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className={inputCls}
                      autoComplete="name"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cust-email"
                    className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <input
                      id="cust-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={inputCls}
                      autoComplete="email"
                    />
                  </div>
                </div>

                {tab !== 'magic' && (
                  <div>
                    <label
                      htmlFor="cust-password"
                      className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="cust-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={inputCls}
                      autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    />
                  </div>
                )}

                {tab === 'magic' && (
                  <p className="flex items-start gap-2 rounded-xl border border-[#5FA1CF]/25 bg-[#5FA1CF]/10 p-3 text-xs text-[#E5F1F9]/80">
                    <Sparkles className="w-4 h-4 text-[#5FA1CF] shrink-0 mt-0.5" />
                    We will email a password-free sign-in link that opens your Customer Dashboard
                    directly.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-shimmer btn-lime-glow w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : tab === 'magic' ? (
                    <Mail className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Please wait…'
                      : tab === 'signin'
                        ? 'Sign In to My Repairs'
                        : tab === 'signup'
                          ? 'Create Account'
                          : 'Send Magic Sign-In Link'}
                  </span>
                </button>
              </motion.form>
            </AnimatePresence>

            <div className="pt-4 border-t border-[#E5F1F9]/[0.1] flex flex-wrap items-center justify-between gap-2 text-xs text-[#E5F1F9]/58">
              <Link to="/track/rp-2026-0002" className="hover:text-[#5FA1CF] transition-colors">
                Have a tracking link?
              </Link>
              <Link to="/" className="hover:text-[#F8FCFF] transition-colors">
                ← Back to home
              </Link>
            </div>
          </motion.div>
        </section>
      </main>
    </div>
  );
}
