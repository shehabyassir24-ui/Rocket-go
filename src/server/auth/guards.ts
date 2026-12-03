import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { hasPermission, type Permission, type RoleName } from "@/lib/auth/permissions";
import { getCurrentSession, type SessionUser } from "./session";

/** Page and action guards. Every protected entry point must call one of these on the server. */
export async function requireUser(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) {
    // Come back to the page that asked for sign-in (path set by the middleware; checked again on login).
    const next = safeNext((await headers()).get("x-pathname"));
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  return session;
}

/** Wrong role looks like a missing page so protected routes are not revealed. */
export async function requireRole(...roles: RoleName[]): Promise<SessionUser> {
  const session = await requireUser();
  if (!roles.includes(session.user.role)) notFound();
  return session;
}

export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const session = await requireUser();
  if (!hasPermission(session.user, permission)) notFound();
  return session;
}
