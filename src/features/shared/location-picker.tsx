"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { parsePoint, validPoint, type GeoPoint } from "@/lib/geo-point";

function PinMap({ point, onChange }: { point: GeoPoint | null; onChange: (p: GeoPoint) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<CircleMarker | null>(null);
  const latest = useRef(point);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const usable = useRef(false);
  useEffect(() => { latest.current = point; }, [point]);
  useEffect(() => {
    let live = true;
    void import("leaflet").then(L => {
      if (!live || !container.current) return;
      const p = latest.current;
      const m = L.map(container.current).setView(p ? [p.lat, p.lng] : [27, 30], p ? 17 : 5);
      map.current = m;
      const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
      tiles.on("tileload", () => { usable.current = true; });
      tiles.on("tileerror", () => { if (live) setFailed(true); });
      m.on("click", e => { if (usable.current) onChange({ lat: e.latlng.lat, lng: e.latlng.lng }); });
      marker.current = L.circleMarker([0, 0], { radius: 9, color: "#fff", weight: 3, fillColor: "#f97316", fillOpacity: 1 });
      setReady(true);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; map.current?.remove(); map.current = null; marker.current = null; usable.current = false; };
  }, [onChange]);
  useEffect(() => {
    if (!ready || !map.current || !marker.current) return;
    if (!point) { marker.current.remove(); return; }
    marker.current.setLatLng([point.lat, point.lng]).addTo(map.current);
    map.current.setView([point.lat, point.lng], Math.max(map.current.getZoom(), 16));
  }, [point?.lat, point?.lng, ready, point]);
  return <div className="space-y-2">
    <div ref={container} className="h-64 w-full overflow-hidden rounded-control border border-line bg-canvas" aria-label="اضغط على الخريطة لتحديد المكان" />
    {failed && <p role="status" className="text-xs text-warning-ink">الخريطة مش متاحة بالكامل. استخدم GPS أو الإحداثيات اليدوية.</p>}
    <p className="text-xs text-ink-muted">قرّب الخريطة واضغط على مكان التسليم بالضبط. خرائط OpenStreetMap.</p>
  </div>;
}

/** Only obtains location on explicit click. Manual entry is always available. */
export function LocationPicker({ initialLat = "", initialLng = "", label = "موقعك على الخريطة", error, prefix = "" }: { initialLat?: string; initialLng?: string; label?: string; error?: string; prefix?: string }) {
  const [lat, setLat] = useState(initialLat);
  const [lng, setLng] = useState(initialLng);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [mapOpen, setMapOpen] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const parsed = parsePoint(lat, lng);
  const point = parsed.ok ? parsed.point : null;
  const change = useRef((p: GeoPoint) => {
    request.current++;
    setBusy(false); setAccuracy(null); setNotice("");
    setLat(p.lat.toFixed(6)); setLng(p.lng.toFixed(6));
  }).current;
  useEffect(() => {
    const parent = box.current?.closest("form");
    const invalidate = () => { request.current++; };
    const reset = () => { invalidate(); setBusy(false); setLat(initialLat); setLng(initialLng); setNotice(""); setAccuracy(null); };
    parent?.addEventListener("reset", reset);
    return () => { invalidate(); parent?.removeEventListener("reset", reset); };
  }, [initialLat, initialLng]);
  function locate() {
    if (!navigator.geolocation) { setNotice("المتصفح مش بيدعم GPS. حدد مكانك من الخريطة أو اكتب الإحداثيات."); return; }
    const token = ++request.current; setBusy(true); setNotice("");
    navigator.geolocation.getCurrentPosition(pos => {
      if (token !== request.current) return;
      setBusy(false);
      const { latitude, longitude, accuracy } = pos.coords;
      if (!validPoint(latitude, longitude)) { setNotice("تعذر تحديد الموقع. جرّب تاني."); return; }
      setLat(latitude.toFixed(6)); setLng(longitude.toFixed(6));
      setAccuracy(Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null);
    }, err => {
      if (token !== request.current) return;
      setBusy(false);
      setNotice(err.code === 1 ? "اسمح للموقع باستخدام المكان من إعدادات المتصفح أو حدد مكانك يدويًا." : "تعذر الحصول على موقعك. شغّل GPS وجرب تاني أو حدد المكان يدويًا.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  function clear() { request.current++; setLat(""); setLng(""); setAccuracy(null); setNotice(""); setBusy(false); }
  return <div ref={box} className="space-y-3 rounded-card border border-line bg-surface-muted p-3 sm:p-4">
    <div className="flex items-center gap-2 font-bold"><Icon name="pin" className="size-5 text-accent" />{label} (اختياري)</div>
    <p className="text-sm text-ink-muted">ثبّت المكان بدقة عشان المندوب يوصل أسهل. اختار منطقة التوصيل الصحيحة بنفسك.</p>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Button type="button" loading={busy} onClick={locate}><Icon name="navigation" className="size-4" /> حدد موقعي بالـ GPS</Button>
      <Button type="button" variant="outline" onClick={() => setMapOpen(v => !v)}>{mapOpen ? "إخفاء الخريطة" : "حدد على الخريطة"}</Button>
    </div>
    {mapOpen && <PinMap point={point} onChange={change} />}
    {point && <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-success-soft p-2 text-sm text-success-ink">
      <span>تم اختيار الموقع{accuracy != null ? ` · دقة تقريبية ${accuracy} متر` : ""}</span>
      <button type="button" onClick={clear} className="font-bold underline">إزالة الموقع</button>
    </div>}
    {accuracy != null && accuracy > 100 && <p className="text-xs text-warning-ink">الدقة ضعيفة. حاول تظبط المكان على الخريطة.</p>}
    <details open={!parsed.ok || undefined}>
      <summary className="cursor-pointer text-sm font-semibold text-ink-muted">الإحداثيات اليدوية</summary>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Field label="خط العرض" name={prefix ? prefix + "Lat" : "lat"} dir="ltr" inputMode="decimal" value={lat} onChange={e => { request.current++; setBusy(false); setLat(e.target.value); setAccuracy(null); }} />
        <Field label="خط الطول" name={prefix ? prefix + "Lng" : "lng"} dir="ltr" inputMode="decimal" value={lng} onChange={e => { request.current++; setBusy(false); setLng(e.target.value); setAccuracy(null); }} />
      </div>
    </details>
    {!parsed.ok && <p role="alert" className="text-sm text-danger-ink">اكتب خط العرض والطول الصحيحين معًا أو امسح الاثنين.</p>}
    {(notice || error) && <p role="alert" className="text-sm text-warning-ink">{error || notice}</p>}
  </div>;
}
