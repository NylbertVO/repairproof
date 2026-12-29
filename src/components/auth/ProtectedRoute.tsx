import { Building2, Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { UserRole } from '../../types';
import { formatRoleLabel, hasRequiredRole } from '../../utils/authHelpers';
import { AuroraBackdrop } from '../ui/MotionPrimitives';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  requirePlatformAdmin?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requirePlatformAdmin = false,
}: ProtectedRouteProps) {
  const {
    user,
    loading,
    workspaceLoading,
    platformAdminLoading,
    isPlatformAdmin,
    activeBusiness,
    role,
    authError,
    createWorkspace,
    signOut,
    refreshWorkspace,
  } = useAuth();
  const location = useLocation();

  const [wsName, setWsName] = useState('');
  const [wsPhone, setWsPhone] = useState('');
  const [wsAddress, setWsAddress] = useState('');
  const [wsError, setWsError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading || workspaceLoading || platformAdminLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex flex-col items-center justify-center gap-3 p-6 relative overflow-hidden">
        <AuroraBackdrop subtle />
        <Loader2 className="relative z-10 w-7 h-7 text-[#9AC44B] animate-spin" />
        <p className="relative z-10 text-sm text-[#E5F1F9]/75">Verifying workspace session…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requirePlatformAdmin) {
    return <>{children}</>;
  }

  if (!activeBusiness || !role) {
    if (isPlatformAdmin) {
      return (
        <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex items-center justify-center p-5 relative overflow-hidden">
          <AuroraBackdrop subtle />
          <div className="relative z-10 w-full max-w-md bg-[#0E2115]/84 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.75)] rounded-2xl p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#9AC44B]/18 border border-[#9AC44B]/40 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7 text-[#9AC44B]" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#5FA1CF]/15 border border-[#5FA1CF]/35 text-[11px] font-bold uppercase tracking-wider text-[#5FA1CF]">
                Platform Authority
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FCFF]">
                You are logged in as Platform Super Admin
              </h1>
              <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">
                Signed in as <span className="text-[#F8FCFF] font-medium">{user.email}</span>. This account manages the RepairProof platform directly and does not require a shop workspace.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                to="/super-admin"
                className="btn-shimmer btn-lime-glow w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all"
              >
                <ShieldCheck className="w-4 h-4" />
                Go to Super Admin Console (/super-admin)
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#E5F1F9]/70 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl border border-[#E5F1F9]/[0.12] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      );
    }
    const handleCreateWorkspace = async (e: FormEvent) => {
      e.preventDefault();
      if (wsName.trim().length < 2) {
        setWsError('Enter a business name (at least 2 characters).');
        return;
      }
      setWsError('');
      setSubmitting(true);
      const res = await createWorkspace({
        businessName: wsName,
        phone: wsPhone,
        email: user.email ?? '',
        address: wsAddress,
      });
      setSubmitting(false);
      if (res.error) {
        setWsError(res.error);
      }
    };

    return (
      <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex items-center justify-center p-5 relative overflow-hidden">
        <AuroraBackdrop subtle />
        <div className="relative z-10 w-full max-w-lg bg-[#0E2115]/78 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.75)] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#9AC44B]/18 border border-[#9AC44B]/40 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#9AC44B]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold tracking-tight text-[#F8FCFF]">
                Complete Workspace Setup
              </h1>
              <p className="text-xs text-[#E5F1F9]/70 mt-1">
                Signed in as <span className="text-[#F8FCFF] font-medium">{user.email}</span>. No business
                membership was found for this account yet.
              </p>
            </div>
          </div>

          {(authError || wsError) && (
            <div
              className="p-3 rounded-xl bg-rose-500/14 border border-rose-400/40 text-xs text-rose-200"
              role="alert"
            >
              {wsError || authError}
            </div>
          )}

          <form onSubmit={handleCreateWorkspace} className="space-y-4">
            <div>
              <label htmlFor="ws-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Business Name *
              </label>
              <input
                id="ws-name"
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="e.g., Deccan Precision Repairs"
                className="w-full px-3.5 py-2.5 bg-[#0E2115]/80 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ws-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Phone Number
                </label>
                <input
                  id="ws-phone"
                  type="tel"
                  value={wsPhone}
                  onChange={(e) => setWsPhone(e.target.value)}
                  placeholder="+91 98204 50120"
                  className="w-full px-3.5 py-2.5 bg-[#0E2115]/80 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all"
                />
              </div>
              <div>
                <label htmlFor="ws-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Address
                </label>
                <input
                  id="ws-addr"
                  type="text"
                  value={wsAddress}
                  onChange={(e) => setWsAddress(e.target.value)}
                  placeholder="City / Shop location"
                  className="w-full px-3.5 py-2.5 bg-[#0E2115]/80 border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void refreshWorkspace()}
                  className="text-xs font-medium text-[#E5F1F9]/68 hover:text-[#F8FCFF] transition-colors cursor-pointer"
                >
                  Re-check Invite
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/68 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="btn-shimmer btn-lime-glow px-4 py-2.5 disabled:opacity-60 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                {submitting ? 'Creating…' : 'Create Shop Workspace'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (!hasRequiredRole(role, allowedRoles)) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#193924] to-[#0E2115] text-[#E5F1F9] flex items-center justify-center p-5 relative overflow-hidden">
        <AuroraBackdrop subtle />
        <div className="relative z-10 w-full max-w-md bg-[#0E2115]/82 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] shadow-2xl rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-500/18 border border-rose-400/40 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F8FCFF]">
            Access Denied
          </h1>
          <p className="text-sm text-[#E5F1F9]/72 leading-relaxed">
            Your verified role (<span className="text-[#F8FCFF] font-medium">{formatRoleLabel(role)}</span>)
            does not have permission to view this section of{' '}
            <span className="text-[#F8FCFF] font-medium">{activeBusiness.name}</span>.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              to="/dashboard"
              className="btn-shimmer btn-lime-glow px-4 py-2 text-sm font-bold rounded-xl transition-all"
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
