import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

// The Content-Security-Policy forbids inline style="" attributes in production, so values computed at render time
// (bar lengths, stagger delays) use these fixed utility classes instead. See src/lib/style-classes.ts.
const PERCENTS = Array.from({ length: 101 }, (_, n) => n);
const STAGGER_STEPS = Array.from({ length: 16 }, (_, n) => n * 40); // 0..600ms in 40ms steps
const cspSafeUtilities = plugin(({ addUtilities }) => {
  addUtilities(Object.fromEntries(PERCENTS.map((n) => [`.w-pct-${n}`, { width: `${n}%` }])));
  addUtilities(Object.fromEntries(PERCENTS.map((n) => [`.h-pct-${n}`, { height: `${n}%` }])));
  addUtilities(Object.fromEntries(STAGGER_STEPS.map((ms) => [`.anim-delay-${ms}`, { "animation-delay": `${ms}ms` }])));
});

// Single source of truth for design tokens (colors, type, radii, shadows, motion).
// Brand = the speed-R mark: black + delivery orange (+ white). The black scale (still named `navy`) is the structural colour (text, dark surfaces);
// orange (accent) is the single action/highlight colour, always with black text on it for contrast. Green/red/amber are for status only.
// Pages and components use these names only; never hard-code hex values in components.
const config: Config = {
  // Theme: the `dark` class on <html> (set from the `theme` cookie); with no choice saved, the system setting decides.
  darkMode: ["variant", ["@media (prefers-color-scheme: dark) { &:not(.light *) }", "&:is(.dark *)"]],
  content: ["./src/**/*.{ts,tsx}"],
  // built from runtime numbers, so the class scanner cannot see them
  safelist: [{ pattern: /^(w|h)-pct-\d+$/ }, { pattern: /^anim-delay-\d+$/ }],
  theme: {
    extend: {
      colors: {
        // Black scale: dark surfaces (hero, sidebar, footer) and text on orange. In dark mode 600-900 lift to charcoal so
        // these panels still stand out from the page; 950 stays near-black (text on orange).
        navy: { 950: "#050505", 900: "rgb(var(--navy-900) / <alpha-value>)", 800: "rgb(var(--navy-800) / <alpha-value>)", 700: "rgb(var(--navy-700) / <alpha-value>)", 600: "rgb(var(--navy-600) / <alpha-value>)" },
        // Theme-aware tokens: values live in globals.css (:root = light, .dark = dark).
        brand: { DEFAULT: "rgb(var(--brand) / <alpha-value>)", hover: "rgb(var(--brand-hover) / <alpha-value>)", soft: "rgb(var(--brand-soft) / <alpha-value>)" },
        accent: { DEFAULT: "#FF7A1A", hover: "#FF9443", deep: "rgb(var(--accent-deep) / <alpha-value>)" }, // delivery orange: buttons and highlights
        silver: { DEFAULT: "#D4D4D8", dim: "#A1A1AA" },
        background: "rgb(var(--background) / <alpha-value>)",
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        surface: { DEFAULT: "rgb(var(--surface) / <alpha-value>)", muted: "rgb(var(--surface-muted) / <alpha-value>)" },
        ink: { DEFAULT: "rgb(var(--ink) / <alpha-value>)", muted: "rgb(var(--ink-muted) / <alpha-value>)", faint: "rgb(var(--ink-faint) / <alpha-value>)" },
        line: { DEFAULT: "rgb(var(--line) / <alpha-value>)", strong: "rgb(var(--line-strong) / <alpha-value>)" },
        success: { DEFAULT: "#0E9F6E", soft: "rgb(var(--success-soft) / <alpha-value>)", ink: "rgb(var(--success-ink) / <alpha-value>)" },
        warning: { DEFAULT: "#F59E0B", soft: "rgb(var(--warning-soft) / <alpha-value>)", ink: "rgb(var(--warning-ink) / <alpha-value>)" },
        danger: { DEFAULT: "#DC2626", soft: "rgb(var(--danger-soft) / <alpha-value>)", ink: "rgb(var(--danger-ink) / <alpha-value>)" },
      },
      fontFamily: {
        sans: ["var(--font-arabic)", "var(--font-inter)", "system-ui", "sans-serif"],
        latin: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      borderRadius: { control: "0.875rem", card: "1.25rem", sheet: "2rem" },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / 0.05), 0 4px 16px rgb(var(--shadow) / 0.06)",
        pop: "0 18px 50px -12px rgb(var(--shadow) / 0.35)",
        gold: "0 10px 24px -8px rgba(255,122,26,0.55)",
      },
      maxWidth: { page: "76rem" },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "rise-in": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "speed-in": { "0%": { opacity: "0", transform: "translateX(-140px) skewX(-12deg)" }, "60%": { opacity: "1", transform: "translateX(8px) skewX(4deg)" }, "100%": { opacity: "1", transform: "translateX(0) skewX(0)" } },
        "ring-expand": { "0%": { opacity: "0.7", transform: "scale(0.7)" }, "100%": { opacity: "0", transform: "scale(1.35)" } },
        "text-in": { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(50%)" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        "count-pop": { "0%": { transform: "scale(1)" }, "40%": { transform: "scale(1.06)" }, "100%": { transform: "scale(1)" } },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "rise-in": "rise-in 200ms ease-out",
        "count-pop": "count-pop 160ms ease-out",
        marquee: "marquee 40s linear infinite",
        float: "float 4s ease-in-out infinite",
      },
    },
  },
  plugins: [cspSafeUtilities],
};

export default config;
