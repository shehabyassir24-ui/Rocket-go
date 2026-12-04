import { logoutAction } from "@/app/(auth)/actions";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { driverNav } from "@/features/shared/nav";
import { LocationSharer } from "@/features/tracking/location-sharer";
import { requireRole } from "@/server/auth/guards";
import { driverIsCarrying } from "@/server/tracking/service";

export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireRole("DRIVER");
  const nav = driverNav("/driver");
  const carrying = await driverIsCarrying(user.id).catch(() => false);
  return (
    <DashboardShell areaLabel="لوحة السائق" groups={nav.groups} mobileItems={nav.mobile} user={{ name: user.name, subtitle: user.phone }} logoutAction={logoutAction}>
      <LocationSharer active={carrying} />
      {children}
    </DashboardShell>
  );
}
