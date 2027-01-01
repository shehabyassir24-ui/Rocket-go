"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { IScannerControls } from "@zxing/browser";

export function BarcodeCamera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const cb = useRef(onCode);
  useEffect(() => { cb.current = onCode; }, [onCode]);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!active) return;
    let disposed = false, found = false;
    const stop = () => {
      controls.current?.stop(); controls.current = null;
      if (video.current?.srcObject instanceof MediaStream) video.current.srcObject.getTracks().forEach(t => t.stop());
    };
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (disposed || !video.current) return;
        const reader = new BrowserMultiFormatReader();
        const scanner = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video.current, (result, _err, scannerControls) => {
          if (!result || disposed || found) return;
          found = true; scannerControls.stop(); stop(); setActive(false); cb.current(result.getText());
        });
        if (disposed || found) scanner.stop(); else controls.current = scanner;
      } catch {
        if (!disposed) { setError("لم نتمكن من فتح الكاميرا. اسمح باستخدامها أو اكتب الباركود يدويًا."); setActive(false); }
      }
    })();
    return () => { disposed = true; stop(); };
  }, [active]);
  return <div className="flex flex-col gap-2">
    <Button type="button" variant="outline" onClick={() => { setError(""); setActive(v => !v); }}>{active ? "إغلاق الكاميرا" : "فتح الكاميرا"}</Button>
    {active && <video ref={video} autoPlay muted playsInline className="aspect-video w-full max-w-sm rounded-control bg-black" />}
    {error && <p role="alert" className="text-sm text-ink-muted">{error}</p>}
  </div>;
}
