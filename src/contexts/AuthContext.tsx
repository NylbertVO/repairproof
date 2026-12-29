import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { DbBusiness } from '../types/database';
import type { UserRole } from '../types';
import { formatAuthErrorMessage } from '../utils/authHelpers';

export interface SignUpOwnerInput {
  fullName: string;
  businessName: string;
  phone: string;
  email: string;
  password: string;
  address?: string;
}

export interface SignUpOwnerResult {
  error: string | null;
  requiresEmailConfirmation: boolean;
}

export interface CreateWorkspaceInput {
  businessName: string;
  phone: string;
  email: string;
  address?: string;
}

export interface BusinessMembership {
  businessId: string;
  role: UserRole;
  business: DbBusiness;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  activeBusiness: DbBusiness | null;
  memberships: BusinessMembership[];
  role: UserRole | null;
  workspaceLoading: boolean;
  isPlatformAdmin: boolean;
  platformAdminLoading: boolean;
  authError: string | null;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: string | null; isPlatformAdmin: boolean }>;
  signInWithOAuth: (provider: 'google' | 'github') => Promise<{ error: string | null }>;
  signUpOwner: (input: SignUpOwnerInput) => Promise<SignUpOwnerResult>;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<{ error: string | null }>;
  switchBusiness: (businessId: string) => void;
  registerLocalBranch: (branch: DbBusiness) => void;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ACTIVE_BUSINESS_STORAGE_KEY = 'repairproof_active_business_id_v1';

interface JoinedMembershipRow {
  role: UserRole;
  business_id: string;
  businesses: DbBusiness | null;
}

