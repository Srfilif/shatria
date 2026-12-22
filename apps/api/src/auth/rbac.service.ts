import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  type Permission,
  type Role,
  isRole,
  normalizeRole,
  permissionsForRoles,
} from './rbac';

/**
 * Reads and writes role assignments. `user_roles` is the source of truth;
 * `users.role` is kept as a mirror because the admin list and older code read
 * it. An account without rows falls back to the mirror, so the migration does
 * not have to run before the API can answer.
 */
@Injectable()
export class RbacService {
  constructor(private readonly prisma: PrismaService) {}

  async rolesOf(userId: string): Promise<Role[]> {
    const rows = await this.prisma.userRole.findMany({
      where: { userId },
      select: { role: true },
    });
    if (rows.length) {
      const roles = new Set<Role>();
      for (const row of rows) roles.add(normalizeRole(row.role));
      return [...roles];
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user ? [normalizeRole(user.role)] : [];
  }

  async permissionsOf(userId: string): Promise<Permission[]> {
    return permissionsForRoles(await this.rolesOf(userId));
  }

  /** Replace every role of an account and refresh the mirror column. */
  async setRoles(userId: string, roles: Role[], actorId: string | null, mirror: string): Promise<void> {
    const wanted = [...new Set(roles.filter(isRole))];
    await this.prisma.$transaction(async tx => {
      await tx.userRole.deleteMany({ where: { userId, role: { notIn: wanted } } });
      for (const role of wanted) {
        await tx.userRole.upsert({
          where: { userId_role: { userId, role } },
          update: {},
          create: { userId, role, assignedById: actorId, assignedAt: new Date() },
        });
      }
      await tx.user.update({ where: { id: userId }, data: { role: mirror } });
    });
  }

  /** Add one role without touching the others (registration, backfill). */
  async addRole(userId: string, role: Role): Promise<void> {
    await this.prisma.userRole.upsert({
      where: { userId_role: { userId, role } },
      update: {},
      create: { userId, role, assignedAt: new Date() },
    });
  }
}
