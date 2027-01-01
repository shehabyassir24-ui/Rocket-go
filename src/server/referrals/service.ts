import "server-only";
import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { cairoMonthBounds } from "@/lib/stars/rules";
import { applyStarMove } from "@/server/stars/ledger";
import { notifyInTx } from "@/server/notifications/service";
import type { Tx } from "@/server/orders/lifecycle";

// "ادعي صاحبك": every customer has a short invite code. A new customer who signs up with it is linked to the
// inviter; when the new customer's first qualifying order is delivered, BOTH get the referral bonus in points.
// Abuse limits: the invitee must verify a real phone number, only customers take part, each invitee pays out
// once (idempotency keys on the ledger), and an inviter is rewarded at most N times per calendar month.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, easy to read over the phone
const CODE_LENGTH = 6;

export function normalizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

function newCode(): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** The customer's own code, created on first use. */
export async function getOrCreateReferralCode(userId: string): Promise<string> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
  if (user?.referralCode) return user.referralCode;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await db.user.updateMany({ where: { id: userId, referralCode: null }, data: { referralCode: newCode() } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue; // code taken: try another
      throw error;
    }
    const after = await db.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
    if (after?.referralCode) return after.referralCode; // ours, or one a parallel request set first
    if (!after) break;
  }
  throw new Error("Could not allocate a referral code");
}

/** The inviter behind a code, only if it is an active customer account. */
export async function findReferrer(rawCode: unknown): Promise<{ id: string } | null> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return null;
  return db.user.findFirst({ where: { referralCode: code, role: "CUSTOMER", status: "ACTIVE", deletedAt: null }, select: { id: true } });
}

const inviterKey = (inviteeId: string) => `referral-inviter:${inviteeId}`;
const inviteeKey = (inviteeId: string) => `referral-invitee:${inviteeId}`;

export async function referralSummary(userId: string) {
  const [code, bonus, maxPerMonth, joined, rewarded] = await Promise.all([
    getOrCreateReferralCode(userId),
    getSetting("points.referral_bonus"),
    getSetting("points.referral_max_per_month"),
    db.user.count({ where: { referredById: userId, status: "ACTIVE" } }),
    db.starLedgerEntry.count({ where: { account: { userId }, reason: "REFERRAL_BONUS", idempotencyKey: { startsWith: "referral-inviter:" } } }),
  ]);
  return { code, bonus, maxPerMonth, joined, rewarded, pointsEarned: rewarded * bonus };
}

/**
 * Called when one of the customer's orders is delivered and qualifies for points. Pays the referral bonus to the
 * customer and the inviter once, on the first such order. Safe to call on every delivery.
 */
export async function settleReferralOnDelivery(tx: Tx, order: { id: string; customerId: string }, actorId: string): Promise<void> {
  const bonus = await getSetting("points.referral_bonus", tx);
  if (bonus <= 0) return;
  const invitee = await tx.user.findUnique({ where: { id: order.customerId }, select: { referredById: true, name: true } });
  const inviterId = invitee?.referredById;
  if (!inviterId || inviterId === order.customerId) return;
  if (await tx.starLedgerEntry.findUnique({ where: { idempotencyKey: inviteeKey(order.customerId) }, select: { id: true } })) return; // already paid

  const inviter = await tx.user.findUnique({ where: { id: inviterId }, select: { role: true, status: true, deletedAt: true } });
  const maxPerMonth = await getSetting("points.referral_max_per_month", tx);
  const thisMonth = await tx.starLedgerEntry.count({
    where: { account: { userId: inviterId }, reason: "REFERRAL_BONUS", idempotencyKey: { startsWith: "referral-inviter:" }, createdAt: { gte: cairoMonthBounds(new Date()).start } },
  });
  const inviterEligible = inviter?.role === "CUSTOMER" && inviter.status === "ACTIVE" && !inviter.deletedAt && thisMonth < maxPerMonth;

  // The new customer always gets the welcome bonus (once); the inviter only within the monthly limit.
  const got = await applyStarMove(tx, { userId: order.customerId, amount: bonus, reason: "REFERRAL_BONUS", actorId, idempotencyKey: inviteeKey(order.customerId), note: "invited by a friend" });
  if (got.applied) {
    await notifyInTx(tx, { userId: order.customerId, type: "POINTS_EARNED", title: `هدية ترحيب: ${bonus} نقطة 🎁`, body: `علشان سجّلت بدعوة من صاحبك، اتضافتلك ${bonus} نقطة مع أول طلب. استبدلها بتوصيل مجاني أو خصم.`, data: { orderId: order.id }, dedupeKey: inviteeKey(order.customerId) });
  }
  if (inviterEligible) {
    const paid = await applyStarMove(tx, { userId: inviterId, amount: bonus, reason: "REFERRAL_BONUS", actorId, idempotencyKey: inviterKey(order.customerId), note: "friend's first order" });
    if (paid.applied) {
      const first = (invitee?.name ?? "").trim().split(/\s+/)[0] || "صاحبك";
      await notifyInTx(tx, { userId: inviterId, type: "POINTS_EARNED", title: `كسبت ${bonus} نقطة من دعوة 🎉`, body: `${first} عمل أول طلب بدعوتك، واتضافتلك ${bonus} نقطة. ادعي صحاب أكتر واكسب أكتر.`, data: {}, dedupeKey: inviterKey(order.customerId) });
    }
  }
}
