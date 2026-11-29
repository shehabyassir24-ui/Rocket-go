import type { Config } from "tailwindcss";

// Single source of truth for design tokens (colors, type, radii, shadows, motion).
// Brand = the Rocket logo: deep navy + gold (+ white). Navy is the structural colour (text, links, dark surfaces); gold (accent) is the single action/highlight colour. Green/red/amber are for status only.
// Pages and components use these names only; never hard-code hex values in components.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#050B1F", 900: "#0A1530", 800: "#12224D", 700: "#1C3470", 600: "#27438C" },
        brand: { DEFAULT: "#12224D", hover: "#0A1530", soft: "#FCF1D8" },
        accent: { DEFAULT: "#EBA43A", hover: "#FFC25E", deep: "#C77F1D" }, // logo gold: buttons and highlights
        silver: { DEFAULT: "#C7D2E6", dim: "#8EA0C0" },
        background: "#F7F8FC",
        canvas: "#EEF1F8",
        surface: { DEFAULT: "#FFFFFF", muted: "#F8FAFC" },
        ink: { DEFAULT: "#0F172A", muted: "#475569", faint: "#64748B" },
        line: { DEFAULT: "#E2E8F0", strong: "#CBD5E1" },
        success: { DEFAULT: "#059669", soft: "#D1FAE5", ink: "#065F46" },
        warning: { DEFAULT: "#F59E0B", soft: "#FEF3C7", ink: "#92400E" },
        danger: { DEFAULT: "#DC2626", soft: "#FEE2E2", ink: "#991B1B" },
      },
      fontFamily: {
        sans: ["var(--font-cairo)", "var(--font-inter)", "system-ui", "sans-serif"],
        latin: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      borderRadius: { control: "0.75rem", card: "1rem", sheet: "1.5rem" },
      boxShadow: {
        card: "0 1px 2px rgba(10,21,48,0.06), 0 6px 20px rgba(10,21,48,0.06)",
        pop: "0 12px 40px rgba(5,11,31,0.28)",
        gold: "0 6px 18px rgba(235,164,58,0.35)",
      },
      maxWidth: { page: "72rem" },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "rise-in": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "rocket-in": { "0%": { opacity: "0", transform: "translate(-40px,120px) scale(0.5) rotate(-6deg)" }, "60%": { opacity: "1", transform: "translate(4px,-10px) scale(1.06) rotate(2deg)" }, "100%": { opacity: "1", transform: "translate(0,0) scale(1) rotate(0)" } },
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
