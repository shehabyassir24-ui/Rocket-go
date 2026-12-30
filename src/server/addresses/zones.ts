import "server-only";
import { db } from "@/lib/db";

export interface OpenZone { id: string; name: string; feeCents: number }

/** A batched live read instead of two additional database round-trips per zone.
 * Same effective-date selection as resolveZoneFee; checkout still revalidates the selected rate. */
export async function listOpenZones(): Promise<OpenZone[]> {
  const now = new Date();
  const zones = await db.deliveryZone.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, fees: {
      where: { effectiveFrom: { lte: now } },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      take: 1, select: { feeCents: true },
    } },
  });
  return zones.flatMap(z => z.fees[0] ? [{ id:z.id,name:z.name,feeCents:z.fees[0].feeCents }] : []);
}
