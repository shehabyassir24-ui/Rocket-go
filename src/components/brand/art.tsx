import { useId } from "react";
import { cn } from "@/lib/cn";

/*
 * Brand illustrations (vector, decorative). Drawn for Rocket in the brand board's style: deep navy, delivery orange,
 * kraft boxes and speed streaks. Every piece is aria-hidden; the text next to it carries the meaning.
 * Colours are the brand palette (tailwind.config.ts) written out, because SVG gradients need literal values.
 */

const NAVY = "#0B0B0C";
const NAVY_2 = "#18181B";
const NAVY_3 = "#27272A";
const ORANGE = "#FF7A1A";
const ORANGE_DEEP = "#D9600A";

type ArtProps = { className?: string };

/** The R mark alone (no tile), for stamping on boxes, phones and the delivery case. */
function RMark({ x, y, s, color = ORANGE }: { x: number; y: number; s: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) translate(0 -18)`} fill={color}>
      <path fillRule="evenodd" d="M44 18H78C93 18 101 27 99 39C97 49 90 55 82 57L94 82H74L64 59H57L52 82H32ZM59 31H75C80 31 83 34 82 38C81 42 77 45 72 45H56Z" />
      <path opacity="0.75" d="M16 26L43 22L40.5 33L14 30Z M2 45L39 41L36.5 52L0 49Z M12 64L35 60L32.5 71L10 68Z" />
    </g>
  );
}

/** Speed streaks trailing behind a moving object (to the right of it: the rider and boxes travel left, the RTL "forward"). */
function Streaks({ x, y, scale = 1, opacity = 1 }: { x: number; y: number; scale?: number; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={ORANGE} opacity={opacity}>
      <rect x="0" y="0" width="70" height="7" rx="3.5" />
      <rect x="18" y="18" width="90" height="7" rx="3.5" opacity="0.7" />
      <rect x="6" y="36" width="56" height="7" rx="3.5" opacity="0.45" />
    </g>
  );
}

/** City skyline with a minaret, as a flat silhouette. */
export function SkylineArt({ className, tone = "light" }: ArtProps & { tone?: "light" | "dark" }) {
  const fill = tone === "light" ? "rgba(255,255,255,0.07)" : "rgba(11,11,12,0.08)";
  return (
    <svg viewBox="0 0 800 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className} fill={fill}>
      <path d="M0 160V110h40V80h30v30h20V60h36v50h24V95h30v65zM190 160V70h18V40h8v30h18v90zM252 160V88h44v-20h28v92zM330 160V100h36V58h40v102zM420 160V84h22V30l10-22 10 22v54h22v76zM500 160V96h30V66h44v94zM584 160V76h50v84zM644 160v-56h40V82h34v78zM728 160V92h30V70h42v90z" />
      <circle cx="452" cy="6" r="3" />
    </svg>
  );
}

/** Courier on a scooter with the Rocket delivery case: the hero picture. */
/** `moving`: wheels spin and the streaks flicker (opening screen and hero). */
export function ScooterArt({ className, moving = false }: ArtProps & { moving?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 420 300" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}case`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={NAVY_3} />
          <stop offset="1" stopColor={NAVY} />
        </linearGradient>
        <linearGradient id={`${id}body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34343A" />
          <stop offset="1" stopColor={NAVY_2} />
        </linearGradient>
        <radialGradient id={`${id}shadow`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="210" cy="276" rx="170" ry="14" fill={`url(#${id}shadow)`} />
      <g className={moving ? "art-streaks" : undefined}>
        <Streaks x={340} y={150} scale={0.9} opacity={0.9} />
      </g>

      {/* wheels (spokes turn when moving: the scooter travels left, so they spin anticlockwise) */}
      {[100, 300].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="244" r="32" fill="#09090B" />
          <circle cx={cx} cy="244" r="20" fill="#2A2A2E" />
          <g className={moving ? "art-wheel" : undefined} stroke="#52525B" strokeWidth="3" strokeLinecap="round">
            <path d={`M${cx} ${244 - 18}V${244 + 18}M${cx - 18} 244H${cx + 18}M${cx - 12.7} ${244 - 12.7}L${cx + 12.7} ${244 + 12.7}M${cx - 12.7} ${244 + 12.7}L${cx + 12.7} ${244 - 12.7}`} />
          </g>
          <circle cx={cx} cy="244" r="7" fill="#A1A1AA" />
        </g>
      ))}

      {/* scooter body, seat, front stem and handlebar */}
      <path d="M86 236c2-30 30-46 64-42l96 6c22-30 74-36 102-12l6 40c-22-4-40 6-48 22H162c-8-22-44-30-76-14z" fill={`url(#${id}body)`} />
      <path d="M164 232h132" stroke={ORANGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M236 178h96c8 0 10 12 2 14h-96z" fill="#09090B" />
      <path d="M134 206l-22-86 14-4 26 88z" fill="#2A2A2E" />
      <rect x="98" y="108" width="50" height="10" rx="5" fill="#09090B" />
      <circle cx="116" cy="134" r="8" fill={ORANGE} />
      <circle cx="116" cy="134" r="4" fill="#FFE2C8" />

      {/* delivery case with the mark */}
      <rect x="268" y="88" width="112" height="86" rx="10" fill={`url(#${id}case)`} />
      <rect x="268" y="88" width="112" height="14" rx="7" fill={ORANGE} />
      <RMark x={290} y={118} s={0.68} />

      {/* rider */}
      <path d="M262 184c-6-30-26-58-52-66l-20 6c8 30 26 54 48 66z" fill={NAVY_3} />
      <path d="M210 118c-14 8-42 4-66-2l-4 12c26 10 56 14 74 6z" fill={NAVY_2} />
      <path d="M240 186l-34 6-6 44h16l8-32 30-6z" fill={NAVY_2} />
      <rect x="196" y="232" width="30" height="10" rx="5" fill="#09090B" />
      <circle cx="136" cy="118" r="7" fill="#E8B48C" />
      <circle cx="196" cy="92" r="26" fill="#09090B" />
      <path d="M172 88c2-14 14-22 26-22 6 0 10 2 14 4-12 2-22 10-26 22z" fill="#34343A" />
      <path d="M170 92c4 10 14 14 24 12l-2-14c-8 0-16-2-22 2z" fill="#52525B" opacity="0.8" />
      <path d="M208 84c4 2 6 8 4 14" stroke={ORANGE} strokeWidth="4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Kraft delivery box with the mark, flying left, trailing streaks. */
export function BoxArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 260 200" aria-hidden="true" className={className}>
      <Streaks x={176} y={78} scale={0.85} />
      <ellipse cx="118" cy="186" rx="80" ry="8" fill="#000" opacity="0.18" />
      <path d="M40 70l84-30 84 30-84 30z" fill="#E2B98A" />
      <path d="M40 70v86l84 30v-86z" fill="#C8955E" />
      <path d="M208 70v86l-84 30v-86z" fill="#B07D48" />
      <path d="M82 55l84 30v22l-14-5V90L68 60z" fill="#F0D2AA" opacity="0.8" />
      <g transform="matrix(0.94 0.34 0 1 52 112)">
        <RMark x={0} y={0} s={0.5} color={NAVY} />
      </g>
    </svg>
  );
}

