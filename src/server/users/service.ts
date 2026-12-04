import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/permissions";
import { hashPassword } from "@/lib/auth/password";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import type { SessionUser } from "@/server/auth/session";

/**
 * Suspend or reactivate an account. Authorization is checked here, on the server, every time.
 * Suspension revokes all sessions immediately and every change is written to the audit trail.
 */
export async function setUserStatus(
  actor: SessionUser,
  targetId: string,
  next: "ACTIVE" | "SUSPENDED",
  reason: string,
  ip: string,
): Promise<void> {
  if (!hasPermission(actor.user, "users.manage")) throw new AuthorizationError();
  if (actor.user.id === targetId) throw new AuthorizationError("Admins cannot change their own status");
  if (reason.trim().length < 3) throw new Error("A reason is required");

  await db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId } });
    if (!target) throw new NotFoundError();
    // The main administrator can never be suspended here; only super admins can act on other admins.
    if (target.isSuperAdmin) throw new AuthorizationError();
    if (target.role === "ADMIN" && !actor.user.isSuperAdmin) throw new AuthorizationError();

    const status = next === "ACTIVE" && !target.phoneVerifiedAt ? "PENDING" : next;
    await tx.user.update({ where: { id: target.id }, data: { status } });
    if (status === "SUSPENDED") await tx.session.deleteMany({ where: { userId: target.id } });

    await writeAudit(
      {
        actorId: actor.user.id,
        action: next === "SUSPENDED" ? "USER_SUSPENDED" : "USER_REACTIVATED",
        entityType: "User",
        entityId: target.id,
        before: { status: target.status },
        after: { status, reason: reason.trim() },
        ip,
      },
      tx,
    );
  });
}

/**
 * Delete an account. Past orders, payments and the ledger must stay consistent, so the row is kept but
 * emptied: name and phone replaced, email removed, password unusable, sessions and push subscriptions gone.
 * The phone number becomes free to register again. A merchant's shop is suspended (hidden) as well.
 */
export async function deleteUserAccount(actor: SessionUser, targetId: string, reason: string, ip: string): Promise<void> {
  if (!hasPermission(actor.user, "users.manage")) throw new AuthorizationError();
  if (actor.user.id === targetId) throw new AuthorizationError("Admins cannot delete themselves");
  if (reason.trim().length < 3) throw new Error("A reason is required");
  const unusable = await hashPassword(randomBytes(32).toString("hex"));

  await db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId }, include: { merchant: true, driverProfile: true } });
    if (!target) throw new NotFoundError();
    if (target.isSuperAdmin) throw new AuthorizationError();
    if (target.role === "ADMIN" && !actor.user.isSuperAdmin) throw new AuthorizationError();
    if (target.deletedAt) return;

    await tx.session.deleteMany({ where: { userId: target.id } });
    await tx.pushSubscription.deleteMany({ where: { userId: target.id } });
    await tx.user.update({
      where: { id: target.id },
      data: {
        name: "حساب محذوف",
        phone: `deleted:${target.id}`,
        email: null,
        emailVerifiedAt: null,
        passwordHash: unusable,
        totpSecretEnc: null,
        status: "SUSPENDED",
        deletedAt: new Date(),
      },
    });
    if (target.merchant && target.merchant.status !== "SUSPENDED") await tx.merchant.update({ where: { id: target.merchant.id }, data: { status: "SUSPENDED" } });
    if (target.driverProfile?.isActive) await tx.driver.update({ where: { id: target.driverProfile.id }, data: { isActive: false } });

    await writeAudit({ actorId: actor.user.id, action: "USER_DELETED", entityType: "User", entityId: target.id, before: { role: target.role, status: target.status }, after: { reason: reason.trim() }, ip }, tx);
  });
}
