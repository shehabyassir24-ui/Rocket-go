"use client";

import { tripFee } from "@/lib/orders/trip-fee";
import { Icon } from "@/components/ui/icon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/states";
import { LinkButton } from "@/components/ui/link-button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { placeOrderAction } from "@/features/customer/actions";
import { useCart } from "@/features/cart/cart-provider";
import { groupByMerchant } from "@/features/cart/cart-state";
import { formatNumber } from "@/lib/format";
import { formatEgp } from "@/lib/money";

export interface CheckoutAddress {
  id: string;
  label: string;
  line: string;
  zoneName?: string | undefined;
  hasLocation?: boolean;
  /** Base delivery fee for this address today; null when the zone is closed. */
  feeCents: number | null;
}

export interface CheckoutPoints {
  balance: number;
  perOrder: number;
  minOrderEgp: number;
  freeDeliveryCost: number;
  discountCost: number;
  discountCents: number;
}

type Reward = "FREE_DELIVERY" | "DISCOUNT";

interface CheckoutViewProps {
  signedIn: boolean;
  /** The customer's points and reward prices (admin settings). Null = unknown or guest. */
  points?: CheckoutPoints | null;
  /** The signed-in customer's saved addresses (empty for guests). */
  addresses?: CheckoutAddress[];
}

/**
 * Checkout review. It shows what will be sent (items per merchant) and keeps delivery fees separate.
 * Totals and the delivery fee are decided by the server; the order only exists once the server accepts it.
 */
