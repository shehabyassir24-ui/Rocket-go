import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";

// "المفضلة": a customer saves shops for one-tap access. Only customers; a shop must exist to be saved.

const MAX_FAVORITES = 100;

function assertCustomer(actor: Actor) {
  if (actor.role !== "CUSTOMER") throw new AuthorizationError();
}

export async function isFavoriteShop(userId: string, merchantId: string): Promise<boolean> {
  return (await db.favoriteShop.count({ where: { userId, merchantId } })) > 0;
}

/** Saves the shop, or removes it when already saved. Returns the new state. */
export async function toggleFavoriteShop(actor: Actor, merchantId: string): Promise<{ favorite: boolean }> {
  assertCustomer(actor);
  const removed = await db.favoriteShop.deleteMany({ where: { userId: actor.id, merchantId } });
  if (removed.count > 0) return { favorite: false };
  const shop = await db.merchant.findFirst({ where: { id: merchantId, status: "APPROVED" }, select: { id: true } });
  if (!shop) throw new NotFoundError();
  if ((await db.favoriteShop.count({ where: { userId: actor.id } })) >= MAX_FAVORITES) return { favorite: false };
  try {
    await db.favoriteShop.create({ data: { userId: actor.id, merchantId } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error; // a double tap
  }
  return { favorite: true };
}

/** Saved shop ids, newest first. Shops that stopped being listed simply don't show in the list page. */
export async function listFavoriteShopIds(actor: Actor): Promise<string[]> {
  assertCustomer(actor);
  const rows = await db.favoriteShop.findMany({ where: { userId: actor.id }, orderBy: { createdAt: "desc" }, take: MAX_FAVORITES, select: { merchantId: true } });
  return rows.map((r) => r.merchantId);
}
