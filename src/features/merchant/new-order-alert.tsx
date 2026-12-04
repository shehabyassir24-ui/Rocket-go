"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

const SEEN = "rocket_merchant_new_orders";

/** Two short rising notes, made in the browser (no sound file to download). */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* sound is a bonus */
  }
}

/**
 * Rings and shows a banner when the number of new orders goes up (the dashboard re-reads its data every 20 seconds),
 * and puts the count in the tab title so a shop with the tab in the background still notices.
 */
export function NewOrderAlert({ count }: { count: number }) {
  const [show, setShow] = useState(false);
  const base = useRef<string | null>(null);

  useEffect(() => {
    base.current ??= document.title.replace(/^\(\d+\)\s*/, "");
    document.title = count > 0 ? `(${count}) ${base.current}` : base.current;
    let previous = count;
    try {
      previous = Number(window.sessionStorage.getItem(SEEN) ?? count);
      window.sessionStorage.setItem(SEEN, String(count));
    } catch {
      /* no storage */
    }
    if (count > previous) {
      chime();
      setShow(true);
      if ("vibrate" in navigator) navigator.vibrate?.([120, 80, 120]);
    }
  }, [count]);

  if (!show || count === 0) return null;
  return (
    <div role="alert" className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md animate-rise-in items-center gap-3 rounded-card bg-accent p-3 font-bold text-navy-950 shadow-pop">
      <Icon name="bell" className="size-6" />
      <Link href="/merchant/orders?tab=new" onClick={() => setShow(false)} className="flex-1">
        وصلك طلب جديد! <span className="num">({count})</span> اضغط تشوفه
      </Link>
      <button type="button" onClick={() => setShow(false)} aria-label="إغلاق" className="rounded-full p-1 hover:bg-navy-950/10">
        <Icon name="x" className="size-5" />
      </button>
    </div>
  );
}
