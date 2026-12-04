"use client";

import { useEffect } from "react";
import { listenForInstallOffer } from "@/features/pwa/install-store";

/** Registers the service worker (production only) and starts listening for the browser's install offer. */
export function RegisterServiceWorker() {
  useEffect(() => {
    listenForInstallOffer();
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Installation is a progressive enhancement; the site works without it.
    });
  }, []);
  return null;
}
