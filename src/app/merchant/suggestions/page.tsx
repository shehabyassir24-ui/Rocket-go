import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { SuggestionsPage } from "@/features/suggestions/suggestions-page";

export const metadata: Metadata = { title: "الاقتراحات" };

export default async function MerchantSuggestionsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const { tab } = await searchParams;
  return <SuggestionsPage user={user} base="/merchant" tab={tab} />;
}
