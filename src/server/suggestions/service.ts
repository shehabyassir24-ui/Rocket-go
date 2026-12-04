import "server-only";
import { Prisma, type SuggestionKind, type SuggestionStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { normalizeEgyptPhone } from "@/lib/auth/phone";
import { consumeRateLimit } from "@/lib/rate-limit";
import { SUGGESTION_KINDS, SUGGESTION_STATUSES, SUGGESTION_STATUS_LABELS } from "@/lib/suggestions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";

export type SuggestionError = "INVALID_REQUEST" | "RATE_LIMITED" | "NOT_PUBLIC" | "OWN_SUGGESTION";
export type SuggestionResult<T = object> = ({ ok: true } & T) | { ok: false; error: SuggestionError; field?: string };

const MAX_PER_DAY = 5;
const ADMIN_PERMISSION = "complaints.manage";

function canSuggest(actor: Actor) {
  return actor.role === "CUSTOMER" || actor.role === "MERCHANT";
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+\n/g, "\n").slice(0, max + 1) : "");

export interface SuggestionInput {
  kind: string;
  title?: string;
  details?: string;
  shopName?: string;
  shopArea?: string;
  shopPhone?: string;
}

/**
 * A customer or a shop sends a suggestion: a shop to add, a new feature, or something to make easier.
 * "Add a shop" needs the shop's name; everything else needs a title and a short explanation.
 */
export async function submitSuggestion(actor: Actor, input: SuggestionInput): Promise<SuggestionResult<{ suggestionId: string }>> {
  if (!canSuggest(actor)) throw new AuthorizationError();
  const kind = SUGGESTION_KINDS.find((k) => k === input.kind) as SuggestionKind | undefined;
  if (!kind) return { ok: false, error: "INVALID_REQUEST", field: "kind" };
  const details = clean(input.details, 1000);
  let title = clean(input.title, 100);
  let shopName: string | null = null;
  let shopArea: string | null = null;
  let shopPhone: string | null = null;

  if (kind === "ADD_SHOP") {
    shopName = clean(input.shopName, 80);
    shopArea = clean(input.shopArea, 80) || null;
    const rawPhone = clean(input.shopPhone, 30);
    if (shopName.length < 2 || shopName.length > 80) return { ok: false, error: "INVALID_REQUEST", field: "shopName" };
    if (shopArea && shopArea.length > 80) return { ok: false, error: "INVALID_REQUEST", field: "shopArea" };
    if (rawPhone) {
      shopPhone = normalizeEgyptPhone(rawPhone);
      if (!shopPhone) return { ok: false, error: "INVALID_REQUEST", field: "shopPhone" };
    }
    if (details.length > 1000) return { ok: false, error: "INVALID_REQUEST", field: "details" };
    if (!title) title = `ضيفوا ${shopName}`;
  } else {
    if (title.length < 3 || title.length > 100) return { ok: false, error: "INVALID_REQUEST", field: "title" };
    if (details.length < 10 || details.length > 1000) return { ok: false, error: "INVALID_REQUEST", field: "details" };
  }
  if (title.length > 100) title = title.slice(0, 100);

  if (!(await consumeRateLimit(`suggestion:${actor.id}`, MAX_PER_DAY, 86_400))) return { ok: false, error: "RATE_LIMITED" };
  return db.$transaction(async (tx) => {
    const row = await tx.suggestion.create({ data: { authorId: actor.id, authorRole: actor.role, kind, title, details, shopName, shopArea, shopPhone } });
    await writeAudit({ actorId: actor.id, action: "SUGGESTION_SUBMITTED", entityType: "Suggestion", entityId: row.id, after: { kind } }, tx);
    return { ok: true as const, suggestionId: row.id };
  });
}

export async function listMySuggestions(actor: Actor) {
  if (!canSuggest(actor)) throw new AuthorizationError();
  return db.suggestion.findMany({
    where: { authorId: actor.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, kind: true, title: true, details: true, shopName: true, shopArea: true, status: true, adminReply: true, isPublic: true, voteCount: true, createdAt: true, handledAt: true },
  });
}

/** Suggestions the admin chose to show to everyone, most wanted first; finished ones at the end. */
export async function listPublicSuggestions(actor: Actor) {
  if (!canSuggest(actor)) throw new AuthorizationError();
  const rows = await db.suggestion.findMany({
    where: { isPublic: true, status: { not: "DECLINED" } },
    orderBy: [{ voteCount: "desc" }, { createdAt: "desc" }],
    take: 60,
    select: { id: true, authorId: true, kind: true, title: true, details: true, shopName: true, shopArea: true, status: true, adminReply: true, voteCount: true, createdAt: true, votes: { where: { userId: actor.id }, select: { userId: true } } },
  });
  const order = (s: SuggestionStatus) => (s === "DONE" ? 1 : 0);
  return rows
    .sort((a, b) => order(a.status) - order(b.status))
    .map(({ votes, authorId, ...r }) => ({ ...r, mine: authorId === actor.id, voted: votes.length > 0 }));
}

