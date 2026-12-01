import type { PrismaClient } from '@prisma/client';
import { CATALOGUE, DEFAULT_LOADOUT } from '../domain/catalogue';
import { serializeAccount, serializeUser } from '../domain/economy';
import { unauthorized } from './api-error';

/**
 * The single payload every authenticated endpoint returns. The web client
 * mirrors it; it is the only source for wallet, inventory and loadout.
 */
export async function accountPayload(prisma: PrismaClient, userId: string) {
  const [user, account, loadout, inventory] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.account.findUnique({ where: { userId } }),
    prisma.loadout.findUnique({ where: { userId } }),
    prisma.inventoryItem.findMany({ where: { userId }, orderBy: { acquiredAt: 'asc' } }),
  ]);

  if (!user || !account) throw unauthorized();

  return {
    user: serializeUser(user),
    account: serializeAccount(account),
    loadout: loadout
      ? { board: loadout.board, pieces: loadout.pieces, avatar: loadout.avatar }
      : { ...DEFAULT_LOADOUT },
    inventory: inventory.map(item => item.itemId),
    items: CATALOGUE,
  };
}
