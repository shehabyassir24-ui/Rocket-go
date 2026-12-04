import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { hasPermission } from "@/lib/auth/permissions";
import { VEHICLE_LABELS } from "@/lib/vehicles";
import { requirePermission } from "@/server/auth/guards";
import { listAllDrivers } from "@/server/drivers/service";
import { AdminDriverForm } from "@/features/admin/drivers-admin";

export const metadata: Metadata = { title: "السائقين" };

export default async function AdminDriversPage() {
  const { user } = await requirePermission("users.view");
  const drivers = await listAllDrivers(user);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">السائقين</h1>
      {hasPermission(user, "users.manage") ? <AdminDriverForm /> : null}
      {drivers.length === 0 ? (
        <EmptyState icon="truck" title="مفيش سائقين لسه">ضيف أول سائق من الفورم اللي فوق.</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drivers.map((d) => (
            <li key={d.id}>
              <Card className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold">{d.name}</h3>
                  <Badge tone={d.accountStatus === "SUSPENDED" ? "danger" : d.isActive ? "success" : "warning"}>{d.accountStatus === "SUSPENDED" ? "موقوف" : d.isActive ? "نشط" : "متوقف مؤقتاً"}</Badge>
                </div>
                <p className="ltr-isolate num text-start text-sm text-ink-muted">{d.phone}</p>
                <p className="text-sm">المركبة: <strong>{VEHICLE_LABELS[d.vehicleType]}</strong></p>
                <p className="text-xs text-ink-muted">{d.shopName ? `تابع لمحل ${d.shopName}` : "سائق المنصة"}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-muted">لإيقاف أو حذف حساب سائق ادخل على صفحة المستخدمين وابحث برقمه.</p>
    </div>
  );
}
