"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ScooterArt, SkylineArt } from "@/components/brand/art";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";
import { playLaunch, tryAutoplayLaunch } from "./launch-sound";

const SEEN = "rocket_intro_seen";
/** When the scooter leaves the ground (ms): the launch sound starts here. Matches `intro-ride` in globals.css. */
const TAKE_OFF_MS = 1000;
const AUTO_CLOSE_MS = 5600;

/**
 * Opening screen, once per browser session on the home page. The delivery scooter rides in, its exhaust lights up and it
 * takes off into the sky leaving an orange trail, then the logo lands. A rocket launch sound plays at take-off if the
 * browser allows it; otherwise on the first touch. Touch anywhere (or "تخطي") to enter. Skipped for reduced motion.
 */
export function IntroSplash() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const played = useRef(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN) === "1";
      window.sessionStorage.setItem(SEEN, "1");
    } catch {
      /* no storage: show it, it will simply show again next time */
    }
    if (seen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setOpen(true);
    const launch = window.setTimeout(() => {
      void tryAutoplayLaunch().then((ok) => { if (ok) played.current = true; });
    }, TAKE_OFF_MS);
    const close = window.setTimeout(() => setLeaving(true), AUTO_CLOSE_MS);
    return () => { window.clearTimeout(launch); window.clearTimeout(close); };
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setOpen(false), 600);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  function enter() {
    if (!played.current) {
      played.current = true;
      playLaunch(); // allowed now: the person touched the page
      window.setTimeout(() => setLeaving(true), 1600);
      return;
    }
    setLeaving(true);
  }

  if (!open) return null;
  // Portalled to <body>: <main> animates its transform on load, which would otherwise trap this fixed overlay inside it.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مرحباً بك في Rocket"
      onPointerDown={enter}
      className={`intro fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-navy-950 text-white transition-all duration-500 ${leaving ? "scale-105 opacity-0" : "opacity-100"}`}
    >
      {/* sky: glow, stars, skyline and the road */}
      <div aria-hidden="true" className="rocket-hero absolute inset-0" />
      <div aria-hidden="true" className="intro-stars absolute inset-0" />
      <SkylineArt className="intro-skyline pointer-events-none absolute inset-x-0 bottom-16 h-44 w-full" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-16 bg-navy-900">
        <div className="intro-road absolute inset-x-0 top-6 h-1.5" />
      </div>

      {/* orange trail drawn along the flight path */}
      <svg aria-hidden="true" viewBox="0 0 1000 600" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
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
          <span className="absolute inset-0 animate-[ring-expand_2.4s_ease-out_2.4s_infinite] rounded-full border border-accent/40" />
          <span className="absolute inset-6 animate-[ring-expand_2.4s_ease-out_3.2s_infinite] rounded-full border border-accent/30" />
          <Logo size={128} priority className="relative shadow-gold" />
        </div>
        <p className="intro-text text-5xl sm:text-6xl" style={{ animationDelay: "2.7s" }}><Wordmark tagline /></p>
        <p className="intro-text text-lg font-bold" style={{ animationDelay: "3.05s" }}>كل اللي تحتاجه.. <span className="text-accent">نوصّلهولك!</span></p>
        <p className="intro-text text-sm text-silver-dim" style={{ animationDelay: "3.5s" }}>المس الشاشة للدخول</p>
      </div>

      <button
        type="button"
        onPointerDown={(e) => { e.stopPropagation(); setLeaving(true); }}
        className="absolute end-4 top-4 rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-silver backdrop-blur hover:bg-white/10"
      >
        تخطي
      </button>
    </div>,
    document.body,
  );
}
