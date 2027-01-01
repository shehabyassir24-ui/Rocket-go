"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Only relevant visible list cards. Observe the main, not every mutation throughout the document.
const ITEMS = "ul.grid > li, ul.rail > li, .lc-grid > .lc-box, .lc-grid > a, [data-reveal]";
const MAX_OBSERVED = 80;

/** Reveal below the fold without hiding content or polling layout; streamed additions are handled incrementally. */
export function ScrollReveal() {
  const pathname = usePathname();
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const main = document.querySelector("main");
    if (motion.matches || !main) return;
    const seen = new WeakSet<Element>();
    const waiting = new Set<Element>();
    const animated = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const el = entry.target;
        if (!el.isConnected) { observer.unobserve(el); waiting.delete(el); continue; }
        if (!seen.has(el)) {
          seen.add(el);
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            observer.unobserve(el); waiting.delete(el);
          }
          continue;
        }
        if (!entry.isIntersecting) continue;
        observer.unobserve(el); waiting.delete(el);
        if (!motion.matches) { el.classList.add("rk-scroll-enter"); animated.add(el); }
      }
    }, { threshold: 0.01 });
    let remaining = MAX_OBSERVED;
    const watch = (el: Element) => {
      if (remaining <= 0 || seen.has(el) || waiting.has(el) || (el.closest("[data-reveal]") !== null && !el.hasAttribute("data-reveal"))) return;
      waiting.add(el);
      remaining--;
      observer.observe(el);
    };
    const scan = (root: Element) => {
      if (root.matches(ITEMS)) watch(root);
      for (const el of root.querySelectorAll(ITEMS)) { if (remaining <= 0) break; watch(el); }
    };
    scan(main);
    const changes = new MutationObserver(records => {
      for (const el of waiting) if (!el.isConnected) { observer.unobserve(el); waiting.delete(el); }
      for (const record of records) for (const node of record.addedNodes) {
        if (remaining <= 0) { changes.disconnect(); return; }
        if (node instanceof Element) scan(node);
      }
    });
    if (remaining > 0) changes.observe(main, { childList: true, subtree: true });
    const stop = () => {
      observer.disconnect(); changes.disconnect();
      for (const el of animated) el.classList.remove("rk-scroll-enter");
    };
    const motionChange = () => { if (motion.matches) stop(); };
    motion.addEventListener("change", motionChange);
    return () => { stop(); motion.removeEventListener("change", motionChange); };
  }, [pathname]);
  return null;
}
