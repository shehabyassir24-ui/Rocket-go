"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";

const SEND_EVERY_MS = 10_000;
type State = "waiting" | "sharing" | "denied" | "unsupported" | "failed" | "paused";

/** The open driver dashboard checks assignments even when a dispatcher changes them in another session.
 * Location is reported only during an assigned delivery and only while the document is visible.
 */
export function LocationSharer({ active }: { active: boolean }) {
  const [carrying, setCarrying] = useState(active);
  const [visible, setVisible] = useState(true);
  const [state, setState] = useState<State>("waiting");
  const [retry, setRetry] = useState(0);
  useEffect(() => { setCarrying(active); }, [active]);
  useEffect(() => {
    let live = true;
    let inFlight = false;
    async function status() {
      if (!live || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const res = await fetch("/api/v1/driver/location", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (live) setCarrying(data.carrying === true);
        } else if (live && (res.status === 401 || res.status === 403)) setCarrying(false);
      } catch { /* next poll; POST still checks eligibility */ }
      finally { inFlight = false; }
    }
    function visibility() { setVisible(!document.hidden); if (!document.hidden) void status(); }
    visibility();
    const interval = setInterval(status, 15_000);
    document.addEventListener("visibilitychange", visibility);
    return () => { live = false; clearInterval(interval); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  useEffect(() => {
    if (!carrying || !visible) return;
    if (!navigator.geolocation) { setState("unsupported"); return; }
    let live = true, sending = false, requesting = false;
    let last = 0, lastSuccess = 0;
    setState("waiting");
    async function send(pos: GeolocationPosition) {
      if (!live || document.hidden || sending || Date.now() - last < SEND_EVERY_MS) return;
      sending = true; last = Date.now();
      try {
        const res = await fetch("/api/v1/driver/location", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Number.isFinite(pos.coords.accuracy) ? Math.min(100000, Math.max(0, pos.coords.accuracy)) : null }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw Error("location");
        const result = await res.json();
        if (!live) return;
        if (!result.sharing) { setCarrying(false); setState("paused"); return; }
        lastSuccess = Date.now(); setState("sharing");
      } catch { if (live) setState("failed"); }
      finally { sending = false; }
    }
    function fail(err: GeolocationPositionError) {
      if (live) setState(err.code === err.PERMISSION_DENIED ? "denied" : "failed");
    }
    const position = (pos: GeolocationPosition) => { if (live) void send(pos); };
    const options = { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 };
    const watch = navigator.geolocation.watchPosition(position, fail, options);
    // A stationary driver may receive no watch events. Take fresh readings periodically rather than replaying old fixes.
    const timer = setInterval(() => {
      if (!live || document.hidden) return;
      if (lastSuccess && Date.now() - lastSuccess > 45_000) setState("failed");
      if (requesting || sending || Date.now() - last < SEND_EVERY_MS) return;
      requesting = true;
      navigator.geolocation.getCurrentPosition(pos => { requesting = false; position(pos); }, err => { requesting = false; fail(err); }, options);
    }, SEND_EVERY_MS);
    return () => { live = false; clearInterval(timer); navigator.geolocation.clearWatch(watch); };
  }, [carrying, visible, retry]);

  if (!carrying) return null;
  const sharing = visible && state === "sharing";
  return <div role="status" className={`mb-4 flex flex-wrap items-center gap-2 rounded-control px-3 py-2 text-sm font-semibold ${sharing ? "bg-success-soft text-success-ink" : "bg-warning-soft text-warning-ink"}`}>
    <Icon name={sharing ? "navigation" : "alert"} className="size-4" />
    <span className="flex-1">{sharing ? "موقعك بيتشارك مع العميل والمحل. خلّي الصفحة مفتوحة أثناء التوصيل."
      : !visible ? "مشاركة الموقع متوقفة طالما الصفحة في الخلفية."
      : state === "denied" ? "اسمح باستخدام الموقع من إعدادات المتصفح."
      : state === "unsupported" ? "المتصفح مش بيدعم مشاركة الموقع."
      : state === "failed" ? "تعذر تحديث الموقع. راجع النت والـ GPS."
      : "جاري تحديد موقعك وإرساله..."}</span>
    {!sharing && visible && ["denied", "failed"].includes(state) && <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>حاول تاني</button>}
  </div>;
}
