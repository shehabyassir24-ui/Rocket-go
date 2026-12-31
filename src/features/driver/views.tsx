"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { LinkButton } from "@/components/ui/link-button";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/rocket/status-badge";
import { Icon } from "@/components/ui/icon";
import type { FormState } from "@/lib/form-state";
import { DELIVERY_STATUS } from "@/features/shared/status";
import { formatDateTime, formatNumber } from "@/lib/format";
import { formatEgp } from "@/lib/money";
import { driverDeliveryAction } from "./actions";
import type { DriverDeliveryRow, DriverHomeData } from "./data";

const idle: FormState = {};

function DeliveryCard({ d, actionable }: { d: DriverDeliveryRow; actionable: boolean }) {
  const [state, action, pending] = useActionState(driverDeliveryAction, idle);
  const picked = d.deliveryStatus === "PICKED_UP" || d.deliveryStatus === "OUT_FOR_DELIVERY";
  const status = DELIVERY_STATUS[d.deliveryStatus as keyof typeof DELIVERY_STATUS];
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">طلب <span className="num">#{formatNumber(d.number)}</span> — {d.shop}</h3>
        {status ? <StatusBadge status={status} /> : null}
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">العنوان</dt>
          <dd className="font-semibold">{d.addressLine || "—"}</dd>
          {d.landmark ? <dd className="text-sm">علامة مميزة: <span className="font-semibold">{d.landmark}</span></dd> : null}
        </div>
        {d.addressNotes ? <div className="sm:col-span-2 rounded-control bg-accent/15 px-3 py-2"><dt className="text-ink-muted text-xs">تعليمات العميل</dt><dd className="font-semibold">{d.addressNotes}</dd></div> : null}
        <div>
          <dt className="text-ink-muted">العميل</dt>
          <dd className="font-semibold">{d.customerName} · <a className="ltr-isolate num text-brand underline" href={`tel:${d.customerPhone}`}>{d.customerPhone}</a></dd>
        </div>
        <div><dt className="text-ink-muted">رسوم التوصيل المطلوب تحصيلها نقداً</dt><dd className="num font-bold">{formatEgp(d.feeToCollectCents)}</dd></div>
        <div><dt className="text-ink-muted">أُسند في</dt><dd className="num">{formatDateTime(d.assignedAt)}</dd></div>
      </dl>
      {d.rocketShareCents !== null && <div className="rounded-control bg-surface-muted p-3 text-sm">
        <p>حصة المندوب: <b>{formatEgp(d.feeToCollectCents - d.rocketShareCents)}</b> · حصة روكيت: <b>{formatEgp(d.rocketShareCents)}</b></p>
        <p className="mt-1 text-xs text-ink-muted">{d.rocketSettledAt ? "تم تسجيل التسوية" : d.deliveryStatus === "DELIVERED" && d.collectionStatus === "COLLECTED" ? d.rocketShareCents > 0 ? "تسوية مع الإدارة بانتظار تسجيل السداد" : "لا توجد حصة مستحقة لروكيت" : "الحصة مشروطة بإتمام التسليم وتحصيل الرسوم"}</p>
      </div>}
      {actionable && (d.shopMapUrl || d.customerMapUrl) ? (
        <div className="flex flex-wrap gap-2">
          {!picked && d.shopMapUrl ? (
            <a href={d.shopMapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-4 py-2 text-sm font-semibold text-white">
              <Icon name="navigation" className="size-4" /> الطريق للمحل
            </a>
          ) : null}
          {d.customerMapUrl ? (
            <a href={d.customerMapUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${picked ? "bg-accent text-navy-950" : "border border-line"}`}>
              <Icon name="navigation" className="size-4" /> الطريق للعميل
            </a>
          ) : null}
        </div>
      ) : null}
      {actionable ? (
        <form action={action} className="flex flex-col gap-2 border-t border-line pt-3">
          <input type="hidden" name="orderId" value={d.orderId} />
          {picked ? (
            <>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                كود الاستلام (اطلبه من العميل وهو بيستلم)
                <input name="code" inputMode="numeric" autoComplete="off" pattern="[0-9]{4}" maxLength={4} placeholder="••••" aria-label="كود الاستلام" className="num w-32 rounded-control border border-line bg-surface px-3 py-2 text-center text-lg tracking-[0.4em]" />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="feeCollected" value="yes" defaultChecked /> حصّلت رسوم التوصيل نقداً
              </label>
            </>
          ) : null}
          <input name="note" maxLength={300} placeholder={picked ? "ملاحظة (مطلوبة إن لم تُحصَّل الرسوم أو تعذر التسليم)" : "سبب تعذر الاستلام (عند الإبلاغ)"} aria-label="ملاحظة" className="rounded-control border border-line bg-surface px-3 py-2 text-sm" />
          <div className="flex flex-wrap gap-2">
            {picked ? <Button type="submit" name="command" value="deliver" loading={pending}>تم التسليم</Button> : <Button type="submit" name="command" value="pickUp" loading={pending}>استلمت الطلب من النشاط</Button>}
            <Button type="submit" variant="danger" name="command" value="fail" loading={pending}>تعذّر التوصيل</Button>
          </div>
          {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
          {state.message ? <Notice tone="success">{state.message}</Notice> : null}
        </form>
      ) : (
        <p className="text-xs text-ink-muted">{d.deliveredAt ? `سُلّم في ${formatDateTime(d.deliveredAt)} · ` : ""}تحصيل الرسوم: {d.collectionStatus}</p>
      )}
    </Card>
  );
}

export function DeliveryList({ rows, actionable, emptyTitle, emptyText }: { rows: DriverDeliveryRow[]; actionable: boolean; emptyTitle: string; emptyText: string }) {
  if (rows.length === 0) return <EmptyState icon="navigation" title={emptyTitle}>{emptyText}</EmptyState>;
  return <ul className="flex flex-col gap-4">{rows.map((r) => <li key={r.orderId}><DeliveryCard d={r} actionable={actionable} /></li>)}</ul>;
}

export function DriverHomeView({ data, base }: { data: DriverHomeData; base: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="بانتظار الاستلام" icon="list" value={formatNumber(data.waitingPickup)} />
        <StatCard label="في الطريق" icon="navigation" value={formatNumber(data.onTheRoad)} />
        <StatCard label="سلّمتها اليوم" icon="checkCircle" tone="success" value={formatNumber(data.completedToday)} />
        <StatCard label="مكافآتك (نجوم)" icon="star" tone="warning" value={formatNumber(data.starsBalance)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`${base}/board`}>طلبات متاحة</LinkButton>
        <LinkButton href={`${base}/tasks`} variant="outline">الطلبات المسندة إليّ</LinkButton>
        <LinkButton href={`${base}/trip`} variant="outline">قيد التوصيل</LinkButton>
      </div>
      <p className="text-xs text-ink-muted">تظهر حصة التوصيل المتفق عليها قبل قبول الطلب. راجع كشف التسويات من سجل التوصيل.</p>
    </div>
  );
}
