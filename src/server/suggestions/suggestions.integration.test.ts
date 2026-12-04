/**
 * Suggestions from customers and shops (real PostgreSQL). WARNING: TRUNCATEs tables (including "User").
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";
import { handleSuggestion, listMySuggestions, listPublicSuggestions, listSuggestionsForAdmin, submitSuggestion, toggleSuggestionVote } from "@/server/suggestions/service";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const admin: Actor = { id: "admin-1", role: "ADMIN", isSuperAdmin: false, permissions: ["complaints.manage"] };
let n = 0;
async function person(role: "CUSTOMER" | "MERCHANT" | "DRIVER"): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2015${String(n).padStart(8, "0")}`, name: `P${n}`, passwordHash: "x", role, status: "ACTIVE" } });
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "SuggestionVote","Suggestion","RateLimitHit","Notification","AuditLog","User" RESTART IDENTITY CASCADE');
});

describe("submitting", () => {
  it("customers and shops send ideas; 'add a shop' needs the shop's name; drivers and admins cannot", async () => {
    const c = await person("CUSTOMER");
    const m = await person("MERCHANT");
    const r = await submitSuggestion(c, { kind: "ADD_SHOP", shopName: "حلواني السعادة", shopArea: "الجيش", shopPhone: "01012345678" });
    expect(r.ok).toBe(true);
    const row = (await listMySuggestions(c))[0]!;
    expect(row).toMatchObject({ kind: "ADD_SHOP", title: "ضيفوا حلواني السعادة", status: "NEW", shopName: "حلواني السعادة" });
    expect(await submitSuggestion(c, { kind: "ADD_SHOP", shopName: "" })).toMatchObject({ ok: false, field: "shopName" });
    expect(await submitSuggestion(c, { kind: "ADD_SHOP", shopName: "محل", shopPhone: "123" })).toMatchObject({ ok: false, field: "shopPhone" });
    expect(await submitSuggestion(m, { kind: "IMPROVEMENT", title: "تعديل أسعار جماعي", details: "قصير" })).toMatchObject({ ok: false, field: "details" });
    expect((await submitSuggestion(m, { kind: "IMPROVEMENT", title: "تعديل أسعار جماعي", details: "أعدّل أسعار كذا منتج في مرة واحدة" })).ok).toBe(true);
    expect(await submitSuggestion(m, { kind: "HACK", title: "xxx", details: "xxxxxxxxxxxx" })).toMatchObject({ ok: false, field: "kind" });
    await expect(submitSuggestion(await person("DRIVER"), { kind: "OTHER", title: "abc", details: "abcdefghijkl" })).rejects.toBeInstanceOf(AuthorizationError);
    await expect(submitSuggestion(admin, { kind: "OTHER", title: "abc", details: "abcdefghijkl" })).rejects.toBeInstanceOf(AuthorizationError);
    expect(await listMySuggestions(c)).toHaveLength(1); // each person sees only their own
  });

  it("limits a person to 5 a day", async () => {
    const c = await person("CUSTOMER");
    for (let i = 0; i < 5; i++) expect((await submitSuggestion(c, { kind: "OTHER", title: `فكرة ${i}`, details: "تفاصيل الفكرة هنا" })).ok).toBe(true);
    expect(await submitSuggestion(c, { kind: "OTHER", title: "فكرة 6", details: "تفاصيل الفكرة هنا" })).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("admin review and the public board", () => {
  it("answers, notifies the author, publishes; others vote once (toggle); declining needs a reason and hides it", async () => {
    const author = await person("CUSTOMER");
    const other = await person("MERCHANT");
    const r = await submitSuggestion(author, { kind: "FEATURE", title: "جدولة الطلب", details: "أطلب النهارده يوصل بكره الصبح" });
    if (!r.ok) throw new Error("setup");
    expect(await listPublicSuggestions(other)).toHaveLength(0);

    expect(await handleSuggestion(admin, r.suggestionId, { status: "PLANNED", reply: "فكرة حلوة، هنعملها الشهر الجاي", isPublic: true })).toEqual({ ok: true });
    expect(await db.notification.count({ where: { userId: author.id, type: "SUGGESTION_UPDATED" } })).toBe(1);

    expect(await toggleSuggestionVote(author, r.suggestionId)).toEqual({ ok: false, error: "OWN_SUGGESTION" });
    expect(await toggleSuggestionVote(other, r.suggestionId)).toEqual({ ok: true, voted: true });
    expect((await listPublicSuggestions(other))[0]).toMatchObject({ voteCount: 1, voted: true, mine: false });
    expect(await toggleSuggestionVote(other, r.suggestionId)).toEqual({ ok: true, voted: false });
    expect((await db.suggestion.findUniqueOrThrow({ where: { id: r.suggestionId } })).voteCount).toBe(0);

    expect(await handleSuggestion(admin, r.suggestionId, { status: "DECLINED", reply: "", isPublic: true })).toMatchObject({ ok: false, field: "reply" });
    expect(await handleSuggestion(admin, r.suggestionId, { status: "DECLINED", reply: "مش هينفع حالياً", isPublic: true })).toEqual({ ok: true });
    expect(await listPublicSuggestions(other)).toHaveLength(0);
    expect(await toggleSuggestionVote(other, r.suggestionId)).toEqual({ ok: false, error: "NOT_PUBLIC" });

    const { counts } = await listSuggestionsForAdmin(admin);
    expect(counts.DECLINED).toBe(1);
    await expect(listSuggestionsForAdmin(author)).rejects.toBeInstanceOf(AuthorizationError);
    await expect(handleSuggestion({ ...admin, permissions: [] }, r.suggestionId, { status: "DONE", isPublic: false })).rejects.toBeInstanceOf(AuthorizationError);
  });
});
