import "server-only";
import type { Prisma } from "@prisma/client";

export const MAX_ACTIVE_CUSTOMERS = 3;
type Tx = Prisma.TransactionClient;
export async function lockTrip(tx: Tx, parentId: string | null) {
  if (parentId) await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(7301,hashtext(${parentId}))`;
}

// Serialize every assignment path before counting, including simultaneous claims from two tabs.
export async function hasDriverCapacity(tx: Tx, driverId: string, customerId: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(7302,hashtext(${driverId}))`;
  const active = await tx.order.findMany({
    where: { delivery: { driverId }, deliveryStatus: { in: ["DRIVER_ASSIGNED","PICKED_UP","OUT_FOR_DELIVERY"] },
      orderStatus: { notIn: ["CANCELLED","REJECTED","DELIVERED"] } },
    distinct: ["customerId"], select: { customerId: true },
  });
  return active.length < MAX_ACTIVE_CUSTOMERS || active.some(o => o.customerId === customerId);
}
