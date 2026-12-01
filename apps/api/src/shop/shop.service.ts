import { Injectable } from '@nestjs/common';
import { ApiError, unauthorized } from '../common/api-error';
import { accountPayload } from '../common/payload';
import { requireString } from '../common/validation';
import { DEFAULT_LOADOUT, itemById } from '../domain/catalogue';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShopService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    return accountPayload(this.prisma, userId);
  }

  async purchase(userId: string, itemIdInput: unknown) {
    const itemId = requireString(itemIdInput, 'itemId', { min: 2, max: 64 });
    const item = itemById(itemId);
    if (!item) throw new ApiError(404, 'item_not_found', 'That shop item does not exist.');
    if (item.free || item.price === 0) {
      throw new ApiError(400, 'not_purchasable', 'That item is already free.');
    }

    const at = new Date();

    await this.prisma.$transaction(async tx => {
      const account = await tx.account.findUnique({ where: { userId } });
      if (!account) throw unauthorized();

      const owned = await tx.inventoryItem.findUnique({
        where: { userId_itemId: { userId, itemId } },
      });
      if (owned) throw new ApiError(409, 'already_owned', 'You already own that item.');
      if (account.coins < item.price) {
        throw new ApiError(402, 'insufficient_coins', 'Not enough coins for that item.');
      }

      await tx.account.update({
        where: { userId },
        data: { coins: { decrement: item.price }, updatedAt: at },
      });
      await tx.inventoryItem.create({ data: { userId, itemId, acquiredAt: at } });
      await tx.ledgerEntry.create({
        data: { userId, kind: 'purchase', ref: itemId, coins: -item.price, createdAt: at },
      });
    });

    return { ...(await accountPayload(this.prisma, userId)), purchased: itemId };
  }

  async equip(userId: string, itemIdInput: unknown) {
    const itemId = requireString(itemIdInput, 'itemId', { min: 2, max: 64 });
    const item = itemById(itemId);
    if (!item) throw new ApiError(404, 'item_not_found', 'That shop item does not exist.');

    const owned = await this.prisma.inventoryItem.findUnique({
      where: { userId_itemId: { userId, itemId } },
    });
    if (!owned) throw new ApiError(403, 'not_owned', 'Buy that item before equipping it.');

    const current = (await this.prisma.loadout.findUnique({ where: { userId } })) ?? DEFAULT_LOADOUT;
    const next = {
      board: item.slot === 'board' ? item.id : current.board || DEFAULT_LOADOUT.board,
      pieces: item.slot === 'pieces' ? item.id : current.pieces || DEFAULT_LOADOUT.pieces,
      avatar: item.slot === 'avatar' ? item.id : current.avatar || DEFAULT_LOADOUT.avatar,
    };

    await this.prisma.$transaction(async tx => {
      await tx.loadout.upsert({
        where: { userId },
        create: { userId, ...next },
        update: next,
      });
      if (item.kind === 'avatar') {
        await tx.user.update({ where: { id: userId }, data: { avatar: item.emoji ?? '♟' } });
      }
    });

    return { ...(await accountPayload(this.prisma, userId)), equipped: itemId };
  }
}