function readPreferredBusinessId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BUSINESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function savePreferredBusinessId(businessId: string | null): void {
  try {
    if (businessId) window.localStorage.setItem(ACTIVE_BUSINESS_STORAGE_KEY, businessId);
    else window.localStorage.removeItem(ACTIVE_BUSINESS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState<boolean>(false);
  const [platformAdminLoading, setPlatformAdminLoading] = useState<boolean>(isSupabaseConfigured);
  const [activeBusiness, setActiveBusiness] = useState<DbBusiness | null>(null);
  const [memberships, setMemberships] = useState<BusinessMembership[]>([]);
  const [role, setRole] = useState<UserRole | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const provisioningRef = useRef(false);

  const clearWorkspaceState = useCallback(() => {
    setActiveBusiness(null);
    setMemberships([]);
    setRole(null);
    setIsPlatformAdmin(false);
    setPlatformAdminLoading(false);
    setAuthError(null);
    savePreferredBusinessId(null);
  }, []);

  const checkPlatformAdminStatus = useCallback(async (currentUser: User | null): Promise<boolean> => {
    if (!supabase || !currentUser) {
      setIsPlatformAdmin(false);
      setPlatformAdminLoading(false);
      return false;
    }

    setPlatformAdminLoading(true);
    try {
      const { data, error } = await supabase.rpc('is_platform_admin');
      const verified = !error && Boolean(data);
      setIsPlatformAdmin(verified);
      return verified;
    } catch {
      setIsPlatformAdmin(false);
      return false;
    } finally {
      setPlatformAdminLoading(false);
    }
  }, []);

  const loadMembership = useCallback(async (currentUser: User | null) => {
    if (!supabase || !currentUser) {
      clearWorkspaceState();
      return;
    }

    setWorkspaceLoading(true);
    setAuthError(null);

    try {
      let queryResult = await supabase
        .from('business_members')
        .select(
          'role, business_id, businesses (id, name, slug, phone, email, address, city, state, pincode, logo_url, currency, parent_business_id, branch_label, created_at)'
        )
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: true });

      if (queryResult.error && (queryResult.error.code === '42703' || queryResult.error.code === 'PGRST204')) {
        queryResult = (await supabase
          .from('business_members')
          .select('role, business_id, businesses (id, name, slug, phone, email, address, logo_url, currency, created_at)')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: true })) as typeof queryResult;
      }

      const { data, error } = queryResult;

      if (error) {
        setAuthError(formatAuthErrorMessage(error.message));
        setActiveBusiness(null);
        setMemberships([]);
        setRole(null);
        return;
      }

      const rows = ((data ?? []) as unknown as JoinedMembershipRow[]).filter(
        (r) => r?.businesses && (r.role === 'owner' || r.role === 'technician')
      );

      if (rows.length > 0) {
        const list: BusinessMembership[] = rows.map((r) => ({
          businessId: r.business_id,
          role: r.role,
          business: r.businesses!,
        }));
        setMemberships(list);
        const preferredId = readPreferredBusinessId();
        const selected =
          (preferredId ? list.find((m) => m.businessId === preferredId) : null) ?? list[0];
        setActiveBusiness(selected.business);
        setRole(selected.role);
        savePreferredBusinessId(selected.businessId);
        return;
      }

      // If no membership exists yet and the user signed up with pending workspace metadata,
      // finish creating the workspace atomically via the SECURITY DEFINER RPC.
      // Security note: metadata only carries display fields (name/phone/address);
      // the RPC enforces auth.uid() and assigns 'owner' strictly server-side.
      const pendingMeta = currentUser.user_metadata as Record<string, unknown> | undefined;
      const pendingName =
        typeof pendingMeta?.pending_business_name === 'string'
          ? pendingMeta.pending_business_name.trim()
          : '';

      if (pendingName.length >= 2 && !provisioningRef.current) {
        provisioningRef.current = true;
        try {
          const { data: createdBiz, error: rpcError } = await supabase.rpc(
            'create_business_workspace',
            {
              p_name: pendingName,
              p_phone:
                typeof pendingMeta?.pending_business_phone === 'string'
                  ? pendingMeta.pending_business_phone
                  : '',
              p_email: currentUser.email ?? '',
              p_address:
                typeof pendingMeta?.pending_business_address === 'string'
                  ? pendingMeta.pending_business_address
                  : '',
            }
          );

          if (!rpcError && createdBiz) {
            // Clear pending flag from user metadata after successful creation.
            await supabase.auth.updateUser({
              data: {
                pending_business_name: null,
                pending_business_phone: null,
                pending_business_address: null,
              },
            });

            // Re-read verified membership from database (never assume role on client).
            const { data: verified } = await supabase
              .from('business_members')
              .select(
                'role, business_id, businesses (id, name, slug, phone, email, address, logo_url, currency, created_at)'
              )
              .eq('user_id', currentUser.id)
              .order('created_at', { ascending: true })
              .limit(1);

            const verifiedRow =
              (verified?.[0] as unknown as JoinedMembershipRow | undefined) ?? null;
            if (verifiedRow?.businesses) {
              setActiveBusiness(verifiedRow.businesses);
              setRole(verifiedRow.role);
              return;
            }
          } else if (rpcError) {
            setAuthError(formatAuthErrorMessage(rpcError.message));
          }
        } finally {
          provisioningRef.current = false;
        }
      }

      setActiveBusiness(null);
      setRole(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load workspace membership.';
      setAuthError(formatAuthErrorMessage(msg));
      setActiveBusiness(null);
      setRole(null);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [clearWorkspaceState]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      setPlatformAdminLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session: initialSession } }) => {
        if (!isMounted) return;
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        if (initialSession?.user) {
          await Promise.all([
            loadMembership(initialSession.user),
            checkPlatformAdminStatus(initialSession.user),
          ]);
        } else {
          setIsPlatformAdmin(false);
          setPlatformAdminLoading(false);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        void loadMembership(nextSession.user);
        void checkPlatformAdminStatus(nextSession.user);
      } else {
        clearWorkspaceState();
      }
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadMembership, checkPlatformAdminStatus, clearWorkspaceState]);

  const signIn = async (
    email: string,
    password: string
  ): Promise<{ error: string | null; isPlatformAdmin: boolean }> => {
    if (!supabase) {
      return {
        error:
          'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.',
        isPlatformAdmin: false,
      };
    }

    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return { error: formatAuthErrorMessage(error.message), isPlatformAdmin: false };
    }

    setSession(data.session);
    setUser(data.user);
    let adminFlag = false;
    if (data.user) {
      const [, checkedAdmin] = await Promise.all([
        loadMembership(data.user),
        checkPlatformAdminStatus(data.user),
      ]);
      adminFlag = checkedAdmin;
    }
    return { error: null, isPlatformAdmin: adminFlag };
  };

  const signInWithOAuth = async (
    provider: 'google' | 'github'
  ): Promise<{ error: string | null }> => {
    if (!supabase) {
      return {
        error:
          'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.',
      };
    }

    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (error) {
      return { error: formatAuthErrorMessage(error.message) };
    }
    return { error: null };
  };

  const signUpOwner = async (
    input: SignUpOwnerInput
  ): Promise<SignUpOwnerResult> => {
    if (!supabase) {
      return {
        error:
          'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.',
        requiresEmailConfirmation: false,
      };
    }

    setAuthError(null);

    // Note: Never pass role or business_id in signup metadata.
    // The database RPC enforces owner membership server-side strictly for auth.uid().
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        data: {
          full_name: input.fullName.trim(),
          pending_business_name: input.businessName.trim(),
          pending_business_phone: input.phone.trim(),
          pending_business_address: input.address?.trim() ?? '',
        },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });

    if (error) {
      return {
        error: formatAuthErrorMessage(error.message),
        requiresEmailConfirmation: false,
      };
    }

    // If email confirmation is enabled, Supabase returns no active session yet.
    // Once the user confirms and signs in, loadMembership completes create_business_workspace().
    if (!data.session || !data.user) {
      return {
        error: null,
        requiresEmailConfirmation: true,
      };
    }

    setSession(data.session);
    setUser(data.user);

    const { error: rpcError } = await supabase.rpc('create_business_workspace', {
      p_name: input.businessName.trim(),
      p_phone: input.phone.trim(),
      p_email: input.email.trim(),
      p_address: input.address?.trim() ?? '',
    });

    if (rpcError) {
      return {
        error: formatAuthErrorMessage(rpcError.message),
        requiresEmailConfirmation: false,
      };
    }

    await supabase.auth.updateUser({
      data: {
        pending_business_name: null,
        pending_business_phone: null,
        pending_business_address: null,
      },
    });

    await loadMembership(data.user);
    return {
      error: null,
      requiresEmailConfirmation: false,
    };
  };

  const createWorkspace = async (
    input: CreateWorkspaceInput
  ): Promise<{ error: string | null }> => {
    if (!supabase || !user) {
      return { error: 'Please sign in before creating a workspace.' };
    }

    const { error } = await supabase.rpc('create_business_workspace', {
      p_name: input.businessName.trim(),
      p_phone: input.phone.trim(),
      p_email: input.email.trim(),
      p_address: input.address?.trim() ?? '',
    });

    if (error) {
      return { error: formatAuthErrorMessage(error.message) };
    }

    await loadMembership(user);
    return { error: null };
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    clearWorkspaceState();
  };

  const switchBusiness = useCallback(
    (businessId: string) => {
      const target = memberships.find((m) => m.businessId === businessId);
      if (!target) return;
      setActiveBusiness(target.business);
      setRole(target.role);
      savePreferredBusinessId(target.businessId);
    },
    [memberships]
  );

  const registerLocalBranch = useCallback((branch: DbBusiness) => {
    setMemberships((prev) => {
      if (prev.some((m) => m.businessId === branch.id)) return prev;
      return [...prev, { businessId: branch.id, role: 'owner', business: branch }];
    });
  }, []);

  const refreshWorkspace = async () => {
    await loadMembership(user);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        isConfigured: isSupabaseConfigured,
        activeBusiness,
        memberships,
        role,
        workspaceLoading,
        isPlatformAdmin,
        platformAdminLoading,
        authError,
        signIn,
        signInWithOAuth,
        signUpOwner,
        createWorkspace,
        switchBusiness,
        registerLocalBranch,
        signOut,
        refreshWorkspace,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
