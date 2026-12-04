"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { OrderChat } from "./order-chat";

/** "Message the shop" button; the chat (and its polling) starts only once it is opened. */
export function ChatToggle({ orderId, label }: { orderId: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-fit items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-canvas"
      >
        <Icon name="messageCircle" className="size-4 text-accent-deep" />
        {open ? "إخفاء المحادثة" : label}
      </button>
      {open ? <OrderChat orderId={orderId} /> : null}
    </div>
  );
}
