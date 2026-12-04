"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";

const INTERVAL_MS = 15_000;

let audio: AudioContext | null = null;

/** Browsers only allow sound after the person has touched the page once; the context is created then. */
function unlockAudio() {
  if (audio) return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (Ctx) audio = new Ctx();
}

/** A short two-tone chime, made in the browser (no sound file to download). */
export function playChime() {
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume();
  const now = audio.currentTime;
  for (const [i, freq] of [880, 1320].entries()) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = now + i * 0.18;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }
  navigator.vibrate?.([120, 60, 120]);
}

interface Latest {
  unreadCount: number;
  items: { id: string; title: string }[];
}

/**
 * Signed-in pages only. Checks the inbox every 15 seconds (and when the tab comes back) and, when a new notification
 * arrives, plays a chime and shows its title. A push message received by the service worker triggers the same at once.
 */
export function NotificationWatcher() {
  const toast = useToast();
  const lastId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let stopped = false;
    const announce = (title: string) => {
      playChime();
      toast.show(`🔔 ${title}`, "info");
    };
    const check = async (silent = false) => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/v1/notifications?unread=1&limit=1", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const body = (await res.json()) as { data?: Latest } & Partial<Latest>;
        const data = body.data ?? (body as Latest);
        const top = data.items?.[0];
        const id = top?.id ?? null;
        if (!silent && lastId.current !== undefined && id && id !== lastId.current) announce(top!.title);
        lastId.current = id;
      } catch {
        // offline or signed out: try again next time
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "rocket-push") {
        announce(typeof e.data.title === "string" ? e.data.title : "إشعار جديد");
        void check(true); // remember it, so the next check does not chime a second time
      }
    };
    const onVisible = () => void check();
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMessage);
    void check();
    const timer = setInterval(() => void check(), INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [toast]);
  return null;
}