export function CheckoutView({ signedIn, points, addresses = [] }: CheckoutViewProps) {
  const { lines, hydrated, dispatch } = useCart();
  const router = useRouter();
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [pending, startTransition] = useTransition();
  const chosenAddress = addresses.find((a) => a.id === addressId);
  // One key per attempt-set: retrying after a network error must not create a second order.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await placeOrderAction({
        idempotencyKey,
        addressId,
        lines: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, expectedUnitPriceCents: l.priceCents })),
        reward,
        expectedTotalCents: fee !== null ? goodsCents + pricing.total - rewardCents : null,
      });
      if (result.ok) {
        dispatch({ type: "clear" });
        router.push(`/account/orders/${result.parentOrderId}`);
        return;
      }
      if (result.prices) dispatch({ type: "reprice", prices: result.prices });
      setError(result.error);
    });
  }

  if (!hydrated) return <Skeleton className="h-64" />;
  if (lines.length === 0) {
    return (
      <EmptyState icon="cart" title="لا توجد عناصر لتأكيدها" action={<LinkButton href="/explore">استكشف الأنشطة</LinkButton>}>
        أضف منتجات إلى السلة أولاً.
      </EmptyState>
    );
  }
  const groups = groupByMerchant(lines);
  const fee = chosenAddress?.feeCents ?? null;
  const pricing = tripFee(groups, fee ?? 0);
  const biggest = groups.reduce((m, g) => Math.max(m, g.subtotalCents), 0);
  // Mirrors the server (which decides): the reward goes on the shop with the biggest basket.
  const rewardCents = reward === "FREE_DELIVERY" ? (fee ?? 0) : reward === "DISCOUNT" && points ? Math.min(points.discountCents, biggest) : 0;
  const goodsCents = groups.reduce((n, g) => n + g.subtotalCents, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">عنوان التوصيل</h2>
          {!signedIn ? (
            <p className="text-sm text-ink-muted">سجّل الدخول لاختيار عنوان التوصيل.</p>
          ) : addresses.length === 0 ? (
            <>
              <Notice tone="warning">لا يوجد عنوان محفوظ. أضف عنواناً لتتمكن من تأكيد الطلب.</Notice>
              <LinkButton href="/account/addresses" variant="outline" className="w-fit">إضافة عنوان</LinkButton>
            </>
          ) : (
            <>
              <Select label="اختر العنوان" name="addressId" value={addressId} onChange={(e) => setAddressId(e.target.value)}>
                {addresses.map((a) => <option key={a.id} value={a.id}>{a.label}{a.zoneName ? ` — ${a.zoneName}` : ""} — {a.line}</option>)}
              </Select>
              {chosenAddress && <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>{chosenAddress.hasLocation ? "✓ موقع التسليم محفوظ" : "ضيف موقعك بالـ GPS لتسهيل وصول المندوب"}</span>
                <Link className="font-semibold text-accent-deep underline" href="/account/addresses">إدارة العناوين</Link>
              </div>}
              {chosenAddress && chosenAddress.feeCents === null ? <Notice tone="danger">منطقة هذا العنوان غير متاحة للتوصيل الآن. اختر عنواناً آخر.</Notice> : <p className="text-xs text-ink-muted">{fee === null ? "اختر العنوان لمعرفة سعر التوصيل." : fee === 0 ? "التوصيل مجاني لهذه المنطقة." : <>رسم المنطقة {formatEgp(fee)} مرة واحدة، وكل محل إضافي في نفس الطلب {formatEgp(pricing.extra)}.</>}</p>}
            </>
          )}
        </Card>

        {groups.map((g) => (
          <Card key={g.merchantId} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold">{g.merchantName}</h3>
              <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-ink-muted">طلب فرعي مستقل</span>
            </div>
            <ul className="flex flex-col gap-1.5 text-sm">
              {g.lines.map((l) => (
                <li key={l.productId} className="flex items-center justify-between gap-3">
                  <span>{l.name} <span className="num text-ink-muted">× {formatNumber(l.quantity)}</span></span>
                  <span className="num font-semibold">{formatEgp(l.priceCents * l.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-line pt-2 text-sm">
              <span className="text-ink-muted">منتجات هذا النشاط</span>
              <span className="num font-bold">{formatEgp(g.subtotalCents)}</span>
            </div>
            {fee !== null && groups.length > 1 && <div className="flex justify-between text-sm"><span>{g.merchantId === pricing.primary ? "رسم المنطقة" : "محل إضافي"}</span><b>{formatEgp(pricing.forShop(g.merchantId))}</b></div>}
            <p className="text-xs text-ink-muted">يُدفع لهذا النشاط بتحويل مستقل، ويُرفع له إيصال خاص به.</p>
          </Card>
        ))}
      </div>

      <aside className="flex h-fit flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-card lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">قبل التأكيد</h2>
        {points ? (
          <div className="flex flex-col gap-2 rounded-control border border-line p-3">
            <p className="flex items-center justify-between text-sm">
              <span className="font-bold">نقاطك</span>
              <span className="num font-bold">{formatNumber(points.balance)} نقطة</span>
            </p>
            <RewardOption
              label={groups.length > 1 ? "إعفاء من رسم المنطقة فقط" : "توصيل مجاني"}
              cost={points.freeDeliveryCost}
              balance={points.balance}
              checked={reward === "FREE_DELIVERY"}
              disabled={fee === 0}
              onChange={(on) => setReward(on ? "FREE_DELIVERY" : null)}
            />
            <RewardOption
              label={`خصم ${formatEgp(points.discountCents)} على المنتجات`}
              cost={points.discountCost}
              balance={points.balance}
              checked={reward === "DISCOUNT"}
              onChange={(on) => setReward(on ? "DISCOUNT" : null)}
            />
            <p className="text-xs text-ink-muted">
              بتكسب <span className="num">{formatNumber(points.perOrder)}</span> نقطة على كل طلب يوصلك قيمته <span className="num">{formatNumber(points.minOrderEgp)}</span> جنيه أو أكتر. لو الطلب اتلغى نقاطك بترجعلك.
            </p>
          </div>
        ) : null}
        <dl className="flex flex-col gap-2 text-sm">
          {groups.map((g) => (
            <div key={g.merchantId} className="flex items-center justify-between gap-3">
              <dt className="truncate text-ink-muted">{g.merchantName}</dt>
              <dd className="num font-semibold">{formatEgp(g.subtotalCents)}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
            <dt className="text-ink-muted">رسوم التوصيل</dt>
            <dd className="num font-semibold">{fee !== null ? formatEgp(pricing.total) : <span className="text-xs text-ink-muted">اختر عنواناً</span>}</dd>
          </div>
          {rewardCents > 0 ? (
            <div className="flex items-center justify-between gap-3 text-success">
              <dt>خصم النقاط</dt>
              <dd className="num font-semibold">− {formatEgp(rewardCents)}</dd>
            </div>
          ) : null}
          {fee !== null ? (
            <div className="flex items-center justify-between gap-3 text-base">
              <dt className="font-bold">الإجمالي</dt>
              <dd className="num font-bold">{formatEgp(goodsCents + pricing.total - rewardCents)}</dd>
            </div>
          ) : null}
        </dl>
        <ul className="flex flex-col gap-1.5 rounded-control bg-success-soft/60 p-3 text-xs text-success-ink">
          <li className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-3.5 shrink-0" /> السعر اللي شايفه هو اللي هتدفعه: مفيش رسوم خدمة ولا رسوم مخفية، ولو أي رقم زاد قبل التأكيد هنوقف الطلب ونوريك الجديد.</li>
          <li className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-3.5 shrink-0" /> كود استلام سري يظهر لك بس، والطلب مايتقفلش «اتسلّم» غير لما تقوله للسائق.</li>
          <li className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-3.5 shrink-0" /> لو الطلب اتأخر عن الوقت المتوقع، نقاط تعويض بتتضافلك لوحدها.</li>
        </ul>

        {!signedIn ? (
          <>
            <Notice tone="warning">سجّل الدخول بحساب عميل لتأكيد الطلب. سلتك محفوظة على هذا الجهاز.</Notice>
            <LinkButton href="/login?next=%2Fcheckout" size="lg">تسجيل الدخول</LinkButton>
            <p className="text-center text-sm text-ink-muted">
              ليس لديك حساب؟ <Link href="/register" className="font-semibold text-brand underline">إنشاء حساب</Link>
            </p>
          </>
        ) : (
          <>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button size="lg" className="w-full" loading={pending} disabled={!addressId || chosenAddress?.feeCents === null} onClick={confirm}>تأكيد الطلب</Button>
          </>
        )}
      </aside>
    </div>
  );
}

function RewardOption({ label, cost, balance, checked, disabled, onChange }: { label: string; cost: number; balance: number; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const enough = balance >= cost;
  const off = !enough || disabled;
  return (
    <label className={`flex min-h-11 items-center gap-3 rounded-control px-2 py-1.5 text-sm ${off ? "opacity-60" : "cursor-pointer hover:bg-canvas"}`}>
      <input type="checkbox" className="size-4 accent-brand" checked={checked} disabled={off} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex-1 font-semibold">{label}</span>
      <span className="num text-xs text-ink-muted">{enough ? `${formatNumber(cost)} نقطة` : `محتاج ${formatNumber(cost - balance)} نقطة كمان`}</span>
    </label>
  );
}
