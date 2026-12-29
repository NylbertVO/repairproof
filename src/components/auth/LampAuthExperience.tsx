import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Lock,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { validateOwnerSignup } from '../../utils/authHelpers';
import { RepairProofLogo } from '../ui/RepairProofLogo';

type AuthMode = 'login' | 'signup';

const FIREFLY_PARTICLES = [
  { id: 1, x: '26%', y: '34%', delay: 0, dur: 4.4, size: 3.5, color: '#9AC44B' },
  { id: 2, x: '44%', y: '48%', delay: 0.9, dur: 5.1, size: 3, color: '#5FA1CF' },
  { id: 3, x: '62%', y: '38%', delay: 1.4, dur: 4.8, size: 2.5, color: '#E5F1F9' },
  { id: 4, x: '36%', y: '62%', delay: 0.4, dur: 5.6, size: 3.2, color: '#9AC44B' },
  { id: 5, x: '56%', y: '68%', delay: 1.9, dur: 4.6, size: 2.8, color: '#5FA1CF' },
  { id: 6, x: '70%', y: '56%', delay: 0.7, dur: 5.2, size: 2.6, color: '#E5F1F9' },
  { id: 7, x: '48%', y: '30%', delay: 2.1, dur: 4.9, size: 3, color: '#9AC44B' },
  { id: 8, x: '30%', y: '52%', delay: 1.2, dur: 5.4, size: 2.4, color: '#E5F1F9' },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4.01-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6L5.3 9.7c.94-2.83 3.58-4.94 6.7-4.94z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.58 2 12.22c0 4.5 2.87 8.32 6.84 9.67.5.1.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.78.62-3.37-1.2-3.37-1.2-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.23 10.23 0 0 0 22 12.22C22 6.58 17.52 2 12 2z" />
    </svg>
  );
}

