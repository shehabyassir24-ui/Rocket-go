import "server-only";
import { LIVE_LOCATION_MAX_AGE_MS } from "@/lib/geo-point";
import { db } from "@/lib/db";
import { estimateEta, type Eta, type LatLng } from "@/lib/eta";

const FRESH_MS = LIVE_LOCATION_MAX_AGE_MS;

function pt(lat: number | null | undefined, lng: number | null | undefined): LatLng | null {
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

/** Delivery estimates for these sub-orders (only those where one makes sense). Callers must already be allowed to see them. */
export async function etaForOrders(orderIds: string[], now = new Date()): Promise<Map<string, Eta>> {
  const out = new Map<string, Eta>();
  if (orderIds.length === 0) return out;
  const rows = await db.order.findMany({
    where: { id: { in: orderIds } },
    select: {
      id: true,
      parentOrderId: true,
      orderStatus: true,
      deliveryStatus: true,
      approvedAt: true,
      addressSnap: true,
      merchant: { select: { lat: true, lng: true, prepMinutes: true } },
      delivery: { select: { assignedAt: true, driverId: true, driver: { select: { location: true } } } },
    },
  });
  const parents = [...new Set(rows.map((r) => r.parentOrderId).filter((x): x is string => !!x))];
  // Stops the same driver still has to pick up for the same checkout (multi-shop orders).
  const pending = parents.length
    ? await db.order.findMany({ where: { parentOrderId: { in: parents }, deliveryStatus: "DRIVER_ASSIGNED" }, select: { id: true, parentOrderId: true, delivery: { select: { driverId: true } } } })
    : [];
  for (const r of rows) {
    const loc = r.delivery?.driver?.location;
    const driver = loc && (!r.delivery?.assignedAt || loc.updatedAt >= r.delivery.assignedAt) && now.getTime() - loc.updatedAt.getTime() < FRESH_MS ? { lat: loc.lat, lng: loc.lng } : null;
    const snap = (r.addressSnap ?? null) as { lat?: number | null; lng?: number | null } | null;
    const driverId = r.delivery?.driverId;
    const extraStops = driverId ? pending.filter((p) => p.id !== r.id && p.parentOrderId === r.parentOrderId && p.delivery?.driverId === driverId).length : 0;
    const eta = estimateEta({
      orderStatus: r.orderStatus,
      deliveryStatus: r.deliveryStatus,
      approvedAt: r.approvedAt,
      prepMinutes: r.merchant.prepMinutes,
      shop: pt(r.merchant.lat, r.merchant.lng),
      destination: pt(snap?.lat, snap?.lng),
      driver,
      extraStops,
      now,
    });
    if (eta) out.set(r.id, eta);
  }
  // One driver carrying several shops of the same order brings them together: show the later arrival for all.
  const groupOf = (r: (typeof rows)[number]) => (r.parentOrderId && r.delivery?.driverId ? `${r.parentOrderId}:${r.delivery.driverId}` : null);
  const latest = new Map<string, Eta>();
  for (const r of rows) {
    const g = groupOf(r);
    const eta = out.get(r.id);
    if (!g || !eta) continue;
    const cur = latest.get(g);
    if (!cur || eta.toMinutes > cur.toMinutes) latest.set(g, eta);
  }
  for (const r of rows) {
    const g = groupOf(r);
    if (g && out.has(r.id) && latest.has(g)) out.set(r.id, latest.get(g)!);
  }
  return out;
}
