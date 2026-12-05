"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { useCart } from "@/features/cart/cart-provider";

/** Puts a suggested basket in the cart (prices and availability are re-checked at checkout). */
export function AddBasketButton({ merchantId, merchantName, lines }: { merchantId: string; merchantName: string; lines: { productId: string; name: string; priceCents: number; quantity: number }[] }) {
  const { dispatch } = useCart();
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        for (const l of lines) dispatch({ type: "add", line: { productId: l.productId, merchantId, merchantName, name: l.name, priceCents: l.priceCents }, quantity: l.quantity });
        router.push("/cart");
      }}
      className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-bold text-navy-950 shadow-gold transition active:scale-95"
    >
      <Icon name="cart" className="size-4" /> حطها في السلة
    </button>
  );
}