export function LampAuthExperience({ initialMode }: { initialMode: AuthMode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const {
    signIn,
    signInWithOAuth,
    signUpOwner,
    isConfigured,
    user,
    loading,
    isPlatformAdmin,
    platformAdminLoading,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [lampOn, setLampOn] = useState(true);
  const [pullOffset, setPullOffset] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup fields
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [address, setAddress] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? '/dashboard';

  if (!loading && user && !platformAdminLoading && !awaitingConfirmation) {
    return <Navigate to={isPlatformAdmin ? '/super-admin' : redirectTo} replace />;
  }

  const toggleLamp = () => {
    setPullOffset(true);
    setLampOn((prev) => !prev);
    window.setTimeout(() => setPullOffset(false), 260);
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setAwaitingConfirmation(false);
    navigate(next === 'login' ? '/login' : '/signup', { replace: true });
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setError('Please enter your business email and password.');
      return;
    }

    setError('');
    setSubmitting(true);
    const result = await signIn(loginEmail, loginPassword);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    navigate(result.isPlatformAdmin ? '/super-admin' : redirectTo, { replace: true });
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    const validationError = validateOwnerSignup({
      fullName: ownerName,
      businessName,
      phone,
      email: signupEmail,
      password: signupPassword,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setSubmitting(true);
    const result = await signUpOwner({
      fullName: ownerName,
      businessName,
      phone,
      email: signupEmail,
      password: signupPassword,
      address,
    });
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.requiresEmailConfirmation) {
      setAwaitingConfirmation(true);
      return;
    }

    navigate('/dashboard', { replace: true });
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError('');
    setOauthLoading(provider);
    const result = await signInWithOAuth(provider);
    if (result.error) {
      setOauthLoading(null);
      setError(result.error);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-[#0A1810]/85 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 transition-all focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none';

  return (
    <div className="min-h-screen bg-[#07120C] text-[#E5F1F9] flex flex-col relative overflow-x-clip">
      <div className="bg-river-grain pointer-events-none fixed inset-0 opacity-50" aria-hidden="true" />

      {/* Minimal Top Header */}
      <header className="relative z-20 h-16 px-5 sm:px-8 border-b border-[#E5F1F9]/[0.1] bg-[#07120C]/80 backdrop-blur-xl flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0">
          <RepairProofLogo size="md" />
        </Link>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleLamp}
            aria-pressed={lampOn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#E5F1F9]/[0.16] bg-[#0E2115]/80 hover:border-[#9AC44B]/55 text-[#E5F1F9] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className={`w-3.5 h-3.5 transition-colors ${lampOn ? 'text-[#9AC44B]' : 'text-[#E5F1F9]/45'}`} />
            <span>Lamp Switch: {lampOn ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </header>

      {/* Split-Screen Room + Frosted Glass Auth Card */}
      <main className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANEL: Interactive Dark Pine Room with Standing Floor Lamp */}
        <section
          aria-label="Interactive lamp scene"
          className="relative lg:col-span-6 min-h-[280px] sm:min-h-[340px] lg:min-h-full overflow-hidden border-b lg:border-b-0 lg:border-r border-[#E5F1F9]/[0.08] flex flex-col justify-between p-6 sm:p-10 select-none"
          style={{
            background: lampOn
              ? 'radial-gradient(ellipse 78% 72% at 52% 28%, rgba(95,161,207,0.16) 0%, rgba(154,196,75,0.08) 38%, #07120C 78%)'
              : 'linear-gradient(180deg, #060E09 0%, #050C08 100%)',
            transition: 'background 0.55s ease',
          }}
        >
          {/* Ambient Copy */}
          <div className="relative z-20 max-w-sm space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9AC44B]">
              Bench Authentication
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FCFF] leading-tight">
              Phone &amp; laptop proof, locked at your counter.
            </h2>
            <p className="text-xs sm:text-sm text-[#E5F1F9]/62 leading-relaxed">
              Pull the lamp cord or tap the shade to adjust your bench light.
            </p>
          </div>

          {/* Interactive Standing Floor Lamp Scene */}
          <div className="relative flex-1 flex items-end justify-center pt-4 lg:pt-8">
            {/* Floor ambient light pool */}
            <motion.div
              aria-hidden="true"
              animate={{
                opacity: lampOn ? 0.9 : 0.08,
                scale: lampOn ? 1 : 0.72,
              }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute bottom-4 w-[280px] sm:w-[400px] h-[56px] rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(229,241,249,0.28) 0%, rgba(154,196,75,0.24) 42%, rgba(95,161,207,0.16) 72%, transparent 100%)',
              }}
            />

            {/* Drifting Firefly Particles when Lamp is ON */}
            {lampOn && !prefersReducedMotion && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {FIREFLY_PARTICLES.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 0, y: 0 }}
                    animate={{
                      opacity: [0, 0.75, 0.25, 0.85, 0],
                      y: [-8, -28, -14, -42, -56],
                      x: [0, 8, -6, 10, 0],
                    }}
                    transition={{
                      duration: p.dur,
                      delay: p.delay,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    style={{
                      left: p.x,
                      top: p.y,
                      width: p.size,
                      height: p.size,
                      backgroundColor: p.color,
                      boxShadow: `0 0 10px ${p.color}`,
                    }}
                    className="absolute rounded-full"
                  />
                ))}
              </div>
            )}

            {/* Volumetric Light River Cone + SVG Floor Lamp */}
            <button
              type="button"
              onClick={toggleLamp}
              aria-label={lampOn ? 'Turn floor lamp off' : 'Turn floor lamp on'}
              className="relative group w-[260px] h-[250px] sm:w-[320px] sm:h-[360px] lg:h-[420px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9AC44B] rounded-2xl cursor-pointer"
            >
              {/* Floor Lamp SVG (with pixel-locked volumetric cone directly under the shade) */}
              <svg viewBox="0 0 280 380" className="relative z-10 w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="rpShadeGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={lampOn ? '#5FA1CF' : '#1E3528'} />
                    <stop offset="55%" stopColor={lampOn ? '#193924' : '#0E2115'} />
                    <stop offset="100%" stopColor={lampOn ? '#5E8647' : '#102418'} />
                  </linearGradient>
                  <linearGradient id="rpStemGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E5F1F9" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#5E8647" stopOpacity="0.55" />
                  </linearGradient>
                  <radialGradient id="rpBulbGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F8FCFF" />
                    <stop offset="45%" stopColor="#9AC44B" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#5FA1CF" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="rpBeamGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E5F1F9" stopOpacity="0.46" />
                    <stop offset="28%" stopColor="#9AC44B" stopOpacity="0.22" />
                    <stop offset="68%" stopColor="#5FA1CF" stopOpacity="0.11" />
                    <stop offset="100%" stopColor="#5FA1CF" stopOpacity="0" />
                  </linearGradient>
                  <filter id="rpBeamBlur" x="-20%" y="-10%" width="140%" height="130%">
                    <feGaussianBlur stdDeviation="4" />
                  </filter>
                </defs>

                {/* Volumetric Light River Beam locked to shade opening (152,99)-(236,99) */}
                <motion.polygon
                  points="152,99 236,99 304,358 84,358"
                  fill="url(#rpBeamGrad)"
                  filter="url(#rpBeamBlur)"
                  animate={{ opacity: lampOn ? 1 : 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                />

                {/* Soft floor ellipse illuminated directly beneath the shade */}
                <motion.ellipse
                  cx="194"
                  cy="358"
                  rx="98"
                  ry="14"
                  fill="url(#rpBulbGlow)"
                  animate={{ opacity: lampOn ? 0.55 : 0 }}
                  transition={{ duration: 0.5 }}
                />

                {/* Weighted base */}
                <ellipse cx="140" cy="356" rx="56" ry="10" fill="#0B1B11" stroke="#E5F1F9" strokeOpacity="0.22" strokeWidth="1.5" />
                <ellipse cx="140" cy="352" rx="44" ry="7" fill="#193924" stroke="#5FA1CF" strokeOpacity="0.3" strokeWidth="1" />

                {/* Slender vertical stem & curved neck */}
                <path
                  d="M140 350 L140 112 C140 62 194 42 194 64"
                  fill="none"
                  stroke="url(#rpStemGrad)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                {/* Brass/Mist collar joint */}
                <rect x="134" y="210" width="12" height="6" rx="3" fill="#5FA1CF" fillOpacity="0.7" />
                <rect x="134" y="138" width="12" height="6" rx="3" fill="#9AC44B" fillOpacity="0.75" />

                {/* Inner glowing bulb */}
                <motion.circle
                  cx="194"
                  cy="98"
                  r="14"
                  animate={{ opacity: lampOn ? 1 : 0.12 }}
                  transition={{ duration: 0.35 }}
                  fill="url(#rpBulbGlow)"
                />
                <circle
                  cx="194"
                  cy="96"
                  r="6"
                  fill={lampOn ? '#F8FCFF' : '#2E4335'}
                  className="transition-colors duration-300"
                />

                {/* Domed Light River Lamp Shade */}
                <path
                  d="M144 96 C144 64 244 64 244 96 L236 102 L152 102 Z"
                  fill="url(#rpShadeGrad)"
                  stroke={lampOn ? '#E5F1F9' : '#5E8647'}
                  strokeOpacity={lampOn ? 0.55 : 0.3}
                  strokeWidth="1.5"
                />
                <ellipse
                  cx="194"
                  cy="99"
                  rx="42"
                  ry="6"
                  fill={lampOn ? '#E5F1F9' : '#0B1B11'}
                  fillOpacity={lampOn ? 0.85 : 0.9}
                />

                {/* Interactive Pull-Chain */}
                <motion.g
                  animate={{ y: pullOffset ? 14 : 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                >
                  <line
                    x1="216"
                    y1="100"
                    x2="216"
                    y2="148"
                    stroke="#E5F1F9"
                    strokeOpacity="0.7"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx="216"
                    cy="152"
                    r="5.5"
                    fill={lampOn ? '#9AC44B' : '#5FA1CF'}
                    stroke="#0B1B11"
                    strokeWidth="1.5"
                  />
                </motion.g>
              </svg>
            </button>
          </div>

          {/* Subtle Bottom Policy Note */}
          <div className="relative z-20 flex items-center gap-2 text-[11px] text-[#E5F1F9]/55 pt-2">
            <Lock className="w-3.5 h-3.5 text-[#9AC44B] shrink-0" />
            <span>Zero customer device PINs or passwords are ever stored.</span>
          </div>
        </section>

        {/* RIGHT PANEL: Frosted Glass Auth Card Illuminated by the Lamp */}
        <section className="relative lg:col-span-6 flex items-center justify-center p-5 sm:p-8 lg:p-12 overflow-hidden">
          {/* Dynamic soft beam wash hitting the right card when Lamp is ON */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: lampOn ? 1 : 0.14 }}
            transition={{ duration: 0.55 }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 0% 34%, rgba(154,196,75,0.16) 0%, rgba(95,161,207,0.11) 36%, transparent 68%)',
            }}
          />

          <motion.div
            initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
            animate={{
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
              borderColor: lampOn ? 'rgba(229,241,249,0.2)' : 'rgba(229,241,249,0.1)',
              boxShadow: lampOn
                ? '0 32px 90px -24px rgba(0,0,0,0.85), -18px 0 60px -30px rgba(154,196,75,0.24)'
                : '0 24px 60px -24px rgba(0,0,0,0.9)',
            }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md bg-[#0E2115]/78 backdrop-blur-2xl border rounded-2xl p-6 sm:p-8 overflow-hidden"
          >
            {/* Top specular hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px transition-opacity duration-500"
              style={{
                opacity: lampOn ? 1 : 0.25,
                background: 'linear-gradient(90deg, #9AC44B, #5FA1CF, transparent)',
              }}
            />

            {/* Animated layoutId Mode Switcher */}
            {!awaitingConfirmation && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="relative grid grid-cols-2 p-1 rounded-xl bg-[#07120C]/85 border border-[#E5F1F9]/[0.12] mb-6"
              >
                {(['login', 'signup'] as AuthMode[]).map((tab) => {
                  const active = mode === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMode(tab)}
                      className={`relative z-10 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        active ? 'text-[#0B1B11]' : 'text-[#E5F1F9]/72 hover:text-[#F8FCFF]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="lampAuthTab"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-lg bg-[#9AC44B] -z-10 shadow-[0_0_20px_rgba(154,196,75,0.35)]"
                        />
                      )}
                      {tab === 'login' ? 'Sign In' : 'Sign Up'}
                    </button>
                  );
                })}
              </div>
            )}

            {!isConfigured && (
              <div
                className="mb-5 p-3.5 rounded-xl bg-amber-500/14 border border-amber-400/35 flex items-start gap-2.5 text-xs text-amber-100"
                role="status"
              >
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Supabase connection keys are missing. Set{' '}
                  <span className="font-mono font-medium text-[#F8FCFF]">VITE_SUPABASE_URL</span> and{' '}
                  <span className="font-mono font-medium text-[#F8FCFF]">VITE_SUPABASE_ANON_KEY</span> in your
                  environment to enable live authentication.
                </p>
              </div>
            )}

            <AnimatePresence mode="wait">
              {awaitingConfirmation ? (
                <motion.div
                  key="confirm"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  className="space-y-4 text-center py-4"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#9AC44B]/20 border border-[#9AC44B]/45 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6 text-[#9AC44B]" />
                  </div>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F8FCFF]">
                    Confirm your email
                  </h1>
                  <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">
                    We sent a verification link to{' '}
                    <span className="font-semibold text-[#F8FCFF]">{signupEmail}</span>. Once confirmed,
                    sign in and RepairProof will finish creating{' '}
                    <span className="font-semibold text-[#F8FCFF]">{businessName}</span> automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="btn-shimmer btn-lime-glow inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl cursor-pointer"
                  >
                    <span>Go to Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </motion.div>
              ) : mode === 'login' ? (
                <motion.div
                  key="login"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.24 }}
                >
                  <h1 className="font-display text-2xl font-semibold text-[#F8FCFF] tracking-tight">
                    Sign in to your bench
                  </h1>
                  <p className="text-xs text-[#E5F1F9]/68 mt-1">
                    Access your shop&apos;s smartphone &amp; laptop repair queue.
                  </p>

                  {/* OAuth Providers */}
                  <div className="grid grid-cols-2 gap-2.5 mt-5">
                    <button
                      type="button"
                      disabled={oauthLoading !== null || !isConfigured}
                      onClick={() => handleOAuth('google')}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#0A1810]/85 hover:bg-[#193924]/75 border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {oauthLoading === 'google' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#5FA1CF]" />
                      ) : (
                        <GoogleIcon />
                      )}
                      <span>Google</span>
                    </button>
                    <button
                      type="button"
                      disabled={oauthLoading !== null || !isConfigured}
                      onClick={() => handleOAuth('github')}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#0A1810]/85 hover:bg-[#193924]/75 border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {oauthLoading === 'github' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#5FA1CF]" />
                      ) : (
                        <GitHubIcon />
                      )}
                      <span>GitHub</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 my-5">
                    <span className="h-px flex-1 bg-[#E5F1F9]/[0.12]" />
                    <span className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/48">
                      or email
                    </span>
                    <span className="h-px flex-1 bg-[#E5F1F9]/[0.12]" />
                  </div>

                  <form onSubmit={handleLogin} className="space-y-4" noValidate>
                    {error && (
                      <div
                        className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200"
                        role="alert"
                      >
                        {error}
                      </div>
                    )}

                    <div>
                      <label htmlFor="login-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                        Business Email
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="owner@yourshop.in"
                        autoComplete="email"
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label htmlFor="login-password" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                        Password
                      </label>
                      <input
                        id="login-password"
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter password"
                        autoComplete="current-password"
                        className={inputCls}
                      />
                    </div>

                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.97 }}
                      disabled={submitting || !isConfigured}
                      className="btn-shimmer btn-lime-glow w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-55 disabled:cursor-not-allowed text-sm font-bold rounded-xl transition-all cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Signing In…</span>
                        </>
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>
                  </form>
                </motion.div>
              ) : (
                <motion.div
                  key="signup"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.24 }}
                >
                  <h1 className="font-display text-2xl font-semibold text-[#F8FCFF] tracking-tight">
                    Register your repair shop
                  </h1>
                  <p className="text-xs text-[#E5F1F9]/68 mt-1">
                    Create your multi-tenant owner workspace with INR (₹) billing.
                  </p>

                  {/* OAuth Providers */}
                  <div className="grid grid-cols-2 gap-2.5 mt-4">
                    <button
                      type="button"
                      disabled={oauthLoading !== null || !isConfigured}
                      onClick={() => handleOAuth('google')}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0A1810]/85 hover:bg-[#193924]/75 border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {oauthLoading === 'google' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#5FA1CF]" />
                      ) : (
                        <GoogleIcon />
                      )}
                      <span>Google</span>
                    </button>
                    <button
                      type="button"
                      disabled={oauthLoading !== null || !isConfigured}
                      onClick={() => handleOAuth('github')}
                      className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0A1810]/85 hover:bg-[#193924]/75 border border-[#E5F1F9]/[0.16] text-xs font-semibold text-[#F8FCFF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {oauthLoading === 'github' ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#5FA1CF]" />
                      ) : (
                        <GitHubIcon />
                      )}
                      <span>GitHub</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 my-4">
                    <span className="h-px flex-1 bg-[#E5F1F9]/[0.12]" />
                    <span className="text-[11px] uppercase tracking-wider text-[#E5F1F9]/48">
                      or details
                    </span>
                    <span className="h-px flex-1 bg-[#E5F1F9]/[0.12]" />
                  </div>

                  <form onSubmit={handleSignup} className="space-y-3" noValidate>
                    {error && (
                      <div
                        className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200"
                        role="alert"
                      >
                        {error}
                      </div>
                    )}

                    <div>
                      <label htmlFor="signup-business" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                        Business Name *
                      </label>
                      <input
                        id="signup-business"
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g., Deccan Precision Repairs"
                        className={inputCls}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="signup-owner" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                          Owner Name *
                        </label>
                        <input
                          id="signup-owner"
                          type="text"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="Full name"
                          className={inputCls}
                        />
                      </div>

                      <div>
                        <label htmlFor="signup-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                          Business Phone *
                        </label>
                        <input
                          id="signup-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98204 50120"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                        Email Address *
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="desk@yourshop.in"
                        autoComplete="email"
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-address" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                        Shop Address (optional)
                      </label>
                      <input
                        id="signup-address"
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street, Locality, City"
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-password" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                        Password *
                      </label>
                      <input
                        id="signup-password"
                        type="password"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        autoComplete="new-password"
                        className={inputCls}
                      />
                    </div>

                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.97 }}
                      disabled={submitting || !isConfigured}
                      className="btn-shimmer btn-lime-glow w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-55 disabled:cursor-not-allowed text-sm font-bold rounded-xl transition-all cursor-pointer mt-1"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Creating Workspace…</span>
                        </>
                      ) : (
                        <>
                          <span>Create Shop Workspace</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-5 pt-4 border-t border-[#E5F1F9]/[0.1] flex items-center justify-between text-xs text-[#E5F1F9]/55">
              <span>{mode === 'login' ? 'New to RepairProof?' : 'Already registered?'}</span>
              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                className="text-[#5FA1CF] hover:text-[#9AC44B] font-semibold transition-colors cursor-pointer"
              >
                {mode === 'login' ? 'Create shop workspace' : 'Sign in instead'}
              </button>
            </div>
          </motion.div>
        </section>
      </main>
    </div>
  );
}
