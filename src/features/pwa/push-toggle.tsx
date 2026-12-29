"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/** unsupported: this browser cannot; ios-install: iPhone needs the installed app first; denied: blocked in browser settings. */
export type PushState = "unsupported" | "ios-install" | "denied" | "off" | "on";

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

async function checkDevice(endpoint: string, test: boolean) {
  const res = await fetch("/api/v1/push", {
    method: "PATCH", headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, test }),
  });
  if (!res.ok) throw new Error(String(res.status));
  return await res.json() as { registered: boolean; sent: boolean };
}

async function currentState(): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub || Notification.permission !== "granted") return "off";
  return (await checkDevice(sub.endpoint, false)).registered ? "on" : "off";
}

/** Phone-notification state for this device, plus turning it on/off. */
export function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    currentState().then((value) => { if (active) setState(value); }, () => {
      if (active) { setState("off"); setError("تعذّر التأكد من تسجيل الجهاز. جرّب التفعيل تاني."); }
    });
    return () => { active = false; };
  }, []);

  const enable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const keyRes = await fetch("/api/v1/push", { cache: "no-store" });
      if (!keyRes.ok) throw new Error("key");
      const { publicKey } = (await keyRes.json()) as { publicKey: string };
      const reg = await registration();
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
      const json = sub.toJSON();
      const res = await fetch("/api/v1/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } }) });
      if (!res.ok) throw new Error("save");
      setState("on");
    } catch {
      setError("مقدرناش نفعّل الإشعارات دلوقتي. جرّب تاني.");
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await fetch("/api/v1/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }, []);

  const test = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      const result = sub ? await checkDevice(sub.endpoint, true) : null;
      if (!result?.registered) {
        await sub?.unsubscribe();
        setState("off");
        setError("فعّل الإشعارات من جديد على الجهاز ده.");
      } else {
        setError(result.sent ? "بعتنا إشعار تجريبي. لو مظهرش راجع إشعارات المتصفح في إعدادات الموبايل." : "تعذّر إرسال التجربة. حاول تاني بعد شوية.");
      }
    } catch (err) {
      setError(err instanceof Error && err.message === "429" ? "جرّب بعد ١٠ دقايق." : "تعذّر اختبار الإشعارات. راجع اتصالك.");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable, disable, test };
}

const HINT: Record<PushState, string> = {
  on: "هيوصلك إشعار على الموبايل بكل جديد في طلباتك حتى لو الموقع مقفول",
  off: "اعرف أول بأول لما طلبك يتقبل أو يخرج أو يوصل، حتى والموقع مقفول",
  denied: "الإشعارات مقفولة من إعدادات المتصفح. افتحها من إعدادات الموقع في المتصفح",
  "ios-install": "على الآيفون: ثبّت تطبيق Rocket الأول على الشاشة الرئيسية، وبعدين فعّلها من جوه التطبيق",
  unsupported: "المتصفح ده مش بيدعم الإشعارات. جرّب Chrome أو ثبّت التطبيق",
};

/** Settings row for signed-in people. */
export function PushSettingRow({ merchant = false }: { merchant?: boolean }) {
  const { state, busy, error, enable, disable, test } = usePush();
  if (state === null) return null;
  const actionable = state === "on" || state === "off";
  return (
    <li className="flex min-h-14 items-center gap-3 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-brand-soft text-ink">
        <Icon name="bell" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">إشعارات الموبايل</span>
        <span role="status" className="block text-sm text-ink-muted">
          {error ?? (merchant && actionable ? (state === "on" ? "مفعّلة على الجهاز ده. اضغط على التنبيه لفتح الطلب أو الرسالة." : "اعرف فورًا لما يجيلك طلب أو رسالة من عميل حتى لو الموقع مقفول.") : HINT[state])}
        </span>
        {state === "on" ? (
          <button type="button" className="min-h-11 font-bold text-ink underline underline-offset-4" disabled={busy} onClick={() => void test()}>
            إرسال إشعار تجريبي
          </button>
        ) : null}
      </span>
      {actionable ? (
        <Button size="sm" variant={state === "on" ? "outline" : "primary"} disabled={busy} onClick={() => void (state === "on" ? disable() : enable())}>
          {state === "on" ? "إيقاف" : "تفعيل"}
        </Button>
      ) : null}
    </li>
  );
}

const DISMISSED = "rocket_push_prompt_dismissed_at";
const QUIET_DAYS = 7;

/** A card on the dashboards asking to turn on phone notifications. Hidden once on, or for a week after "لاحقاً". */
export function PushPrompt({ text }: { text: string }) {
  const { state, busy, error, enable } = usePush();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      const at = Number(window.localStorage.getItem(DISMISSED) ?? 0);
      setHidden(Date.now() - at < QUIET_DAYS * 86_400_000);
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden || (state !== "off" && state !== "ios-install")) return null;
  function later() {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISSED, String(Date.now()));
    } catch {
      /* ignore */
    }
  }
  return (
    <div role="region" aria-label="إشعارات الموبايل" className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 text-ink shadow-card">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-navy-950">
        <Icon name="bell" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">فعّل إشعارات الموبايل</p>
        <p className="text-sm text-ink-muted">{error ?? (state === "ios-install" ? HINT["ios-install"] : text)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        {state === "off" ? (
          <Button size="sm" disabled={busy} onClick={() => void enable()}>
            تفعيل
          </Button>
        ) : null}
        <button type="button" onClick={later} className="text-xs font-semibold text-ink-muted hover:text-ink">
          لاحقاً
        </button>
      </div>
    </div>
  );
}
