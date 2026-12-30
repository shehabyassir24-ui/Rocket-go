"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";

const AssistantPanel = dynamic(() => import("./assistant-panel").then(m => m.AssistantPanel), {
  ssr: false,
  loading: () => <div className="rounded-card border border-line bg-surface p-4 text-sm" role="status">جاري فتح المساعد…</div>,
});

export function FaqAssistant() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // Keep checkout and order conversations clear of floating controls.
  if (!path || path.startsWith("/admin") || path.startsWith("/driver") || path === "/checkout" ||
      /^\/(merchant|account)\/(wanted|orders)\/[^/]+\/?$/.test(path)) return null;
  return (
    <div className="fixed bottom-20 end-3 z-40 flex flex-col items-end gap-2 sm:end-5 lg:bottom-6">
      {open && <AssistantPanel onClose={() => setOpen(false)} merchant={path.startsWith("/merchant")} />}
      {!open && <button type="button" aria-label="افتح مساعد روكيت" aria-expanded={open}
        onClick={() => setOpen(true)} className="rk-home-tile flex size-12 items-center justify-center gap-2 rounded-full bg-accent text-navy-950 shadow-lg focus-visible:ring-2 focus-visible:ring-accent sm:w-auto sm:px-4">
        <Icon name="messageCircle" className="size-5" /><span className="hidden text-sm font-bold sm:inline">مساعد روكيت</span>
      </button>}
    </div>
  );
}
