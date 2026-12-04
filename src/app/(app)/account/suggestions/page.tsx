import type { Metadata } from "next";
import { requireRole } from "@/server/auth/guards";
import { SuggestionsPage } from "@/features/suggestions/suggestions-page";

export const metadata: Metadata = { title: "الاقتراحات" };

export default async function CustomerSuggestionsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user } = await requireRole("CUSTOMER");
  const { tab } = await searchParams;
  return <SuggestionsPage user={user} base="/account" tab={tab} />;
}
