import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber } from "@/lib/format";
import { SUGGESTION_KIND_INFO, SUGGESTION_STATUS_LABELS, SUGGESTION_STATUS_TONES, SUGGESTION_STEPS, type SuggestionKindCode, type SuggestionStatusCode } from "@/lib/suggestions";
import type { SessionUser } from "@/server/auth/session";
import { listMySuggestions, listPublicSuggestions } from "@/server/suggestions/service";
import { voteSuggestionAction } from "./actions";
import { SuggestionForm } from "./suggestion-form";

type Tab = "new" | "mine" | "board";
const TABS: { id: Tab; label: string; icon: "plus" | "list" | "award" }[] = [
  { id: "new", label: "اقترح", icon: "plus" },
  { id: "mine", label: "اقتراحاتي", icon: "list" },
  { id: "board", label: "الأكثر طلباً", icon: "award" },
];

/** Shared by the customer (/account/suggestions) and the shop (/merchant/suggestions). */
export async function SuggestionsPage({ user, base, tab: rawTab }: { user: SessionUser["user"]; base: string; tab?: string }) {
  const tab: Tab = TABS.some((t) => t.id === rawTab) ? (rawTab as Tab) : "new";
  const audience = user.role === "MERCHANT" ? "MERCHANT" : "CUSTOMER";
  const [mine, board] = await Promise.all([listMySuggestions(user), listPublicSuggestions(user)]);
  const done = mine.filter((s) => s.status === "DONE").length;

  return (
    <div className="flex flex-col gap-5">
      <section className="rocket-hero relative overflow-hidden rounded-sheet bg-navy-950 p-6 text-white sm:p-8">
        <div className="relative z-[1] flex flex-col gap-2">
          <span className="w-fit rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent">صوتك بيفرق</span>
          <h1 className="text-2xl font-bold sm:text-3xl">{audience === "MERCHANT" ? "قولنا إيه يسهّل شغلك" : "ساعدنا نعمل Rocket على مزاجك"}</h1>
          <p className="max-w-2xl text-sm leading-7 text-silver">
            {audience === "MERCHANT"
              ? "عندك فكرة توفّر وقتك أو تزوّد طلباتك؟ أو محل تعرفه يستاهل يبقى معانا؟ ابعتهالنا، وكل اقتراح بيتقري وبيترد عليه."
              : "نفسك في محل معين؟ ولا حاجة تخلّي الطلب أسهل؟ ابعتلنا، وكل اقتراح بنقرأه بنفسنا وبنرد عليه."}
          </p>
          <dl className="mt-3 grid max-w-md grid-cols-3 gap-2 text-center">
            {[
              ["اقتراحاتك", mine.length],
              ["اتنفذ منها", done],
              ["في القائمة", board.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-card bg-white/10 px-2 py-3">
                <dd className="num text-2xl font-bold">{formatNumber(value as number)}</dd>
                <dt className="text-xs text-silver">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <nav aria-label="أقسام الاقتراحات" className="flex gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`${base}/suggestions?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn("flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold", tab === t.id ? "bg-navy-900 text-white" : "text-ink-muted hover:bg-canvas")}
          >
            <Icon name={t.icon} className="size-4" />
            {t.label}
            {t.id === "mine" && mine.length > 0 ? <span className="num rounded-full bg-accent px-1.5 text-xs text-navy-900">{mine.length}</span> : null}
          </Link>
        ))}
      </nav>

      {tab === "new" ? (
        <Card className="flex flex-col gap-4 p-5 sm:p-6">
          <SuggestionForm audience={audience} />
        </Card>
      ) : null}

      {tab === "mine" ? (
        mine.length === 0 ? (
          <EmptyState icon="messageCircle" title="لسه مبعتّش اقتراحات" action={<Link href={`${base}/suggestions?tab=new`} className="rounded-control bg-brand px-4 py-2 font-bold text-white">ابعت أول اقتراح</Link>}>
            أي فكرة، مهما كانت صغيرة، بتفرق معانا.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {mine.map((s) => (
              <li key={s.id}>
                <SuggestionCard s={s} showProgress />
              </li>
            ))}
          </ul>
        )
      ) : null}

      {tab === "board" ? (
        board.length === 0 ? (
          <EmptyState icon="award" title="القائمة لسه فاضية">هنا بتظهر الاقتراحات اللي الإدارة اختارتها، وتقدر تدعم اللي يعجبك منها.</EmptyState>
        ) : (
          <>
            <p className="text-sm text-ink-muted">دي اقتراحات من عملاء وأصحاب محلات. دوس «أنا كمان عاوز ده» على اللي يعجبك، والأكتر طلباً بيتنفذ الأول.</p>
            <ul className="flex flex-col gap-3">
              {board.map((s) => (
                <li key={s.id}>
                  <SuggestionCard
                    s={s}
                    vote={
                      s.status === "DONE" ? null : s.mine ? (
                        <span className="text-xs text-ink-muted">اقتراحك</span>
                      ) : (
                        <form action={voteSuggestionAction}>
                          <input type="hidden" name="suggestionId" value={s.id} />
                          <button
                            type="submit"
                            aria-pressed={s.voted}
                            className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold", s.voted ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}
                          >
                            <Icon name={s.voted ? "check" : "arrowUp"} className="size-4" />
                            {s.voted ? "أيدته" : "أنا كمان عاوز ده"}
                          </button>
                        </form>
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          </>
        )
      ) : null}
    </div>
  );
}

interface CardData {
  kind: SuggestionKindCode;
  title: string;
  details: string;
  shopName: string | null;
  shopArea: string | null;
  status: SuggestionStatusCode;
  adminReply: string | null;
  voteCount: number;
  createdAt: Date;
}

function SuggestionCard({ s, showProgress, vote }: { s: CardData; showProgress?: boolean; vote?: React.ReactNode }) {
  const info = SUGGESTION_KIND_INFO[s.kind];
  const step = SUGGESTION_STEPS.indexOf(s.status);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-brand-soft text-ink"><Icon name={info.icon} className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{s.title}</h3>
            <Badge tone={SUGGESTION_STATUS_TONES[s.status]}>{SUGGESTION_STATUS_LABELS[s.status]}</Badge>
          </div>
          <p className="text-xs text-ink-muted">
            {info.label} · <span className="num">{formatDate(s.createdAt)}</span>
            {s.voteCount > 0 ? <> · <span className="num">{formatNumber(s.voteCount)}</span> أيدوه</> : null}
          </p>
        </div>
        {vote ? <div className="shrink-0">{vote}</div> : null}
      </div>
      {s.shopName ? (
        <p className="text-sm"><Icon name="store" className="inline size-4 text-ink-muted" /> <strong>{s.shopName}</strong>{s.shopArea ? ` — ${s.shopArea}` : ""}</p>
      ) : null}
      {s.details ? <p className="whitespace-pre-line text-sm leading-7 text-ink-muted">{s.details}</p> : null}

      {showProgress && s.status !== "DECLINED" ? (
        <ol className="grid grid-cols-4 gap-1" aria-label="مرحلة الاقتراح">
          {SUGGESTION_STEPS.map((st, i) => (
            <li key={st} className="flex flex-col gap-1">
              <span className={cn("h-1.5 rounded-full", i <= step ? (s.status === "DONE" ? "bg-success" : "bg-brand") : "bg-line")} />
              <span className={cn("text-[11px]", i <= step ? "font-bold text-ink" : "text-ink-muted")}>{SUGGESTION_STATUS_LABELS[st]}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {s.adminReply ? (
        <div className="rounded-control border-s-4 border-brand bg-canvas p-3 text-sm">
          <p className="mb-1 flex items-center gap-1.5 font-bold"><Icon name="messageCircle" className="size-4" /> رد فريق Rocket</p>
          <p className="whitespace-pre-line leading-7">{s.adminReply}</p>
        </div>
      ) : null}
    </Card>
  );
}
