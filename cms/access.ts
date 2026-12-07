import type { Access, FieldAccess, PayloadRequest } from 'payload';

/**
 * Access rules shared by every collection.
 * Two kinds of people sign in:
 *   - staff     → `users` collection, with a role
 *   - customers → `customers` collection (the panel)
 */
export const STAFF_ROLES = ['owner', 'admin', 'support', 'billing', 'content'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

type AnyUser = PayloadRequest['user'];

export const isStaffUser = (user: AnyUser): user is NonNullable<AnyUser> & { collection: 'users'; role?: StaffRole } =>
  !!user && user.collection === 'users';

export const isCustomerUser = (user: AnyUser): user is NonNullable<AnyUser> & { collection: 'customers' } =>
  !!user && user.collection === 'customers';

export const staffRole = (user: AnyUser): StaffRole | undefined =>
  isStaffUser(user) ? ((user as { role?: StaffRole }).role ?? undefined) : undefined;

/** Allow staff with any of the given roles. Owners can always do everything. */
export const staff =
  (...roles: StaffRole[]): Access =>
  ({ req }) => {
    const role = staffRole(req.user);
    if (!role) return false;
    return role === 'owner' || roles.length === 0 || roles.includes(role);
  };

export const anyStaff: Access = staff();
/** Staff who work with customers and their data. Website editors (content) are left out on purpose. */
export const customerStaff: Access = staff('support', 'billing', 'admin');
export const ownerOrAdmin: Access = staff('admin');

export const staffField =
  (...roles: StaffRole[]): FieldAccess =>
  ({ req }) => {
    const role = staffRole(req.user);
    return !!role && (role === 'owner' || roles.includes(role));
  };

export const nobody: Access = () => false;
export const everyone: Access = () => true;

/** Field readable by staff only (customers see their records without it): costs, internal errors, supplier ids. */
export const staffOnlyField: FieldAccess = ({ req }) => !!staffRole(req.user);
