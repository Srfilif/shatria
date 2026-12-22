/**
 * rbac.ts — Role and permission catalogue (phase 4).
 *
 * The catalogue lives in code so a permission cannot exist without a check.
 * Which account holds which role is data (`user_roles`), not code.
 *
 * Roles:
 * - `user`        normal player. `learner` is the old name and maps to it.
 * - `admin`       staff. Can read, suspend, restore, sign out and reset the
 *                 password of other accounts.
 * - `super_admin` everything an admin can do, plus changing staff roles.
 */

export const PERMISSIONS = [
  'admin.access',
  'users.read',
  'users.manage',
  'users.password',
  'users.delete',
  'sessions.revoke',
  'audit.read',
  'roles.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = ['user', 'admin', 'super_admin'] as const;
export type Role = (typeof ROLES)[number];

const ADMIN_PERMISSIONS: Permission[] = [
  'admin.access',
  'users.read',
  'users.manage',
  'users.password',
  'users.delete',
  'sessions.revoke',
  'audit.read',
];

/** A super administrator holds every permission, including future ones. */
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  user: [],
  admin: ADMIN_PERMISSIONS,
  super_admin: PERMISSIONS,
};

/** Old role names stay valid in the database; the mirror column keeps them. */
export function normalizeRole(value: string | null | undefined): Role {
  if (value === 'admin') return 'admin';
  if (value === 'super_admin') return 'super_admin';
  return 'user';
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function permissionsForRoles(roles: Iterable<string>): Permission[] {
  const granted = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[normalizeRole(role)]) granted.add(permission);
  }
  return PERMISSIONS.filter(permission => granted.has(permission));
}

/** Any staff role. Used where a route only needs "is this person staff?". */
export function isStaffRole(role: string | null | undefined): boolean {
  const normalized = normalizeRole(role);
  return normalized === 'admin' || normalized === 'super_admin';
}

/**
 * The strongest staff role of an account, for the mirror column and the admin
 * list. `null` for a normal player.
 */
export function strongestRole(roles: Iterable<string>): Role | null {
  let best: Role | null = null;
  for (const role of roles) {
    const normalized = normalizeRole(role);
    if (normalized === 'super_admin') return 'super_admin';
    if (normalized === 'admin') best = 'admin';
  }
  return best;
}

/** The mirror value written to `users.role`; players keep the legacy name. */
export function mirrorValue(roles: Iterable<string>): string {
  const role = strongestRole(roles);
  if (role === 'super_admin') return 'super_admin';
  if (role === 'admin') return 'admin';
  return 'learner';
}