/** Orange map pin standing on a folded map. */
export function PinArt({ className }: ArtProps) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 220 200" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}pin`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFA05A" />
          <stop offset="1" stopColor={ORANGE_DEEP} />
        </linearGradient>
      </defs>
      <path d="M20 150l60-22 60 18 60-22v40l-60 22-60-18-60 22z" fill="#EEEEF0" />
      <path d="M80 128v40l60 18v-40z" fill="#D4D4D8" />
      <path d="M44 156c30-6 50 6 76 0s44-14 66-10" stroke={ORANGE} strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" fill="none" />
      <ellipse cx="110" cy="150" rx="22" ry="6" fill="#000" opacity="0.2" />
      <path d="M110 148c-26-34-44-56-44-80a44 44 0 0 1 88 0c0 24-18 46-44 80z" fill={`url(#${id}pin)`} />
      <circle cx="110" cy="68" r="17" fill="#fff" />
      <path d="M86 44c8-10 20-14 32-12" stroke="#fff" strokeOpacity="0.5" strokeWidth="5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Stopwatch with an orange ring and speed streaks: "in the fastest time". */
export function StopwatchArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 240 200" aria-hidden="true" className={className}>
      <g transform="translate(-40 70) scale(0.85)"><Streaks x={0} y={0} /></g>
      <rect x="128" y="14" width="28" height="16" rx="4" fill={NAVY_3} />
      <rect x="185" y="38" width="18" height="12" rx="3" transform="rotate(40 194 44)" fill={NAVY_3} />
      <circle cx="142" cy="110" r="74" fill={ORANGE} />
      <circle cx="142" cy="110" r="62" fill={NAVY} />
      <circle cx="142" cy="110" r="54" fill="#18181B" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x="140" y="60" width="4" height={i % 3 === 0 ? 12 : 7} rx="2" fill="#fff" opacity={i % 3 === 0 ? 1 : 0.5} transform={`rotate(${i * 30} 142 110)`} />
      ))}
      <path d="M142 110V74" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M142 110l26 14" stroke={ORANGE} strokeWidth="6" strokeLinecap="round" />
      <circle cx="142" cy="110" r="7" fill="#fff" />
    </svg>
  );
}

/** Orange shield with a check: "safety in every order". */
export function ShieldArt({ className }: ArtProps) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}sh`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFA05A" />
          <stop offset="1" stopColor={ORANGE_DEEP} />
        </linearGradient>
      </defs>
      <path d="M100 14l70 26v52c0 46-30 80-70 96-40-16-70-50-70-96V40z" fill={`url(#${id}sh)`} />
      <path d="M100 34l52 19v40c0 34-22 60-52 73-30-13-52-39-52-73V53z" fill={NAVY} />
      <path d="M72 100l20 20 38-42" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

/** Phone showing the Rocket splash, tilted: "order now". */
export function PhoneArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 200 240" aria-hidden="true" className={className}>
      <g transform="rotate(-12 100 120)">
        <rect x="46" y="14" width="112" height="216" rx="20" fill="#09090B" />
        <rect x="53" y="22" width="98" height="200" rx="14" fill={NAVY_2} />
        <rect x="84" y="28" width="36" height="7" rx="3.5" fill="#09090B" />
        <RMark x={70} y={90} s={0.62} />
        <text x="102" y="150" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontStyle="italic" fontSize="22" fill="#fff">Rocket</text>
        <text x="102" y="164" textAnchor="middle" fontFamily="Inter, sans-serif" fontStyle="italic" fontSize="7.5" fill="#D4D4D8">Deliver Everything</text>
      </g>
      <path d="M168 34l10-14M176 52l16-6M156 22l2-16" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** Orange swoosh used under accented headline words. */
export function Swoosh({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true" className={cn("h-3 w-full", className)}>
      <path d="M4 15C60 5 130 3 196 8" stroke={ORANGE} strokeWidth="6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
