import { notFound, redirect } from "next/navigation";

// The Meta button takes one URL-safe suffix. Destination pages enforce login and ownership.
export default async function MerchantAlertLink({ params }: { params: Promise<{ target: string }> }) {
  const { target } = await params;
  const match = /^(orders|wanted)-([a-zA-Z0-9_-]{1,64})$/.exec(target);
  if (!match) notFound();
  redirect(`/merchant/${match[1]}/${match[2]}`);
}
