import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber } from "@/lib/format";
import { SUGGESTION_KIND_INFO, SUGGESTION_KINDS, SUGGESTION_STATUS_LABELS, SUGGESTION_STATUS_TONES, SUGGESTION_STATUSES } from "@/lib/suggestions";
import { requirePermission } from "@/server/auth/guards";
import { listSuggestionsForAdmin } from "@/server/suggestions/service";
import { AdminSuggestionForm } from "@/features/suggestions/admin-suggestion-form";

export const metadata: Metadata = { title: "الاقتراحات" };

const ROLES = { CUSTOMER: "عميل", MERCHANT: "تاجر" } as const;

export default async function AdminSuggestionsPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string; role?: string }> }) {
  const { user } = await requirePermission("complaints.manage");
  const q = await searchParams;
  const status = SUGGESTION_STATUSES.find((s) => s === q.status);
  const kind = SUGGESTION_KINDS.find((k) => k === q.kind);
  const role = q.role === "CUSTOMER" || q.role === "MERCHANT" ? q.role : undefined;
  const { rows, counts } = await listSuggestionsForAdmin(user, { status, kind, role });
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status, kind, role, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return `/admin/suggestions${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean) => cn("rounded-full px-3 py-1 text-sm font-semibold", active ? "bg-navy-900 text-white" : "bg-line text-ink hover:bg-line/70");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="الاقتراحات" description="اقتراحات العملاء وأصحاب المحلات: محلات يتضافوا، ومميزات، وتسهيلات. رد على كل اقتراح، واختار اللي يظهر للناس يأيدوه." />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {SUGGESTION_STATUSES.map((s) => (
          <Link key={s} href={href({ status: status === s ? undefined : s })} className={cn("rounded-card border bg-surface p-3 text-center shadow-card", status === s ? "border-brand ring-2 ring-brand/30" : "border-line")}>
            <p className="num text-2xl font-bold">{formatNumber(counts[s])}</p>
            <p className="text-xs text-ink-muted">{SUGGESTION_STATUS_LABELS[s]}</p>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" aria-label="تصفية">
        <Link href={href({ kind: undefined })} className={chip(!kind)}>كل الأنواع</Link>
        {SUGGESTION_KINDS.map((k) => <Link key={k} href={href({ kind: k })} className={chip(kind === k)}>{SUGGESTION_KIND_INFO[k].label}</Link>)}
        <span className="mx-1 w-px bg-line" />
        <Link href={href({ role: undefined })} className={chip(!role)}>الكل</Link>
        <Link href={href({ role: "CUSTOMER" })} className={chip(role === "CUSTOMER")}>من العملاء</Link>
        <Link href={href({ role: "MERCHANT" })} className={chip(role === "MERCHANT")}>من التجار</Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="messageCircle" title="مفيش اقتراحات هنا">جرّب تغيّر التصفية.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((s) => (
            <li key={s.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-brand-soft"><Icon name={SUGGESTION_KIND_INFO[s.kind].icon} className="size-5" /></span>
                    <div>
                      <p className="font-bold">{s.title}</p>
                      <p className="text-xs text-ink-muted">
                        {SUGGESTION_KIND_INFO[s.kind].label} · {ROLES[s.authorRole as keyof typeof ROLES] ?? s.authorRole}: {s.author.name} · <span className="ltr-isolate">{s.author.phone.startsWith("deleted:") ? "—" : s.author.phone}</span> · <span className="num">{formatDateTime(s.createdAt)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {s.isPublic ? <Badge tone="info">ظاهر · <span className="num">{formatNumber(s.voteCount)}</span> تأييد</Badge> : null}
                    <Badge tone={SUGGESTION_STATUS_TONES[s.status]}>{SUGGESTION_STATUS_LABELS[s.status]}</Badge>
                  </div>
                </div>
                {s.shopName ? (
                  <p className="text-sm">
                    <strong>المحل:</strong> {s.shopName}{s.shopArea ? ` — ${s.shopArea}` : ""}{s.shopPhone ? <> — <a href={`tel:${s.shopPhone}`} className="ltr-isolate font-semibold underline">{s.shopPhone}</a></> : null}
                  </p>
                ) : null}
                {s.details ? <p className="whitespace-pre-line text-sm leading-7">{s.details}</p> : null}
                <AdminSuggestionForm id={s.id} status={s.status} reply={s.adminReply ?? ""} isPublic={s.isPublic} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
