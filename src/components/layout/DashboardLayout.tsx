import { motion } from 'framer-motion';
import {
  BarChart3,
  BellRing,
  BookOpen,
  CalendarClock,
  ClipboardList,
  CreditCard,
  ExternalLink,
  GitBranch,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppContext';
import { useAuth } from '../../contexts/AuthContext';
import { checkIsPlatformAdmin } from '../../services/phase11Service';
import { formatRoleLabel, isNavVisibleForRole } from '../../utils/authHelpers';
import { PageTransition } from '../ui/MotionPrimitives';
import { RepairProofLogo } from '../ui/RepairProofLogo';

interface NavItem {
  label: string;
  to: string;
  Icon: ComponentType<{ className?: string }>;
  end?: boolean;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', Icon: LayoutDashboard, end: true },
  { label: 'Repair Jobs', to: '/dashboard/jobs', Icon: ClipboardList },
  { label: 'Inventory', to: '/dashboard/inventory', Icon: Package },
  { label: 'Day-Book', to: '/dashboard/daybook', Icon: BookOpen, ownerOnly: true },
  { label: 'Suppliers', to: '/dashboard/suppliers', Icon: Truck, ownerOnly: true },
  { label: 'Reminders', to: '/dashboard/reminders', Icon: BellRing, ownerOnly: true },
  { label: 'Drop-off Bookings', to: '/dashboard/bookings', Icon: CalendarClock, ownerOnly: true },
  { label: 'Customers', to: '/dashboard/customers', Icon: Users },
  { label: 'Technicians', to: '/dashboard/technicians', Icon: Wrench, ownerOnly: true },
  { label: 'Reports', to: '/dashboard/reports', Icon: BarChart3, ownerOnly: true },
  { label: 'Billing & Plan', to: '/dashboard/billing', Icon: CreditCard, ownerOnly: true },
  { label: 'Support / Contact Us', to: '/dashboard/support', Icon: LifeBuoy },
  { label: 'Settings', to: '/dashboard/settings', Icon: Settings, ownerOnly: true },
];

function getPageTitle(pathname: string): string {
  if (pathname === '/dashboard') return 'Dashboard';
  if (pathname === '/dashboard/jobs/new') return 'New Repair Job';
  if (pathname.startsWith('/dashboard/jobs/')) return 'Repair Job Detail';
  if (pathname === '/dashboard/jobs') return 'Repair Jobs';
  if (pathname === '/dashboard/inventory') return 'Inventory';
  if (pathname === '/dashboard/daybook') return 'Day-Book';
  if (pathname === '/dashboard/suppliers') return 'Suppliers & Ledger';
  if (pathname === '/dashboard/reminders') return 'Service Reminders';
  if (pathname === '/dashboard/bookings') return 'Drop-off Bookings';
  if (pathname.startsWith('/dashboard/customers/')) return 'Customer Profile';
  if (pathname === '/dashboard/customers') return 'Customers';
  if (pathname === '/dashboard/technicians') return 'Technicians';
  if (pathname === '/dashboard/reports') return 'Reports';
  if (pathname === '/dashboard/billing') return 'Billing & Plan';
  if (pathname === '/dashboard/support') return 'Support / Contact Us';
  if (pathname === '/dashboard/settings') return 'Settings';
  if (pathname === '/super-admin') return 'Super Admin';
  return 'RepairProof';
}

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { business, jobs, activeActorName } = useAppState();
  const { role, user, activeBusiness, memberships, switchBusiness, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const pageTitle = getPageTitle(location.pathname);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIsPlatformAdmin(false);
      return;
    }
    checkIsPlatformAdmin()
      .then((res) => {
        if (active) setIsPlatformAdmin(res.isAdmin);
      })
      .catch(() => {
        if (active) setIsPlatformAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const visibleNav = NAV_ITEMS.filter((item) =>
    isNavVisibleForRole(role, item.ownerOnly)
  );

  const sampleTrackToken = jobs[1]?.trackingToken ?? jobs[0]?.trackingToken ?? 'rp-2026-0002';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0E2115] to-[#0E2115] text-[#E5F1F9] flex overflow-x-clip relative">
      {/* Subtle Light River ambient glow + grain behind dashboard */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-36 left-52 w-[620px] h-[340px] rounded-full blur-[110px]"
          style={{
            background:
              'linear-gradient(120deg, rgba(94,134,71,0.28) 0%, rgba(95,161,207,0.22) 60%, transparent 100%)',
          }}
        />
        <div
          className="absolute bottom-0 right-0 w-[520px] h-[320px] rounded-full blur-[110px]"
          style={{
            background:
              'radial-gradient(circle, rgba(154,196,75,0.14) 0%, rgba(25,57,36,0.2) 55%, transparent 80%)',
          }}
        />
        <div className="bg-river-grain absolute inset-0" />
      </div>

      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#07120B]/75 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Translucent Pine Glass Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0E2115]/78 backdrop-blur-2xl border-r border-[#E5F1F9]/[0.14] flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5F1F9]/[0.12] shrink-0">
          <Link to="/" className="shrink-0">
            <RepairProofLogo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-[#E5F1F9]/70 hover:text-[#F8FCFF] hover:bg-[#E5F1F9]/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Business identity strip */}
        <div className="px-5 py-4 border-b border-[#E5F1F9]/[0.12]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#5E8647]/30 border border-[#9AC44B]/40 flex items-center justify-center text-xs font-semibold text-[#E5F1F9] shrink-0">
              {business.logoInitials}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#F8FCFF] leading-snug truncate">
                {business.name}
              </p>
              <p className="text-xs text-[#E5F1F9]/55 truncate mt-0.5">
                {business.city}, {business.state}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
          {visibleNav.map(({ label, to, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className="relative block"
            >
              {({ isActive }) => (
                <div
                  className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#F8FCFF]'
                      : 'text-[#E5F1F9]/68 hover:text-[#F8FCFF] hover:bg-[#E5F1F9]/[0.06]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebarActive"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#5E8647]/40 via-[#193924]/75 to-[#5FA1CF]/22 border border-[#9AC44B]/40 shadow-[0_0_22px_rgba(154,196,75,0.16)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#9AC44B]' : 'text-[#E5F1F9]/52'
                    }`}
                  />
                  <span className="relative z-10">{label}</span>
                </div>
              )}
            </NavLink>
          ))}

          {isPlatformAdmin && (
            <div className="pt-3 mt-3 border-t border-[#E5F1F9]/[0.12]">
              <NavLink
                to="/super-admin"
                onClick={() => setSidebarOpen(false)}
                className="relative block"
              >
                {({ isActive }) => (
                  <div
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap border ${
                      isActive
                        ? 'bg-[#9AC44B]/18 border-[#9AC44B]/45 text-[#F8FCFF]'
                        : 'border-[#5FA1CF]/25 bg-[#5FA1CF]/10 text-[#5FA1CF] hover:bg-[#5FA1CF]/18 hover:text-[#F8FCFF]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#9AC44B]" />
                    <span>Super Admin</span>
                  </div>
                )}
              </NavLink>
            </div>
          )}

          <div className="pt-4 mt-4 border-t border-[#E5F1F9]/[0.12]">
            <Link
              to={`/track/${sampleTrackToken}`}
              onClick={() => setSidebarOpen(false)}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#E5F1F9]/70 hover:text-[#5FA1CF] hover:bg-[#5FA1CF]/10 transition-colors"
            >
              <span className="truncate">Preview Customer Portal</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>
        </nav>

        {/* Verified signed-in account footer */}
        <div className="px-4 py-3.5 border-t border-[#E5F1F9]/[0.12] bg-[#0E2115]/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#5FA1CF]/18 border border-[#5FA1CF]/40 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 text-[#5FA1CF]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F8FCFF] truncate">{activeActorName}</p>
              <p className="text-[11px] text-[#E5F1F9]/55">{formatRoleLabel(role)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            title="Sign out"
            className="p-1.5 rounded-lg text-[#E5F1F9]/55 hover:text-rose-400 hover:bg-rose-500/12 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-[#0E2115]/75 backdrop-blur-xl border-b border-[#E5F1F9]/[0.14] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#E5F1F9]/70 hover:text-[#F8FCFF] rounded-lg hover:bg-[#E5F1F9]/10 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#E5F1F9]/52">Workspace</span>
              <span className="hidden sm:inline text-[#E5F1F9]/30">/</span>
              <h1 className="font-display font-semibold tracking-tight text-[#F8FCFF] truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {memberships.length >= 2 && (
              <div className="relative flex items-center gap-1.5 rounded-xl border border-[#9AC44B]/40 bg-[#0E2115] px-2.5 py-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[#9AC44B] shrink-0" />
                <select
                  aria-label="Switch active branch"
                  value={activeBusiness?.id ?? ''}
                  onChange={(e) => switchBusiness(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#F8FCFF] focus:outline-none cursor-pointer max-w-[160px] truncate"
                >
                  {memberships.map((m) => (
                    <option key={m.businessId} value={m.businessId} className="bg-[#0E2115] text-[#F8FCFF]">
                      {m.business.branch_label
                        ? `${m.business.name} — ${m.business.branch_label}`
                        : m.business.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#5FA1CF]/15 text-[#E5F1F9] border border-[#5FA1CF]/35 text-xs font-medium whitespace-nowrap">
              {formatRoleLabel(role)}
            </span>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
              <Link
                to="/dashboard/jobs/new"
                className="btn-shimmer btn-lime-glow hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Repair</span>
              </Link>
            </motion.div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <PageTransition key={location.pathname}>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
