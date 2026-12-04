"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

interface Point {
  lat: number;
  lng: number;
}
interface Tracking {
  deliveryStatus: string;
  driver: (Point & { name: string; updatedAt: string; accuracyM: number | null }) | null;
  shop: (Point & { name: string }) | null;
  destination: Point | null;
  eta?: { fromMinutes: number; toMinutes: number } | null;
}

const POLL_MS = 8000;
const CAIRO: [number, number] = [30.0444, 31.2357];

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "دلوقتي";
  const m = Math.round(s / 60);
  return m === 1 ? "من دقيقة" : `من ${m} دقايق`;
}

/** Straight-line distance in km (good enough for "about X km away"). */
function km(a: Point, b: Point): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Live map of one order on its way: the driver (moving), the shop and the delivery address. Positions refresh every
 * 8 seconds while the page is visible. Map tiles © OpenStreetMap contributors.
 */
export function LiveOrderMap({ orderId, className, viewer = "customer" }: { orderId: string; className?: string; viewer?: "customer" | "shop" }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const driverMarker = useRef<Marker | null>(null);
  const fitted = useRef(false);
  const [data, setData] = useState<Tracking | null>(null);
  const [, tick] = useState(0);

  // Load the tracking data.
  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const res = await fetch(`/api/v1/orders/${encodeURIComponent(orderId)}/tracking`, { cache: "no-store" });
        if (res.ok && !stop) setData((await res.json()) as Tracking);
      } catch {
        /* offline: next tick */
      }
    }
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
      tick((n) => n + 1);
    }, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [orderId]);

  // Create the map once (Leaflet needs the browser, so it is loaded here).
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      map.current = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(CAIRO, 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      map.current.on("dragstart zoomstart", () => {
        fitted.current = true; // the person moved the map: stop re-centring it
      });
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Draw the markers whenever new data arrives.
  useEffect(() => {
    if (!data) return;
    void import("leaflet").then((L) => {
      const m = map.current;
      const g = layer.current;
      if (!m || !g) return;
      const icon = (kind: "driver" | "shop" | "home") => L.divIcon({ className: `rk-pin rk-pin-${kind}`, html: '<span class="rk-pin-dot"></span>', iconSize: [40, 40], iconAnchor: [20, 20] });
      g.eachLayer((l) => {
        if (l !== driverMarker.current) g.removeLayer(l);
      });
      const points: [number, number][] = [];
      if (data.shop) {
        L.marker([data.shop.lat, data.shop.lng], { icon: icon("shop"), title: data.shop.name, keyboard: false }).addTo(g);
        points.push([data.shop.lat, data.shop.lng]);
      }
      if (data.destination) {
        L.marker([data.destination.lat, data.destination.lng], { icon: icon("home"), title: "عنوان التوصيل", keyboard: false }).addTo(g);
        points.push([data.destination.lat, data.destination.lng]);
      }
      if (data.driver) {
        const at: [number, number] = [data.driver.lat, data.driver.lng];
        if (driverMarker.current) driverMarker.current.setLatLng(at);
        else driverMarker.current = L.marker(at, { icon: icon("driver"), title: `السائق ${data.driver.name}`, zIndexOffset: 1000, keyboard: false }).addTo(g);
        points.push(at);
      } else if (driverMarker.current) {
        g.removeLayer(driverMarker.current);
        driverMarker.current = null;
      }
      if (!fitted.current && points.length) {
        if (points.length === 1) m.setView(points[0]!, 15);
        else m.fitBounds(points, { padding: [40, 40], maxZoom: 16 });
        if (data.driver) fitted.current = true;
      } else if (fitted.current && data.driver && !m.getBounds().contains([data.driver.lat, data.driver.lng])) {
        m.panTo([data.driver.lat, data.driver.lng]);
      }
    });
  }, [data]);

  const distance = data?.driver && data.destination ? km(data.driver, data.destination) : null;
  return (
    <section aria-label="خريطة التوصيل المباشرة" className={cn("overflow-hidden rounded-card border border-line bg-surface shadow-card", className)}>
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 className="flex items-center gap-2 font-bold">
          <span className="relative flex size-2.5">
            <span className={cn("absolute inline-flex size-full rounded-full", data?.driver ? "animate-ping bg-success opacity-75" : "")} />
            <span className={cn("relative inline-flex size-2.5 rounded-full", data?.driver ? "bg-success" : "bg-line-strong")} />
          </span>
          تتبّع السائق مباشر
        </h2>
        <p className="text-xs text-ink-muted">
          {data?.driver ? (
            <>
              {data.driver.name} · آخر تحديث {ago(data.driver.updatedAt)}
              {distance !== null ? <> · على بعد حوالي <span className="num">{distance < 1 ? `${Math.round(distance * 1000)} متر` : `${distance.toFixed(1)} كم`}</span></> : null}
            </>
          ) : (
            "موقع السائق هيظهر أول ما يبدأ التوصيل ويفتح التطبيق"
          )}
        </p>
      </header>
      {data?.eta ? (
        <p className="border-t border-line bg-brand-soft px-4 py-2 text-sm">
          الوصول المتوقع: <b className="num">{data.eta.fromMinutes}–{data.eta.toMinutes} دقيقة</b>
        </p>
      ) : null}
      <div ref={box} className="h-72 w-full bg-canvas sm:h-80" />
      <footer className="flex flex-wrap gap-4 px-4 py-2 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5"><span className="rk-legend rk-pin-driver" /> السائق</span>
        <span className="flex items-center gap-1.5"><span className="rk-legend rk-pin-shop" /> المحل</span>
        <span className="flex items-center gap-1.5"><span className="rk-legend rk-pin-home" /> {viewer === "customer" ? "عنوانك" : "عنوان العميل"}</span>
        <span className="ms-auto flex items-center gap-1"><Icon name="info" className="size-3.5" /> الموقع تقريبي</span>
      </footer>
    </section>
  );
}
