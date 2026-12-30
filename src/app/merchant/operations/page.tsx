import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TabLinks } from "@/components/ui/tab-links";
import { PlanningTools } from "@/features/ops/planning-tools";
import { getSetting } from "@/lib/settings";
import { AssistantChat } from "@/features/ops/assistant-chat";
import { ApplyPrep } from "@/features/ops/apply-prep";
import { formatEgp } from "@/lib/money";
import { formatNumber } from "@/lib/format";
import { hourLabel, WEEKDAYS, type Priority } from "@/lib/ops/analyze";
import { requireRole } from "@/server/auth/guards";
import { NotFoundError } from "@/server/errors";
import { loadOpsReport, OPS_WINDOWS, type OpsWindow } from "@/server/ops/service";

export const metadata: Metadata = { title: "مركز العمليات الذكي" };

const PRIORITY: Record<Priority, { label: string; tone: "danger" | "warning" | "info" }> = {
  high: { label: "مهم", tone: "danger" },
  medium: { label: "مفيد", tone: "warning" },
  low: { label: "للعلم", tone: "info" },
};

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);
const mins = (m: number | null) => (m === null ? "—" : `${formatNumber(m)} د`);

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const days = (OPS_WINDOWS as readonly number[]).includes(Number((await searchParams).days)) ? (Number((await searchParams).days) as OpsWindow) : 30;
  let data;
  try {
    data = await loadOpsReport(user, days);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return (
        <>
          <PageHeader title="مركز العمليات الذكي" />
          <Card>كمّل بيانات محلك الأول من <Link href="/merchant/profile" className="font-semibold text-brand underline">بيانات النشاط</Link>.</Card>
        </>
      );
    }
    throw error;
  }
  const { report: r, truncated } = data;
  const k = r.kpis;
  const fee = await getSetting("orders.merchant_fee_per_order");
  const hours = r.staffing.map((s) => s.hour);
  const from = hours.length ? Math.min(...hours) : 10;
  const to = hours.length ? Math.max(...hours) : 23;
  const span = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const max = Math.max(1, ...r.heatmap.flat());

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="مركز العمليات الذكي" description="تحليل لطلبات محلك: أوقات الزحمة، العمالة والسائقين اللي محتاجهم، أحسن المنتجات، ونصايح تزوّد بيها مبيعاتك." />
      <TabLinks label="الفترة" items={OPS_WINDOWS.map((d) => ({ href: `/merchant/operations?days=${d}`, label: `آخر ${d} يوم`, active: d === days }))} />

      {truncated && <p role="alert" className="rounded-control border border-accent/50 bg-brand-soft p-3 text-sm font-semibold">التقرير يعرض آخر ٥٠٠٠ طلب فقط من الفترة المختارة. الإجماليات والتوقعات لا تمثل الفترة كاملة؛ اختر فترة أقصر للحصول على تحليل أدق.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="الطلبات" icon="box" value={formatNumber(k.orders)} note={`اتسلّم ${formatNumber(k.delivered)} · اتلغى ${formatNumber(k.cancelled)} · اترفض ${formatNumber(k.declined)}`} />
        <StatCard label="المبيعات" icon="dollar" tone="success" value={formatEgp(k.revenueCents)} note={`متوسط الفاتورة ${formatEgp(k.avgBasketCents)}`} />
        <StatCard label="ضمن الوقت التقديري" icon="clock" tone={k.onTimeRate !== null && k.onTimeRate < 0.85 ? "warning" : "success"} value={pct(k.onTimeRate)} note={`تجهيز ${mins(k.prepMinutesMedian)} · توصيل ${mins(k.deliveryMinutesMedian)}`} />
        <StatCard label="الرد والقبول" icon="check" tone={k.acceptanceRate !== null && k.acceptanceRate < 0.9 ? "warning" : "brand"} value={pct(k.acceptanceRate)} note={`بترد في ${mins(k.acceptMinutesMedian)}${k.rating !== null ? ` · تقييم ${k.rating}★` : ""}`} />
      </div>

      <PlanningTools fee={fee} observedOrders={truncated ? 0 : Math.round(k.delivered / days * 30)} observedPrep={k.prepMinutesMedian} />
      <section className="flex flex-col gap-3">
        <SectionTitle>اللي محتاج تعمله</SectionTitle>
        <ul className="grid gap-3 lg:grid-cols-2">
          {r.recommendations.map((x) => (
            <li key={x.id}>
              <Card className="flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold">{x.title}</h3>
                  <Badge tone={PRIORITY[x.priority].tone}>{PRIORITY[x.priority].label}</Badge>
                </div>
                <p className="text-sm text-ink-muted">{x.detail}</p>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
                  {(x.id === "prep-up" || x.id === "prep-down") && r.suggestedPrepMinutes !== null ? <ApplyPrep minutes={r.suggestedPrepMinutes} /> : null}
                  {x.href && x.id !== "prep-up" && x.id !== "prep-down" ? (
                    <Link href={x.href} className="inline-flex items-center gap-1 text-sm font-semibold text-accent-deep">ابدأ <Icon name="chevronLeft" className="size-4" /></Link>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-control bg-accent text-navy-950"><Icon name="zap" className="size-5" /></span>
          <div>
            <h2 className="text-lg font-bold">مساعد روكت الذكي</h2>
            <p className="text-xs text-ink-muted">اسأله عن شغل محلك وهيرد من أرقامك.</p>
          </div>
        </div>
        <AssistantChat aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />
      </Card>

      <section className="grid gap-4 lg:grid-cols-5">
        <Card className="flex flex-col gap-3 lg:col-span-3">
          <h2 className="text-lg font-bold">خريطة الزحمة</h2>
          <p className="text-xs text-ink-muted">عدد الطلبات حسب اليوم والساعة (بتوقيت القاهرة). كل ما اللون يغمق، الزحمة أكتر.</p>
          {k.orders === 0 ? <p className="text-sm text-ink-muted">هتظهر هنا أول ما الطلبات تيجي.</p> : (
            <div className="overflow-x-auto">
              <table className="border-separate border-spacing-0.5 text-[11px]">
                <thead>
                  <tr><th />{span.map((h) => <th key={h} className="num px-0.5 font-normal text-ink-muted">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {r.heatmap.map((row, wd) => (
                    <tr key={wd}>
                      <th className="whitespace-nowrap pe-2 text-start font-semibold">{WEEKDAYS[wd]}</th>
                      {span.map((h) => {
                        const n = row[h]!;
                        return <td key={h} title={`${WEEKDAYS[wd]} ${hourLabel(h)}: ${n} طلب`} className="num size-6 rounded text-center" style={{ background: n ? `rgba(255,122,26,${0.15 + (0.85 * n) / max})` : "rgb(var(--canvas, 245 245 245))", color: n / max > 0.55 ? "#111" : undefined }}>{n || ""}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card className="flex flex-col gap-3 lg:col-span-2">
          <h2 className="text-lg font-bold">توقع بكرة ({WEEKDAYS[r.forecast.weekday]})</h2>
          {k.orders === 0 || truncated || r.forecast.busyHours.length === 0 ? <p className="text-lg font-bold text-ink-muted">بيانات غير كافية للتوقع</p> : r.forecast.orders < 0.5 ? <p className="text-2xl font-bold text-ink-muted">يوم هادي غالباً</p> : <p className="num text-4xl font-bold text-accent-deep">{formatNumber(Math.round(r.forecast.orders))} <span className="text-base font-semibold text-ink-muted">طلب تقريباً</span></p>}
          <p className="text-sm text-ink-muted">{r.forecast.busyHours.length ? `أكتر الساعات: ${r.forecast.busyHours.map(hourLabel).join("، ")}` : "مفيش بيانات كفاية عن اليوم ده."}</p>
          <p className="text-xs text-ink-muted">متوسط نفس اليوم في الفترة اللي اخترتها.</p>
          {r.suggestedPrepMinutes !== null ? (
            <div className="mt-2 rounded-control bg-brand-soft p-3 text-sm">
              <p className="font-semibold">وقت التجهيز المقترح: <span className="num">{r.suggestedPrepMinutes}</span> دقيقة</p>
              <p className="text-xs text-ink-muted">على أساس إن 80% من طلباتك بتخلص في {mins(k.prepMinutesP80)}.</p>
              <div className="mt-2"><ApplyPrep minutes={r.suggestedPrepMinutes} /></div>
            </div>
          ) : null}
        </Card>
      </section>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">جدول العمالة والسائقين</h2>
        <p className="text-xs text-ink-muted">محسوب بقانون ليتل: عدد الطلبات اللي بتتجهز في نفس الوقت = الطلبات في الساعة × وقت التجهيز. العمالة على أساس 3 طلبات للشخص في نفس الوقت، والسائق على أساس مشوار 35 دقيقة رايح جاي، في أزحم يوم للساعة دي.</p>
        {r.staffing.length === 0 ? <p className="text-sm text-ink-muted">هيظهر أول ما الطلبات تيجي.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-ink-muted">
                <tr className="border-b border-line text-start"><th className="py-2 text-start">الساعة</th><th className="text-start">طلبات/ساعة (متوسط)</th><th className="text-start">بيتجهز في نفس الوقت</th><th className="text-start">في المطبخ</th><th className="text-start">سائقين</th></tr>
              </thead>
              <tbody>
                {r.staffing.map((s) => (
                  <tr key={s.hour} className="border-b border-line/60">
                    <td className="py-2 font-semibold">{hourLabel(s.hour)}</td>
                    <td className="num">{s.ordersPerHour}</td>
                    <td className="num">{s.inKitchen}</td>
                    <td className="num font-bold">{s.preparers}</td>
                    <td className="num font-bold">{s.drivers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">المنتجات حسب المبيعات</h2>
          <p className="text-xs text-ink-muted">«أ» = المنتجات اللي بتجيب 80% من مبيعاتك، «ب» = الـ 15% اللي بعدها، «ج» = الباقي.</p>
          {r.products.abc.length === 0 ? <p className="text-sm text-ink-muted">مفيش مبيعات في الفترة دي.</p> : (
            <ul className="flex flex-col gap-2">
              {r.products.abc.slice(0, 12).map((p) => (
                <li key={`${p.id}:${p.name}`} className="flex items-center gap-3 text-sm">
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${p.cls === "A" ? "bg-accent text-navy-950" : p.cls === "B" ? "bg-brand-soft" : "bg-canvas text-ink-muted"}`}>{p.cls === "A" ? "أ" : p.cls === "B" ? "ب" : "ج"}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                  <span className="num text-ink-muted">{formatNumber(p.quantity)} قطعة</span>
                  <span className="num w-14 text-end font-bold">{p.share}%</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">فرص عروض</h2>
          {r.products.pairs.length ? (
            <>
              <p className="text-xs text-ink-muted">منتجات العملاء بيطلبوها مع بعض. اعمل عليها عرض مجمّع.</p>
              <ul className="flex flex-col gap-2 text-sm">
                {r.products.pairs.map((p) => <li key={`${p.a}|${p.b}`} className="flex justify-between gap-2 rounded-control bg-canvas px-3 py-2"><span className="font-semibold">{p.a} + {p.b}</span><span className="num text-ink-muted">{p.together} مرات</span></li>)}
              </ul>
            </>
          ) : <p className="text-sm text-ink-muted">لسه مفيش منتجات بتتطلب مع بعض كفاية.</p>}
          {r.products.slow.length ? (
            <>
              <h3 className="mt-2 font-bold">متاحة ومحدش طلبها</h3>
              <p className="text-sm text-ink-muted">{r.products.slow.slice(0, 8).map((p) => p.name).join("، ")}</p>
            </>
          ) : null}
          <Link href="/merchant/offers" className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-accent-deep">اعمل عرض <Icon name="chevronLeft" className="size-4" /></Link>
        </Card>
      </section>
    </div>
  );
}