/** "أنا كمان عاوز ده": one vote per person on a public suggestion; pressing again takes the vote back. */
export async function toggleSuggestionVote(actor: Actor, suggestionId: string): Promise<SuggestionResult<{ voted: boolean }>> {
  if (!canSuggest(actor)) throw new AuthorizationError();
  return db.$transaction(async (tx): Promise<SuggestionResult<{ voted: boolean }>> => {
    const s = await tx.suggestion.findUnique({ where: { id: suggestionId } });
    if (!s) throw new NotFoundError();
    if (!s.isPublic || s.status === "DECLINED" || s.status === "DONE") return { ok: false, error: "NOT_PUBLIC" };
    if (s.authorId === actor.id) return { ok: false, error: "OWN_SUGGESTION" };
    const removed = await tx.suggestionVote.deleteMany({ where: { suggestionId, userId: actor.id } });
    if (removed.count > 0) {
      await tx.suggestion.update({ where: { id: suggestionId }, data: { voteCount: { decrement: 1 } } });
      return { ok: true, voted: false };
    }
    try {
      await tx.suggestionVote.create({ data: { suggestionId, userId: actor.id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: true, voted: true }; // a double tap already counted
      throw error;
    }
    await tx.suggestion.update({ where: { id: suggestionId }, data: { voteCount: { increment: 1 } } });
    return { ok: true, voted: true };
  });
}

export interface AdminSuggestionFilter {
  status?: SuggestionStatus;
  kind?: SuggestionKind;
  role?: "CUSTOMER" | "MERCHANT";
}

export async function listSuggestionsForAdmin(actor: Actor, filter: AdminSuggestionFilter = {}) {
  if (!hasPermission(actor, ADMIN_PERMISSION)) throw new AuthorizationError();
  const where: Prisma.SuggestionWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
    ...(filter.role ? { authorRole: filter.role } : {}),
  };
  const [rows, byStatus] = await Promise.all([
    db.suggestion.findMany({ where, orderBy: [{ createdAt: "desc" }], take: 200, include: { author: { select: { name: true, phone: true } } } }),
    db.suggestion.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(SUGGESTION_STATUSES.map((s) => [s, byStatus.find((x) => x.status === s)?._count._all ?? 0])) as Record<SuggestionStatus, number>;
  return { rows, counts };
}

/**
 * The admin answers a suggestion: its status, a reply the author reads, and whether it appears on the public board.
 * Declining needs a reason. The author is notified when the status or the reply changes.
 */
export async function handleSuggestion(actor: Actor, suggestionId: string, input: { status: string; reply?: string; isPublic: boolean }): Promise<SuggestionResult> {
  if (!hasPermission(actor, ADMIN_PERMISSION)) throw new AuthorizationError();
  const status = SUGGESTION_STATUSES.find((s) => s === input.status) as SuggestionStatus | undefined;
  const reply = clean(input.reply, 1000);
  if (!status || reply.length > 1000) return { ok: false, error: "INVALID_REQUEST" };
  if (status === "DECLINED" && reply.length < 5) return { ok: false, error: "INVALID_REQUEST", field: "reply" };
  const isPublic = status === "DECLINED" ? false : Boolean(input.isPublic);

  return db.$transaction(async (tx): Promise<SuggestionResult> => {
    const row = await tx.suggestion.findUnique({ where: { id: suggestionId } });
    if (!row) throw new NotFoundError();
    const replyChanged = (row.adminReply ?? "") !== reply;
    await tx.suggestion.update({
      where: { id: suggestionId },
      data: { status, adminReply: reply || null, isPublic, handledById: actor.id, handledAt: new Date() },
    });
    if (row.status !== status || (replyChanged && reply)) {
      const label = SUGGESTION_STATUS_LABELS[status];
      await notifyInTx(tx, {
        userId: row.authorId,
        type: "SUGGESTION_UPDATED",
        title: status === "DONE" ? "اقتراحك اتنفذ! 🎉" : "تحديث على اقتراحك",
        body: `«${row.title}»: ${label}.${reply ? ` رد الإدارة: ${reply}` : ""}`,
        data: { suggestionId },
        dedupeKey: `suggestion:${suggestionId}:${status}:${reply.length}:${Date.now()}`,
      });
    }
    await writeAudit({ actorId: actor.id, action: "SUGGESTION_HANDLED", entityType: "Suggestion", entityId: suggestionId, before: { status: row.status, isPublic: row.isPublic }, after: { status, isPublic } }, tx);
    return { ok: true };
  });
}
