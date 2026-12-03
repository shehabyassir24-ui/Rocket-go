import type { Config } from "tailwindcss";

// Single source of truth for design tokens (colors, type, radii, shadows, motion).
// Brand = the speed-R mark: deep navy + delivery orange (+ white). Navy is the structural colour (text, dark surfaces);
// orange (accent) is the single action/highlight colour, always with dark navy text on it for contrast. Green/red/amber are for status only.
// Pages and components use these names only; never hard-code hex values in components.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#070D22", 900: "#0E1A3A", 800: "#16264F", 700: "#213668", 600: "#2E4787" },
        brand: { DEFAULT: "#0E1A3A", hover: "#070D22", soft: "#FFF0E3" },
        accent: { DEFAULT: "#FF7A1A", hover: "#FF9443", deep: "#D9600A" }, // delivery orange: buttons and highlights
        silver: { DEFAULT: "#C5CEE3", dim: "#8A97B8" },
        background: "#F6F7FB",
        canvas: "#EDF0F7",
        surface: { DEFAULT: "#FFFFFF", muted: "#F8F9FC" },
        ink: { DEFAULT: "#0E1A3A", muted: "#4A5573", faint: "#69738F" },
        line: { DEFAULT: "#E3E7F0", strong: "#CDD4E3" },
        success: { DEFAULT: "#0E9F6E", soft: "#DCF5EA", ink: "#05603F" },
        warning: { DEFAULT: "#F59E0B", soft: "#FEF3C7", ink: "#92400E" },
        danger: { DEFAULT: "#DC2626", soft: "#FEE2E2", ink: "#991B1B" },
      },
      fontFamily: {
        sans: ["var(--font-arabic)", "var(--font-inter)", "system-ui", "sans-serif"],
        latin: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      borderRadius: { control: "0.875rem", card: "1.25rem", sheet: "2rem" },
      boxShadow: {
        card: "0 1px 2px rgba(14,26,58,0.05), 0 4px 16px rgba(14,26,58,0.06)",
        pop: "0 18px 50px -12px rgba(7,13,34,0.35)",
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
  plugins: [],
};

export default config;
