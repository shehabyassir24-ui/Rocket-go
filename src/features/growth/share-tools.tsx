"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/** Native share sheet on phones; on computers it copies the link instead. */
export function ShareButton({ title, text, url, className, label = "شارك" }: { title: string; text: string; url: string; className?: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function share() {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      // the person closed the share sheet: nothing to do
    }
  }
  return (
    <button type="button" onClick={share} className={className}>
      <Icon name={done ? "check" : "share"} className="size-4" />
      {done ? "اتنسخ اللينك" : label}
    </button>
  );
}

export function CopyButton({ value, label = "انسخ", className }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 2500);
        } catch {
          // clipboard blocked: the value is visible on screen to copy by hand
        }
      }}
      className={cn("inline-flex items-center justify-center gap-1.5", className)}
    >
      <Icon name={done ? "check" : "clipboard"} className="size-4" />
      {done ? "اتنسخ" : label}
    </button>
  );
}
