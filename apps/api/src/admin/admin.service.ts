import { Injectable } from '@nestjs/common';
import type { AdminAudit, Prisma, User } from '@prisma/client';
import { ApiError } from '../common/api-error';
import { assertPasswordPolicy } from '../auth/password-policy';
import { hashPassword } from '../auth/passwords';
import { normalizeRole, permissionsForRoles } from '../auth/rbac';
import { RbacService } from '../auth/rbac.service';
import { PrismaService } from '../prisma/prisma.service';
import { SetPasswordDto, UpdateUserDto } from './dto';

const ROLES = ['learner', 'user', 'admin', 'super_admin'] as const;
/** Both staff roles count for the "never zero admins" rule. */
const STAFF_ROLES = ['admin', 'super_admin'] as const;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

type UserWithStats = User & {
  account: { xp: number; coins: number; rating: number; tacticsRating: number; gamesPlayed: number; wins: number; lessonsCompleted: number; lastActiveDay: string | null } | null;
  _count: { sessions: number };
};

/**
 * Staff operations. Every method assumes PermissionsGuard already ran: the
 * caller is signed in and holds a staff role. The rules below protect the
 * panel from its own admins (no self-lockout, never zero admins) and every
 * change is written to `admin_audit`.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rbac: RbacService,
  ) {}

  /** One round of numbers for the panel header. */
  async overview() {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const [users, admins, disabled, activeSessions, games, openRooms, newUsers, recent] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: { in: [...STAFF_ROLES] }, disabledAt: null } }),
      this.prisma.user.count({ where: { disabledAt: { not: null } } }),
      this.prisma.session.count({ where: { expiresAt: { gt: now } } }),
      this.prisma.game.count(),
      this.prisma.room.count({ where: { status: { in: ['waiting', 'playing'] } } }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.adminAudit.findMany({ orderBy: { id: 'desc' }, take: 6 }),
    ]);

    return {
      users,
      admins,
      disabled,
      activeSessions,
      games,
      openRooms,
      newUsers,
      recentAudit: recent.map(serializeAudit),
    };
  }

  /** Paginated account list with search by email, name, handle or id. */
  async users(query: { q?: unknown; role?: unknown; limit?: unknown; offset?: unknown }) {
    const term = typeof query.q === 'string' ? query.q.trim() : '';
    const role = typeof query.role === 'string' ? query.role : '';

    const limit = parseLimit(query.limit, DEFAULT_LIMIT);
    const offset = parseOffset(query.offset);

    const where: Prisma.UserWhereInput = {};
    if (term) {
      where.OR = [
        { email: { contains: term, mode: 'insensitive' } },
        { displayName: { contains: term, mode: 'insensitive' } },
        { handle: { contains: term, mode: 'insensitive' } },
        { id: term },
      ];
    }
    if (ROLES.includes(role as (typeof ROLES)[number])) {
      where.role = role;
    } else if (role === 'suspended') {
      where.disabledAt = { not: null };
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          account: {
            select: {
              xp: true,
              coins: true,
              rating: true,
              tacticsRating: true,
              gamesPlayed: true,
              wins: true,
              lessonsCompleted: true,
              lastActiveDay: true,
            },
          },
          _count: { select: { sessions: true } },
        },
      }),
    ]);

    return { total, limit, offset, items: rows.map(serializeUserRow) };
  }

  /** Change a role and/or suspend or restore an account. */
  async updateUser(actorId: string, targetId: string, dto: UpdateUserDto) {
    const actor = await this.staff(actorId);
    const target = await this.findUser(targetId);

    if (target.id === actor.id) {
      throw new ApiError(403, 'cannot_modify_self', 'You cannot change your own role or suspend yourself.');
    }

    const changes: Array<{ action: string; detail: Record<string, unknown> }> = [];
    const data: Prisma.UserUpdateInput = {};
    let closeSessions = false;
    let nextRole: string | null = null;

    if (dto.role !== undefined && dto.role !== target.role) {
      await this.assertCanAssignRole(actor.id, target.role, dto.role);
      if (normalizeRole(target.role) === 'admin' && target.disabledAt === null) {
        await this.assertNotLastAdmin(target.id);
      }
      nextRole = dto.role;
      changes.push({ action: 'user.role', detail: { from: target.role, to: dto.role } });
    }

    if (dto.disabled !== undefined) {
      const willDisable = dto.disabled && target.disabledAt === null;
      const willRestore = !dto.disabled && target.disabledAt !== null;
      if (willDisable) {
        if (normalizeRole(target.role) !== 'user') await this.assertNotLastAdmin(target.id);
        data.disabledAt = new Date();
        // `disabled_at` stays the guard's mirror; `status` is the new state.
        data.status = 'suspended';
        closeSessions = true;
        changes.push({ action: 'user.suspend', detail: {} });
      } else if (willRestore) {
        data.disabledAt = null;
        data.status = 'active';
        changes.push({ action: 'user.restore', detail: {} });
      }
    }

    if (!changes.length) return serializeUserRow(await this.reload(target.id));

    await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: target.id }, data });
      if (closeSessions) await tx.session.deleteMany({ where: { userId: target.id } });
    });

    if (nextRole) {
      // `user_roles` is the source of truth; `users.role` is the mirror and it
      // already received the same value in the update above.
      await this.rbac.setRoles(target.id, [normalizeRole(nextRole)], actor.id, nextRole);
    }

    await this.writeAudit(actor, changes, target);
    return serializeUserRow(await this.reload(target.id));
  }

  /** Staff sets a new password; every session of that account is closed. */
  async setPassword(actorId: string, targetId: string, dto: SetPasswordDto) {
    const actor = await this.staff(actorId);
    const target = await this.findUser(targetId);
    const password = assertPasswordPolicy(dto.password, target.email);
    const hash = await hashPassword(password);
    const salt = '';

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: target.id },
        data: { passwordHash: hash, passwordSalt: salt, passwordChangedAt: new Date() },
      }),
      this.prisma.session.deleteMany({ where: { userId: target.id } }),
    ]);

    await this.writeAudit(actor, [{ action: 'user.password', detail: {} }], target);
    return { ok: true };
  }

  /** Close every session of an account without touching its data. */
  async revokeSessions(actorId: string, targetId: string) {
    const actor = await this.staff(actorId);
    const target = await this.findUser(targetId);
    const result = await this.prisma.session.deleteMany({ where: { userId: target.id } });
    await this.writeAudit(actor, [{ action: 'user.signout', detail: { sessions: result.count } }], target);
    return { ok: true, sessions: result.count };
  }

  /** Delete an account and all of its rows. The audit entry stays. */
  async deleteUser(actorId: string, targetId: string) {
    const actor = await this.staff(actorId);
    const target = await this.findUser(targetId);

    if (target.id === actor.id) {
      throw new ApiError(403, 'cannot_modify_self', 'You cannot delete your own account from the panel.');
    }
    if (normalizeRole(target.role) !== 'user' && target.disabledAt === null) {
      await this.assertNotLastAdmin(target.id);
    }

    await this.prisma.user.delete({ where: { id: target.id } });
    await this.writeAudit(actor, [{ action: 'user.delete', detail: {} }], target);
    return { ok: true };
  }

  /** Latest staff actions, newest first. */
  async auditLog(limitValue: unknown) {
    const rows = await this.prisma.adminAudit.findMany({
      orderBy: { id: 'desc' },
      take: parseLimit(limitValue, 50),
    });
    return { items: rows.map(serializeAudit) };
  }

  // ---------------------------------------------------------------------------

  private async staff(actorId: string): Promise<User> {
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (!actor || actor.disabledAt) {
      throw new ApiError(403, 'forbidden', 'Administrator access required.');
    }
    const roles = await this.rbac.rolesOf(actor.id);
    if (!permissionsForRoles(roles).includes('admin.access')) {
      throw new ApiError(403, 'forbidden', 'Administrator access required.');
    }
    return actor;
  }

  /**
   * Only a super administrator may change staff roles. A normal administrator
   * can promote or demote players, never another administrator.
   */
  private async assertCanAssignRole(actorId: string, from: string, to: string): Promise<void> {
    const permissions = permissionsForRoles(await this.rbac.rolesOf(actorId));
    if (permissions.includes('roles.manage')) return;
    if (normalizeRole(from) !== 'user' || normalizeRole(to) !== 'user') {
      throw new ApiError(
        403,
        'forbidden',
        'Only a super administrator can change staff roles.',
      );
    }
  }

  private async findUser(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new ApiError(404, 'not_found', 'That account does not exist.');
    return user;
  }

  /** Refuse an action that would leave the panel with zero active admins. */
  private async assertNotLastAdmin(userId: string): Promise<void> {
    const others = await this.prisma.user.count({
      where: { role: { in: [...STAFF_ROLES] }, disabledAt: null, id: { not: userId } },
    });
    if (others === 0) {
      throw new ApiError(
        409,
        'last_admin',
        'This is the last active administrator. Promote another account first.',
      );
    }
  }

  private async reload(id: string): Promise<UserWithStats> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        account: {
          select: {
            xp: true,
            coins: true,
            rating: true,
            tacticsRating: true,
            gamesPlayed: true,
            wins: true,
            lessonsCompleted: true,
            lastActiveDay: true,
          },
        },
        _count: { select: { sessions: true } },
      },
    });
    if (!user) throw new ApiError(404, 'not_found', 'That account does not exist.');
    return user;
  }

  private async writeAudit(
    actor: User,
    changes: Array<{ action: string; detail: Record<string, unknown> }>,
    target: User,
  ): Promise<void> {
    await this.prisma.adminAudit.createMany({
      data: changes.map(change => ({
        actorId: actor.id,
        actorEmail: actor.email,
        action: change.action,
        targetId: target.id,
        targetEmail: target.email,
        detail: change.detail as Prisma.InputJsonValue,
        createdAt: new Date(),
      })),
    });
  }
}

function parseLimit(value: unknown, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(1, Math.min(MAX_LIMIT, Math.round(number)));
}

function parseOffset(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(1_000_000, Math.round(number));
}

function serializeUserRow(user: UserWithStats) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatar: user.avatar,
    role: user.role,
    status: user.status,
    handle: user.handle,
    createdAt: user.createdAt,
    disabledAt: user.disabledAt,
    sessions: user._count.sessions,
    stats: user.account
      ? {
          xp: user.account.xp,
          coins: user.account.coins,
          rating: user.account.rating,
          tacticsRating: user.account.tacticsRating,
          gamesPlayed: user.account.gamesPlayed,
          wins: user.account.wins,
          lessonsCompleted: user.account.lessonsCompleted,
          lastActiveDay: user.account.lastActiveDay,
        }
      : null,
  };
}

function serializeAudit(row: AdminAudit) {
  return {
    id: row.id,
    actorEmail: row.actorEmail,
    action: row.action,
    targetEmail: row.targetEmail,
    detail: row.detail,
    at: row.createdAt,
  };
}
