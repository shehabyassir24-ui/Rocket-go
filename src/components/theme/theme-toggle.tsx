"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

export const THEME_COOKIE = "theme";
type Theme = "light" | "dark";

function currentTheme(): Theme {
  const root = document.documentElement;
  if (root.classList.contains("dark")) return "dark";
  if (root.classList.contains("light")) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Light/dark switch. The choice is saved in a cookie (one year) so the server renders the right class on <html> and
 * there is no flash on the next visit; before any choice the system setting decides (CSS media query).
 * While switching, `theme-switching` on <html> makes every colour cross-fade together.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => setTheme(currentTheme()), []);

  function toggle() {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) root.classList.add("theme-switching");
    root.classList.remove("light", "dark");
    root.classList.add(next);
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0B0B0C");
    setTheme(next);
    window.setTimeout(() => root.classList.remove("theme-switching"), 175);
  }

  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "التحويل للوضع الفاتح" : "التحويل للوضع الداكن"}
      title={dark ? "الوضع الفاتح" : "الوضع الداكن"}
      className={cn("relative flex size-10 items-center justify-center overflow-hidden rounded-full", className)}
    >
      <Icon name="sun" className={cn("absolute size-5 transition-[transform,opacity] duration-150", dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0")} />
      <Icon name="moon" className={cn("absolute size-5 transition-[transform,opacity] duration-150", dark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100")} />
    </button>
  );
}
