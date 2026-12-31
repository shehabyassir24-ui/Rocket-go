import "server-only";
import { db } from "@/lib/db";
import { hasPermission, type Actor, type Permission } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";

type QueueItem = { label: string; description: string; href: string; permission: Permission; count: () => Promise<number> };

/** Aggregate current work only, never expose another permission's data. Counts aren't limited by list-page pagination. */
export async function adminWorkQueue(actor: Actor, now = new Date()) {
  if (actor.role !== "ADMIN") throw new AuthorizationError();
  const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
  const checks: QueueItem[] = [
    { label: "تجار جدد", description: "طلبات انضمام تنتظر المراجعة", href: "/admin/merchants", permission: "merchants.review", count: () => db.merchant.count({ where: { status: "PENDING_REVIEW" } }) },
    { label: "طلبات بدون مندوب", description: "طلبات مؤكدة الدفع وجاهزة للإسناد أو التجهيز", href: "/admin/orders", permission: "orders.view", count: () => db.order.count({ where: { orderStatus: { in: ["APPROVED", "PREPARING", "READY"] }, paymentStatus: "CONFIRMED", deliveryStatus: { in: ["NOT_STARTED", "AWAITING_DRIVER"] } } }) },
    { label: "توصيلات متعثرة", description: "طلبات نشطة لم يكتمل توصيلها", href: "/admin/orders", permission: "orders.view", count: () => db.order.count({ where: { deliveryStatus: "FAILED", orderStatus: { notIn: ["CANCELLED", "REJECTED", "DELIVERED"] } } }) },
    { label: "إعلانات قيد المراجعة", description: "راجع طلب الإعلان وإثبات الدفع", href: "/admin/local", permission: "settings.manage", count: () => db.localAd.count({ where: { status: "pending" } }) },
    { label: "مشاوير تنتظر التسعير", description: "طلبات توصيل مباشر واردة من العملاء", href: "/admin/courier", permission: "settings.manage", count: () => db.courierTrip.count({ where: { status: "REQUESTED" } }) },
    { label: "اشتراكات تنتظر المراجعة", description: "طلبات شراء عضوية التاجر", href: "/admin/payments", permission: "payments.review", count: () => db.membershipPurchase.count({ where: { status: "PENDING" } }) },
    { label: "عضويات قرب الانتهاء", description: "عضويات تنتهي خلال 7 أيام، تواصل للتجديد", href: "/admin/merchants", permission: "merchants.review", count: () => db.membership.count({ where: { expiresAt: { gt: now, lte: nextWeek }, merchant: { status: "APPROVED" } } }) },
    { label: "مطلوب بلا عروض", description: "طلبات منتجات عامة سارية ولم يصلها أي عرض", href: "/admin/wanted", permission: "complaints.manage", count: () => db.wantedRequest.count({ where: { status: "OPEN", expiresAt: { gt: now }, closedByAdminId: null, targetMerchantId: null, offers: { none: {} } } }) },
    { label: "تسويات مناديب مستحقة", description: "طلبات مؤهلة تم تحصيلها ولم تستلم روكيت حصتها", href: "/admin/delivery-finance", permission: "settlements.manage", count: () => db.deliveryRecord.count({ where: { rocketShareCents: { gt: 0 }, rocketSettledAt: null, collectionStatus: "COLLECTED", collectedAt: { not: null }, deliveredAt: { not: null }, order: { orderStatus: "DELIVERED", deliveryStatus: "DELIVERED" } } }) },
  ];
  return Promise.all(checks.filter(item => hasPermission(actor, item.permission)).map(async ({ label, description, href, count }) => ({ label, description, href, count: await count() })));
}
