"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { navigationTarget } from "./navigation-target";

const NAVIGATE = "rocket:navigate";

/** Signal a client-side navigation initiated by a search form or other control. */
export function signalNavigation(href: string) {
  window.dispatchEvent(new CustomEvent(NAVIGATE, { detail: href }));
}

/**
 * A non-blocking route handoff. It never cancels clicks, changes the URL,
 * remounts the page or delays content. Fast navigations skip the loading bar.
 * A persistent dashboard main gets a short fade; newly mounted mains have
 * their own CSS entrance. The previous page remains interactive while loading.
 */
export function NavigationMotion() {
  const pathname = usePathname();
  const query = useSearchParams()?.toString() ?? "";
  const key = pathname + (query ? "?" + query : "");
  const bar = useRef<HTMLDivElement>(null);
  const finish = useRef<(() => void) | null>(null);
  const previous = useRef<{ key: string; main: HTMLElement | null } | null>(null);

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let show = 0, timeout = 0, hide = 0;
    let pending = false;
    const clear = () => {
      window.clearTimeout(show);
      window.clearTimeout(timeout);
      window.clearTimeout(hide);
    };
    const reset = () => { clear(); pending = false; delete el.dataset.phase; };
    const complete = () => {
      const visible = el.dataset.phase === "loading";
      clear();
      pending = false;
      if (!visible) { delete el.dataset.phase; return; }
      el.dataset.phase = "done";
      hide = window.setTimeout(reset, 160);
    };
    finish.current = complete;
    const start = () => {
      if (pending) return;
      reset();
      pending = true;
      show = window.setTimeout(() => { el.dataset.phase = "loading"; }, 100);
      // A canceled/failed navigation must never leave a permanent progress bar.
      timeout = window.setTimeout(reset, 12_000);
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const a = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self") || a.relList.contains("external")) return;
      if (navigationTarget(window.location.href, a.href)) start();
    };
    const intent = (event: Event) => {
      const href = (event as CustomEvent<unknown>).detail;
      if (typeof href === "string" && navigationTarget(window.location.href, href)) start();
    };
    // popstate has already changed location; the committed pathname/query will finish it.
    const pop = () => { if (previous.current?.key !== window.location.pathname + window.location.search) start(); };
    document.addEventListener("click", click, true);
    window.addEventListener(NAVIGATE, intent);
    window.addEventListener("popstate", pop);
    window.addEventListener("pageshow", reset);
    return () => {
      reset();
      finish.current = null;
      document.removeEventListener("click", click, true);
      window.removeEventListener(NAVIGATE, intent);
      window.removeEventListener("popstate", pop);
      window.removeEventListener("pageshow", reset);
    };
  }, []);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main");
    const last = previous.current;
    previous.current = { key, main };
    if (!last || last.key === key) return;
    finish.current?.();
    // Don't transform a whole main (would break sticky and fixed descendants).
    if (main && main === last.main && typeof main.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const animation = main.animate([{ opacity: .92 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
      return () => animation.cancel();
    }
  }, [key]);

  return <div ref={bar} className="rk-route-progress" aria-hidden="true"><span /></div>;
}
