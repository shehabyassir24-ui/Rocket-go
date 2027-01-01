"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ScooterArt, SkylineArt } from "@/components/brand/art";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";

const SEEN = "rocket_intro_seen";
/** When the scooter leaves the ground (ms): the launch sound starts here. Matches `intro-ride` in intro.css. */
const TAKE_OFF_MS = 650;
const AUTO_CLOSE_MS = 3000;
const FADE_MS = 180;

/**
 * Opening screen, once per browser session on the home page. The store renders
 * behind it immediately; no API, timer or media download gates page loading.
 * Skip, tap or Escape dismiss it immediately. Respect reduced motion and the
 * browser's autoplay policy (never force sound on a click to dismiss).
 */
export function IntroSplash() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const shouldShow = useRef<boolean | null>(null);
  const stopSound = useRef<AbortController | null>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dismissing = useRef(false);

  useEffect(() => {
    if (shouldShow.current === null) {
      let seen = false;
      try {
        seen = window.sessionStorage.getItem(SEEN) === "1";
      } catch {
        /* Storage can be unavailable. */
      }
      shouldShow.current = !seen && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (shouldShow.current) {
        try { window.sessionStorage.setItem(SEEN, "1"); } catch { /* continue */ }
      }
    }
    // Keep the decision across React's development effect cleanup/replay.
    if (!shouldShow.current) return;
    const audio = new AbortController();
    stopSound.current = audio;
    setOpen(true);
    const launch = window.setTimeout(() => {
      if (!dismissing.current) void import("./launch-sound").then(({ tryAutoplayLaunch }) => { if (!audio.signal.aborted) return tryAutoplayLaunch(audio.signal); }).catch(() => {});
    }, TAKE_OFF_MS);
    const close = window.setTimeout(() => {
      dismissing.current = true;
      audio.abort();
      setLeaving(true);
    }, AUTO_CLOSE_MS);
    return () => {
      window.clearTimeout(launch);
      window.clearTimeout(close);
      audio.abort();
    };
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // A real top-layer modal makes the rest of the document inert without toggling
    // body overflow or resizing the storefront when the splash appears/disappears.
    if (!dialog.open) dialog.showModal();
    skipButton.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setOpen(false), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  function enter() {
    if (dismissing.current) return;
    dismissing.current = true;
    stopSound.current?.abort();
    setLeaving(true);
  }

  if (!open) return null;
  // Portalled to <body> so it stays above page content and navigation.
  return createPortal(
    <dialog
      ref={dialogRef}
      onCancel={(event) => { event.preventDefault(); enter(); }}
      aria-modal="true"
      aria-label="مرحباً بك في Rocket"
      onClick={enter}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); enter(); }
        if (event.key === "Tab") { event.preventDefault(); skipButton.current?.focus(); }
      }}
      className={`intro fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-navy-950 text-white transition-opacity duration-[180ms] ${leaving ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      {/* sky: glow, stars, skyline and the road */}
      <div aria-hidden="true" className="rocket-hero absolute inset-0" />
      <div aria-hidden="true" className="intro-stars absolute inset-0" />
      <SkylineArt className="intro-skyline pointer-events-none absolute inset-x-0 bottom-16 h-44 w-full" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-navy-900">
        <div className="intro-road absolute inset-x-0 top-6 h-1.5" />
      </div>

      {/* orange trail drawn along the flight path */}
      <svg aria-hidden="true" width="1000" height="600" viewBox="0 0 1000 600" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
        <path className="intro-trail" d="M640 520 C 520 520, 420 470, 330 360 S 160 90, -40 -40" fill="none" stroke="#FF7A1A" strokeWidth="6" strokeLinecap="round" />
        <path className="intro-trail intro-trail-2" d="M660 540 C 540 540, 440 500, 350 390 S 190 120, -10 -20" fill="none" stroke="#FFB066" strokeWidth="2.5" strokeLinecap="round" />
      </svg>

      {/* the scooter: ride in, lean back, ignite, fly away */}
      <div aria-hidden="true" className="intro-ride absolute inset-x-0 bottom-10 mx-auto w-[min(70vw,380px)]">
        <div className="intro-bob relative">
          <span className="intro-flame absolute -right-[42%] top-[36%] h-[30%] w-[62%]" />
          <ScooterArt moving className="relative w-full drop-shadow-2xl" />
        </div>
      </div>

      {/* the brand lands after the scooter leaves */}
      <div className="relative flex flex-col items-center gap-5 px-6 text-center">
        <div className="intro-logo relative flex size-44 items-center justify-center">
          <span className="absolute inset-0 intro-ring rounded-full border border-accent/40" />
          <span className="absolute inset-6 intro-ring intro-ring-late rounded-full border border-accent/30" />
          <Logo size={128} priority className="relative shadow-gold" />
        </div>
        <p className="intro-text intro-title text-5xl sm:text-6xl"><Wordmark tagline /></p>
        <p className="intro-text intro-tagline text-lg font-bold">كل اللي تحتاجه.. <span className="text-accent">نوصّلهولك!</span></p>
        <p className="intro-text intro-hint text-sm text-silver-dim">المس الشاشة للدخول</p>
      </div>

      <button
        type="button"
        ref={skipButton}
        onClick={(event) => { event.stopPropagation(); enter(); }}
        className="absolute end-4 top-[max(1rem,env(safe-area-inset-top))] min-h-11 rounded-full border border-white/20 bg-navy-900/60 px-5 py-2 text-sm font-semibold text-silver hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        تخطي
      </button>
    </dialog>,
    document.body,
  );
}
