import type { Request } from 'express';
import type { Permission, Role } from './rbac';

export interface AuthContext {
  userId: string;
  tokenHash: string;
  /** Filled by PermissionsGuard; the session guard does not load roles. */
  roles?: Role[];
  permissions?: Permission[];
}

export interface AuthenticatedRequest extends Request {
  auth: AuthContext;
}
