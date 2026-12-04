"use client";

/**
 * Remembers the browser's "install this app" offer (Chrome, Edge, Samsung Internet on Android and desktop) so any
 * button can use it later. The offer arrives once, early, as `beforeinstallprompt`; listenForInstallOffer() is called
 * from the root layout so it is never missed. iPhone Safari has no such offer: there the person adds the site from
 * the Share menu, so the UI shows the steps instead.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallMode = "installed" | "prompt" | "ios" | "manual";

let offer: InstallPromptEvent | null = null;
let installed = false;
let listening = false;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function listenForInstallOffer() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our own button instead of the browser's mini bar
    offer = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    offer = null;
    notify();
  });
}

export function subscribeInstall(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** True when the page runs as the installed app (home-screen icon), not in a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support tells them apart.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function installMode(): InstallMode {
  if (installed || isStandalone()) return "installed";
  if (offer) return "prompt";
  if (isIos()) return "ios";
  return "manual";
}

/** Shows the browser's install dialog. Resolves true if the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const current = offer;
  if (!current) return false;
  offer = null; // an offer can be used once
  await current.prompt();
  const { outcome } = await current.userChoice;
  if (outcome === "accepted") installed = true;
  notify();
  return outcome === "accepted";
}
