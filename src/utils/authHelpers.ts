import type { UserRole } from '../types';

export interface PendingWorkspaceDraft {
  businessName: string;
  phone: string;
  email: string;
  address?: string;
}

/**
 * Pure authorization check matching ProtectedRoute allowedRoles behavior.
 * UI checks improve UX only; real enforcement runs via Supabase RLS.
 */
export function hasRequiredRole(
  role: UserRole | null,
  allowedRoles?: UserRole[]
): boolean {
  if (!role) return false;
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(role);
}

/**
 * Determine whether a navigation item should be displayed for the verified membership role.
 */
export function isNavVisibleForRole(
  role: UserRole | null,
  ownerOnly?: boolean
): boolean {
  if (!ownerOnly) return true;
  return role === 'owner';
}

/**
 * Produce a safe display label for a verified workspace role.
 */
export function formatRoleLabel(role: UserRole | null): string {
  if (role === 'owner') return 'Owner';
  if (role === 'technician') return 'Technician';
  return 'Unassigned';
}

/**
 * Map Supabase auth error messages to concise, friendly copy.
 */
export function formatAuthErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address using the verification link sent to your inbox.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('rate limit')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  return message || 'Authentication request failed. Please try again.';
}

/**
 * Validate owner signup payload before hitting Supabase Auth.
 */
export function validateOwnerSignup(input: {
  fullName: string;
  businessName: string;
  phone: string;
  email: string;
  password: string;
}): string | null {
  if (input.fullName.trim().length < 2) {
    return 'Please enter the owner full name.';
  }
  if (input.businessName.trim().length < 2) {
    return 'Please enter a business name (at least 2 characters).';
  }
  if (input.phone.trim().length < 8) {
    return 'Please enter a valid business phone number.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return 'Please enter a valid email address.';
  }
  if (input.password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  return null;
}
