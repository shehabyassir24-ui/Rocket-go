import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { loadBusinessTypes } from "@/features/public/data";
import { NewRequestForm } from "@/features/wanted/new-request-form";
import { listMyAddresses } from "@/server/addresses/service";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "اطلب حاجة مش لاقيها" };

export default async function NewWantedPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requireRole("CUSTOMER");
  const { q } = await searchParams;
  const [types, addresses] = await Promise.all([loadBusinessTypes(), listMyAddresses(user)]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="اطلب حاجة مش لاقيها" description="اكتب اسمها أو صوّرها، وإحنا نعرضها على المحلات. العروض هتوصلك إشعار." />
      <Card className="p-5 sm:p-6">
        <NewRequestForm types={types} addresses={addresses.map((a) => ({ id: a.id, label: a.label, line: a.line }))} initialTitle={q?.slice(0, 80)} />
      </Card>
    </div>
  );
}
