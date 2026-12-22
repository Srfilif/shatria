import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError, unauthorized } from '../common/api-error';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
import type { Permission } from './rbac';
import { permissionsForRoles } from './rbac';
import { RbacService } from './rbac.service';

const PERMISSIONS_KEY = 'rbac:permissions';

/**
 * Declare the permissions a route needs. A method value replaces the class
 * value, so a controller can default to `admin.access` and tighten single
 * routes with `roles.manage`.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * Authenticated + authorized, in one pass. Permissions are read from the
 * database on every request, so removing a role takes effect immediately and
 * a client can never send a role or permission of its own.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly rbac: RbacService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const auth = await this.auth.authenticate(request);
    if (!auth) throw unauthorized();

    const required =
      this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const roles = await this.rbac.rolesOf(auth.userId);
    const permissions = permissionsForRoles(roles);
    (request as AuthenticatedRequest).auth = { ...auth, roles, permissions };

    const missing = required.filter(permission => !permissions.includes(permission));
    if (missing.length) {
      throw new ApiError(403, 'forbidden', `Missing permission: ${missing[0]}.`);
    }
    return true;
  }
}
