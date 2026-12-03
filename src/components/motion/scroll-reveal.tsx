"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Grids and horizontal rails: their items come in one after another. */
const ITEM_SELECTOR = "main .grid > *, main .rail > *, main [data-reveal-group] > *";
/** Other blocks that come in as a whole: sections without a grid inside, and anything marked data-reveal. */
const BLOCK_SELECTOR = "main section, main [data-reveal]";
const MAX_STAGGER = 8;

/**
 * Scroll reveal for the whole site, mounted once in the root layout. On each page it finds cards, grid items and
 * sections that are still below the fold, hides them (class `reveal`) and lets them rise in as they scroll into view,
 * siblings a little after each other. Elements already on screen are never touched, so nothing blinks on load.
 * Does nothing for reduced motion or without IntersectionObserver; without JavaScript the page is simply static.
 */
export function ScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("reveal-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    const fold = window.innerHeight * 0.95;
    const prepare = (el: Element, delay: number) => {
      if (!(el instanceof HTMLElement) || el.classList.contains("reveal") || el.closest(".reveal")) return;
      if (el.getBoundingClientRect().top < fold) return;
      el.style.setProperty("--reveal-delay", `${delay}ms`);
      el.classList.add("reveal");
      observer.observe(el);
    };

    const scan = () => {
      document.querySelectorAll(ITEM_SELECTOR).forEach((el) => {
        const index = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
        prepare(el, Math.min(index, MAX_STAGGER) * 70);
      });
      document.querySelectorAll(BLOCK_SELECTOR).forEach((el) => {
        if (!el.querySelector(".grid, .rail, [data-reveal-group]")) prepare(el, 0);
      });
    };

    // Let the new page paint first, then scan; scan again shortly after for content that streams in.
    const first = window.requestAnimationFrame(scan);
    const again = window.setTimeout(scan, 600);
    return () => {
      window.cancelAnimationFrame(first);
      window.clearTimeout(again);
      observer.disconnect();
      // Anything still hidden when leaving the page is shown, so a cached page never comes back half invisible.
      document.querySelectorAll(".reveal:not(.reveal-in)").forEach((el) => el.classList.add("reveal-in"));
    };
  }, [pathname]);

  return null;
}
