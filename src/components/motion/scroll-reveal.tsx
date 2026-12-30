"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Scope motion to list cards and explicit blocks, never every nested grid or form.
const ITEMS = "main ul.grid > li, main ul.rail > li, main .lc-grid > .lc-box, main .lc-grid > a, main [data-reveal]";
const MAX_OBSERVED = 240;

/**
 * Reveal only when a card actually enters the viewport. Nothing is hidden
 * before intersection, so quick scrolling, JS failures and keyboard focus
 * can never leave content invisible. Batch changes from streamed pages.
 */
export function ScrollReveal() {
  const pathname = usePathname();
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    const seen = new WeakSet<Element>();
    const waiting = new Set<Element>();
    const animated = new Set<Element>();
    let frame = 0;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!el.isConnected) { observer.unobserve(el); waiting.delete(el); continue; }
        if (!seen.has(el)) {
          seen.add(el);
          // First notification: already visible or above the fold means no reveal.
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            observer.unobserve(el); waiting.delete(el);
          }
          continue;
        }
        if (!entry.isIntersecting) continue;
        observer.unobserve(el);
        waiting.delete(el);
        if (!motion.matches) { el.classList.add("rk-scroll-enter"); animated.add(el); }
      }
    }, { threshold: 0.01 });
    const scan = () => {
      frame = 0;
      for (const el of waiting) if (!el.isConnected) { observer.unobserve(el); waiting.delete(el); }
      for (const el of document.querySelectorAll(ITEMS)) {
        if (waiting.size >= MAX_OBSERVED) break;
        if (seen.has(el) || waiting.has(el) || (el.closest("[data-reveal]") !== null && !el.hasAttribute("data-reveal"))) continue;
        waiting.add(el);
        observer.observe(el);
      }
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(scan); };
    const changes = new MutationObserver((records) => {
      if (records.some(r =>
        (r.target instanceof Element && r.target.closest("main") !== null) ||
        [...r.addedNodes].some(n => n instanceof Element && (n.matches("main") || n.querySelector("main") !== null))
      )) schedule();
    });
    changes.observe(document.body, { childList: true, subtree: true });
    schedule();
    const motionChange = () => {
      if (!motion.matches) return;
      for (const el of animated) el.classList.remove("rk-scroll-enter");
      observer.disconnect();
      changes.disconnect();
      window.cancelAnimationFrame(frame);
    };
    motion.addEventListener("change", motionChange);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      changes.disconnect();
      motion.removeEventListener("change", motionChange);
      for (const el of animated) el.classList.remove("rk-scroll-enter");
    };
  }, [pathname]);

  return null;
}
