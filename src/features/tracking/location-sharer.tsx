"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

const SEND_EVERY_MS = 10_000;

type State = "off" | "sharing" | "denied" | "unsupported";

/**
 * While the driver carries an order, their phone shares its position (every ~10 seconds, while this page is open) so
 * the customer and the shop see the scooter move on the map. Stops by itself once nothing is being carried.
 */
export function LocationSharer({ active }: { active: boolean }) {
  const [state, setState] = useState<State>("off");
  const last = useRef(0);

  useEffect(() => {
    if (!active) {
      setState("off");
      return;
    }
    if (!("geolocation" in navigator)) {
      setState("unsupported");
      return;
    }
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        setState("sharing");
        const now = Date.now();
        if (now - last.current < SEND_EVERY_MS) return;
        last.current = now;
        void fetch("/api/v1/driver/location", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null }),
          keepalive: true,
        }).catch(() => {});
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "sharing"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [active]);

  if (!active || state === "off") return null;
  if (state === "sharing")
    return (
      <p className="mb-4 flex items-center gap-2 rounded-control bg-success-soft px-3 py-2 text-sm font-semibold text-success-ink">
        <Icon name="navigation" className="size-4" /> بنشارك موقعك مع العميل والمحل لحد ما توصّل. خلّي الصفحة دي مفتوحة.
      </p>
    );
  return (
    <p role="alert" className="mb-4 flex items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm font-semibold text-warning-ink">
      <Icon name="alert" className="size-4" />
      {state === "denied" ? "اسمح للموقع يوصل لمكانك (GPS) من إعدادات المتصفح، عشان العميل يتابعك على الخريطة." : "موبايلك مش بيدعم مشاركة الموقع من المتصفح."}
    </p>
  );
}
