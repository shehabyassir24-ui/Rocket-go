"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { installMode, promptInstall, subscribeInstall, type InstallMode } from "./install-store";

/** The current install state; null until mounted (server render shows nothing install-related). */
function useInstallMode(): InstallMode | null {
  const [mode, setMode] = useState<InstallMode | null>(null);
  useEffect(() => {
    const update = () => setMode(installMode());
    update();
    return subscribeInstall(update);
  }, []);
  return mode;
}

/** Runs the browser's install dialog where there is one, otherwise opens the steps. */
function useInstall() {
  const mode = useInstallMode();
  const [steps, setSteps] = useState(false);
  async function install() {
    if (mode === "prompt") await promptInstall();
    else setSteps(true);
  }
  const stepsModal = <InstallSteps open={steps} ios={mode === "ios"} onClose={() => setSteps(false)} />;
  return { mode, install, stepsModal };
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-navy-950">{n}</span>
      <span className="pt-0.5 text-ink">{children}</span>
    </li>
  );
}

function InstallSteps({ open, ios, onClose }: { open: boolean; ios: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="ثبّت تطبيق Rocket" variant="sheet" footer={<Button onClick={onClose}>تمام</Button>}>
      {ios ? (
        <ol className="flex flex-col gap-3">
          <Step n={1}>افتح الموقع من متصفح <b>Safari</b>.</Step>
          <Step n={2}>
            اضغط زرار المشاركة <Icon name="share" className="inline size-5 align-text-bottom text-accent-deep" /> تحت في نص الشاشة.
          </Step>
          <Step n={3}>
            انزل واختار <b>«إضافة إلى الشاشة الرئيسية»</b> <Icon name="plusSquare" className="inline size-5 align-text-bottom text-accent-deep" />.
          </Step>
          <Step n={4}>اضغط <b>«إضافة»</b>، وهتلاقي أيقونة Rocket على شاشة موبايلك.</Step>
        </ol>
      ) : (
        <ol className="flex flex-col gap-3">
          <Step n={1}>افتح قائمة المتصفح <b>⋮</b> (فوق على الشمال أو اليمين).</Step>
          <Step n={2}>
            اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.
          </Step>
          <Step n={3}>اضغط <b>«تثبيت»</b>، وهتلاقي أيقونة Rocket على شاشة موبايلك.</Step>
        </ol>
      )}
    </Modal>
  );
}

/** Settings row: install the app, or say it is already installed. */
export function InstallAppRow() {
  const { mode, install, stepsModal } = useInstall();
  if (mode === null) return null;
  return (
    <li>
      <button
        type="button"
        onClick={install}
        disabled={mode === "installed"}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start hover:bg-canvas disabled:hover:bg-transparent"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-brand-soft text-ink">
          <Icon name={mode === "installed" ? "checkCircle" : "download"} className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{mode === "installed" ? "تطبيق Rocket مثبّت" : "نزّل تطبيق Rocket"}</span>
          <span className="block text-sm text-ink-muted">{mode === "installed" ? "بتستخدم التطبيق دلوقتي" : "أيقونة على شاشة موبايلك، تفتح بسرعة من غير متصفح"}</span>
        </span>
      </button>
      {stepsModal}
    </li>
  );
}

const DISMISSED = "rocket_install_dismissed_at";
const QUIET_DAYS = 14;
const SHOW_AFTER_MS = 6000;

/**
 * A small card above the bottom tab bar inviting the person to install the app. Shown on the storefront only, after a
 * few seconds, when installing is possible (an install offer, or iPhone Safari), and not again for two weeks after
 * "لاحقاً". Never shown inside the installed app.
 */
export function InstallBanner() {
  const { mode, install, stepsModal } = useInstall();
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(true);
  const pathname = usePathname();

  useEffect(() => {
    try {
      const at = Number(window.localStorage.getItem(DISMISSED) ?? 0);
      if (Date.now() - at < QUIET_DAYS * 86_400_000) return;
    } catch {
      /* no storage: show it */
    }
    setHidden(false);
    const timer = window.setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  function later() {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISSED, String(Date.now()));
    } catch {
      /* ignore */
    }
  }

  const checkingOut = pathname.startsWith("/checkout") || pathname.startsWith("/cart");
  const show = ready && !hidden && !checkingOut && (mode === "prompt" || mode === "ios");
  return (
    <>
      {show ? (
        <div
          role="region"
          aria-label="تثبيت التطبيق"
          className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md animate-[rise-in_0.4s_ease-out] items-center gap-3 rounded-card border border-line bg-surface p-3 text-ink shadow-pop lg:bottom-5"
        >
          <Logo size={44} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">نزّل تطبيق Rocket</p>
            <p className="text-xs text-ink-muted">أسرع، ومن غير متصفح، وبمساحة صغيرة جداً.</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1">
            <Button size="sm" onClick={() => void install()}>
              تثبيت
            </Button>
            <button type="button" onClick={later} className="text-xs font-semibold text-ink-muted hover:text-ink">
              لاحقاً
            </button>
          </div>
        </div>
      ) : null}
      {stepsModal}
    </>
  );
}
