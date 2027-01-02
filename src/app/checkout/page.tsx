import type { Metadata } from "next";
import { SiteShell } from "@/components/layout/site-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CheckoutView, type CheckoutPoints } from "@/features/public/checkout-view";
import { db } from "@/lib/db";
import { pointsSummary } from "@/server/points/service";
import { listMyAddresses } from "@/server/addresses/service";
import { listOpenZones } from "@/server/addresses/zones";
import { getCurrentSession } from "@/server/auth/session";

/** The customer's points and what they can spend them on (from admin settings). Null when they cannot be read. */
async function loadPoints(userId: string): Promise<CheckoutPoints | null> {
  try {
    const p = await pointsSummary(db, userId);
    return { balance: p.balance, perOrder: p.perOrder, minOrderEgp: p.minOrderEgp, freeDeliveryCost: p.options[0]!.cost, discountCost: p.options[1]!.cost, discountCents: p.options[1]!.valueCents ?? 0 };
  } catch {
    return null;
  }
}

export const metadata: Metadata = { title: "تأكيد الطلب" };

export default async function CheckoutPage() {
  const session = await getCurrentSession();
  const customer = session?.user.role === "CUSTOMER" ? session.user : null;
  const [rows, zones, points] = customer ? await Promise.all([listMyAddresses(customer), listOpenZones(), loadPoints(customer.id)]) : [[], [], null];
  const feeByZone = new Map(zones.map((z) => [z.id, z.feeCents]));
  // feeCents is what the server would charge for the first shop for this address today; null = the zone is closed right now.
  const addresses = rows.map((a) => ({ id: a.id, label: a.label ?? "عنوان", line: a.line, hasLocation: a.lat != null && a.lng != null, zoneName: a.zone?.name, feeCents: a.zoneId ? (feeByZone.get(a.zoneId) ?? null) : null }));
  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader title="تأكيد الطلب" description="راجع طلباتك لكل نشاط قبل التأكيد." />
        <CheckoutView
          points={points}
          signedIn={customer !== null}
          addresses={addresses}
        />
      </div>
    </SiteShell>
  );
}
