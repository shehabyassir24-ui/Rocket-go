"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import type { FormState } from "@/lib/form-state";
import { formatDateTime, formatNumber } from "@/lib/format";
import { formatEgp } from "@/lib/money";
import { boardAction } from "./board-actions";

export interface BoardRow {
  orderId: string;
  number: number;
  shop: string;
  shopAddress: string | null;
  zone: string | null;
  ready: boolean;
  feeCents: number;
  riderPercent: number | null;
  eligibleFeeCents: number;
  rocketShareCents: number;
  excludedRewardCount: number;
  createdAt: string;
  /** Shops of this customer order, one driver for all of them. */
  stops: { shop: string; shopAddress: string | null; ready: boolean }[];
  /** Extra stars for carrying every shop of a multi-shop order. */
  bonusStars?: number;
}

const idle: FormState = {};

function BoardCard({ row }: { row: BoardRow }) {
  const [state, action, pending] = useActionState(boardAction, idle);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">طلب <span className="num">#{formatNumber(row.number)}</span> — {row.shop}</h3>
        <Badge tone={row.ready ? "success" : "warning"}>{row.ready ? "جاهز للاستلام" : "قيد التجهيز"}</Badge>
      </div>
      {row.stops.length > 1 ? (
        <div className="flex flex-col gap-1.5 rounded-control bg-brand-soft p-3 text-sm">
          <p className="font-bold">رحلة واحدة من {formatNumber(row.stops.length)} محلات لنفس العميل</p>
          {row.bonusStars ? (
            <p className="flex items-center gap-1.5 font-semibold text-accent-deep">
              <Icon name="star" className="size-4" /> مكافأة <span className="num">{formatNumber(row.bonusStars)}</span> نجمة بعد تسليم الكل
            </p>
          ) : null}
          <ol className="flex flex-col gap-1">
            {row.stops.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span className="num flex size-5 items-center justify-center rounded-full bg-accent text-xs font-bold text-navy-950">{formatNumber(i + 1)}</span>
                <span className="font-semibold">{s.shop}</span>
                {s.shopAddress ? <span className="text-ink-muted">· {s.shopAddress}</span> : null}
                <Badge tone={s.ready ? "success" : "warning"}>{s.ready ? "جاهز" : "بيتجهز"}</Badge>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        {row.stops.length <= 1 ? <div><dt className="text-ink-muted">عنوان النشاط</dt><dd className="font-semibold">{row.shopAddress ?? "—"}</dd></div> : null}
        <div><dt className="text-ink-muted">منطقة التوصيل</dt><dd className="font-semibold">{row.zone ?? "—"}</dd></div>
        <div><dt className="text-ink-muted">رسوم التوصيل (تُحصَّل نقداً)</dt><dd className="num font-bold">{formatEgp(row.feeCents)}</dd></div>
      </dl>
      {row.riderPercent !== null && <div className="rounded-control border border-line bg-surface-muted p-3 text-sm">
        <p className="font-bold">حصة المندوب {row.riderPercent}٪ · حصة روكيت {100 - row.riderPercent}٪ من الرسوم المحصّلة المؤهلة</p>
        <p className="mt-1">حصتك من الطلبات المؤهلة المعروضة: <b className="num">{formatEgp(row.eligibleFeeCents - row.rocketShareCents)}</b> · لروكيت: <b className="num">{formatEgp(row.rocketShareCents)}</b></p>
        {row.excludedRewardCount > 0 && <p className="mt-1 text-ink-muted">طلبات التوصيل المجاني مستثناة من التقسيم وتُراجع مع الإدارة.</p>}
        <p className="mt-1 text-xs text-ink-muted">تثبت النسبة عند القبول وتنطبق على المحلات التي تنضم لهذه الرحلة بنفس النسبة. التسوية مع الإدارة بعد التحصيل الفعلي.</p>
      </div>}
      <p className="text-xs text-ink-muted">أُضيف {formatDateTime(row.createdAt)} · بيانات العميل تظهر بعد قبولك الطلب.</p>
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="orderId" value={row.orderId} />
        <input type="hidden" name="riderPercent" value={row.riderPercent ?? ""} />
        <Button type="submit" name="command" value="claim" loading={pending}>{row.stops.length > 1 ? "قبول الرحلة كلها" : "قبول الطلب"}</Button>
        {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
        {state.message ? <Notice tone="success">{state.message}</Notice> : null}
      </form>
    </Card>
  );
}

/** Refreshes itself so new orders appear and taken ones disappear without a manual reload. */
export function BoardList({ rows }: { rows: BoardRow[] }) {
  if (rows.length === 0) return <EmptyState icon="navigation" title="لا توجد طلبات متاحة الآن">تظهر هنا الطلبات التي قبلها النشاط وأُكّد دفعها بانتظار سائق.</EmptyState>;
  return <ul className="flex flex-col gap-4">{rows.map((r) => <li key={r.orderId}><BoardCard row={r} /></li>)}</ul>;
}
