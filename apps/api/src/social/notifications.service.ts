import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

export type NotificationKind = 'friend_request' | 'friend_accepted' | 'challenge';

const KEEP_DAYS = 60;
const LIST_LIMIT = 30;

/** In-app notifications. Clients poll `list`; nothing here ever contains an email. */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(userId: string, kind: NotificationKind, data: Record<string, unknown>) {
    await this.prisma.notification.create({
      data: { id: randomUUID(), userId, kind, data: data as object, createdAt: new Date() },
    });
  }

  async list(userId: string) {
    // Old notifications are dropped lazily, so the table cannot grow without bound.
    await this.prisma.notification.deleteMany({
      where: { userId, createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000) } },
    });
    const [unread, rows] = await Promise.all([
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
      }),
    ]);
    return {
      unread,
      items: rows.map(row => ({
        id: row.id,
        kind: row.kind,
        data: row.data,
        read: row.readAt !== null,
        createdAt: row.createdAt,
      })),
    };
  }

  /** Mark some (or all) notifications as read. Only the owner's rows are touched. */
  async markRead(userId: string, ids?: string[]) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids?.length ? { id: { in: ids.slice(0, 100) } } : {}) },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}
