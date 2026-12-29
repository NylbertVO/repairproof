import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAuthErrorMessage,
  formatRoleLabel,
  hasRequiredRole,
  isNavVisibleForRole,
  validateOwnerSignup,
} from './authHelpers';

test('hasRequiredRole denies missing role and enforces allowedRoles strictly', () => {
  assert.equal(hasRequiredRole(null), false);
  assert.equal(hasRequiredRole(null, ['owner']), false);
  assert.equal(hasRequiredRole('technician'), true);
  assert.equal(hasRequiredRole('technician', ['owner']), false);
  assert.equal(hasRequiredRole('owner', ['owner']), true);
  assert.equal(hasRequiredRole('owner', ['owner', 'technician']), true);
});

test('isNavVisibleForRole restricts ownerOnly items to verified owners', () => {
  assert.equal(isNavVisibleForRole('owner', true), true);
  assert.equal(isNavVisibleForRole('technician', true), false);
  assert.equal(isNavVisibleForRole(null, true), false);
  assert.equal(isNavVisibleForRole('technician', false), true);
});

test('formatRoleLabel returns clean capitalized labels', () => {
  assert.equal(formatRoleLabel('owner'), 'Owner');
  assert.equal(formatRoleLabel('technician'), 'Technician');
  assert.equal(formatRoleLabel(null), 'Unassigned');
});

test('formatAuthErrorMessage translates common Supabase error strings', () => {
  assert.match(formatAuthErrorMessage('Invalid login credentials'), /incorrect email or password/i);
  assert.match(formatAuthErrorMessage('Email not confirmed'), /confirm your email/i);
  assert.match(formatAuthErrorMessage('User already registered'), /already exists/i);
});

test('validateOwnerSignup validates required owner fields and minimum password length', () => {
  assert.ok(
    validateOwnerSignup({
      fullName: 'R',
      businessName: 'Deccan Repairs',
      phone: '+91 98204 50120',
      email: 'desk@deccanrepairs.in',
      password: 'strongpassword',
    })
  );
  assert.ok(
    validateOwnerSignup({
      fullName: 'Rajesh Deshmukh',
      businessName: 'Deccan Repairs',
      phone: '+91 98204 50120',
      email: 'invalid-email',
      password: 'strongpassword',
    })
  );
  assert.ok(
    validateOwnerSignup({
      fullName: 'Rajesh Deshmukh',
      businessName: 'Deccan Repairs',
      phone: '+91 98204 50120',
      email: 'desk@deccanrepairs.in',
      password: 'short',
    })
  );
  assert.equal(
    validateOwnerSignup({
      fullName: 'Rajesh Deshmukh',
      businessName: 'Deccan Repairs',
      phone: '+91 98204 50120',
      email: 'desk@deccanrepairs.in',
      password: 'StrongPassword123',
    }),
    null
  );
});
