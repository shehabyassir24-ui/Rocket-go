import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { getSetting } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";

/**
 * The shop's quick controls, as in delivery-partner apps: stop taking orders for a while ("busy") or until it reopens
 * itself, and the usual preparation time customers see. Pausing does not touch orders already placed.
 */

/** "Until I reopen" is stored as a far-future time so one column covers both. */
export const UNTIL_REOPEN = new Date("2100-01-01T00:00:00Z");
export const PAUSE_CHOICES = [30, 60, 120] as const;

export function isPaused(pausedUntil: Date | null | undefined, at: Date = new Date()): boolean {
  return Boolean(pausedUntil && pausedUntil.getTime() > at.getTime());
}

/** Keep the customer-facing readiness and final order charge in agreement. */
export async function getOrderBalanceRequired(client: Prisma.TransactionClient | typeof db = db): Promise<number> {
  const [minimum, fee] = await Promise.all([getSetting("stars.min_balance_merchant", client), getSetting("orders.merchant_fee_per_order", client)]);
  return Math.max(minimum, fee);
}

async function ownShop(actor: Actor) {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const shop = await db.merchant.findUnique({ where: { ownerId: actor.id }, select: { id: true, pausedUntil: true, prepMinutes: true } });
  if (!shop) throw new NotFoundError();
  return shop;
}

/** minutes = one of PAUSE_CHOICES, "reopen" = until the shop reopens itself, null = taking orders again now. */
export async function setShopPause(actor: Actor, pause: (typeof PAUSE_CHOICES)[number] | "reopen" | null): Promise<void> {
  const shop = await ownShop(actor);
  const until = pause === null ? null : pause === "reopen" ? UNTIL_REOPEN : new Date(Date.now() + pause * 60_000);
  await db.merchant.update({ where: { id: shop.id }, data: { pausedUntil: until } });
  await writeAudit({ actorId: actor.id, action: until ? "SHOP_PAUSED" : "SHOP_RESUMED", entityType: "Merchant", entityId: shop.id, before: { pausedUntil: shop.pausedUntil }, after: { pausedUntil: until } });
}

export async function setPrepMinutes(actor: Actor, minutes: number | null): Promise<{ ok: boolean }> {
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)) return { ok: false };
  const shop = await ownShop(actor);
  await db.merchant.update({ where: { id: shop.id }, data: { prepMinutes: minutes } });
  await writeAudit({ actorId: actor.id, action: "SHOP_PREP_TIME_CHANGED", entityType: "Merchant", entityId: shop.id, before: { prepMinutes: shop.prepMinutes }, after: { prepMinutes: minutes } });
  return { ok: true };
}
