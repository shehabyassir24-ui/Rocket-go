"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useCart } from "@/features/cart/cart-provider";
import type { OrderLine } from "@/features/shared/types";

/** "Order again": puts the same products back in the cart (prices and availability are re-checked at checkout). */
export function ReorderButton({ merchantId, merchantName, items }: { merchantId: string; merchantName: string; items: OrderLine[] }) {
  const { dispatch } = useCart();
  const router = useRouter();
  const lines = items.filter((i) => !i.id.includes(":")); // a product that no longer exists cannot be re-added
  if (lines.length === 0) return null;
  return (
    <button
      type="button"
      onClick={() => {
        for (const i of lines) dispatch({ type: "add", line: { productId: i.id, merchantId, merchantName, name: i.name, priceCents: i.unitPriceCents }, quantity: i.quantity });
        router.push("/cart");
      }}
      className="flex w-fit items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-bold text-navy-950 shadow-gold transition active:scale-95"
    >
      <Icon name="repeat" className="size-4" /> اطلب تاني من {merchantName}
    </button>
  );
}
