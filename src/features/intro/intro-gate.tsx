"use client";

import { useEffect, useState, type ComponentType } from "react";

export function IntroGate() {
  const [Splash, setSplash] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try { if (sessionStorage.getItem("rocket_intro_seen") === "1") return; } catch { /* temporary private mode */ }
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g") return;
    let canceled = false;
    const started = performance.now();
    const cancel = () => { canceled = true; };
    window.addEventListener("pointerdown", cancel, { once: true });
    window.addEventListener("keydown", cancel, { once: true });
    // Never show a late overlay after the person has started browsing. Repeat visits don't download the splash chunk.
    void import("./intro-splash").then(({ IntroSplash }) => {
      if (!canceled && performance.now() - started < 1200) setSplash(() => IntroSplash);
    }).catch(() => {});
    return () => {
      canceled = true;
      window.removeEventListener("pointerdown", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, []);
  return Splash ? <Splash /> : null;
}
