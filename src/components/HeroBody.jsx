import { REGIONS } from "./BodyMap.jsx";

// Decorative, glowing figure for the home page: the same shapes as the body map,
// lit from within, with a few pulsing scan points. Purely illustrative.
const FRONT = Object.values(REGIONS).filter((r) => !r.id.startsWith("back_"));
const POINTS = [
  { x: 100, y: 46, delay: "0s" },     // face
  { x: 112, y: 120, delay: "0.8s" },  // chest
  { x: 160, y: 200, delay: "1.6s" },  // left forearm
  { x: 84, y: 340, delay: "2.4s" },   // right lower leg
];

export default function HeroBody({ className = "" }) {
  return (
    <svg viewBox="-40 -20 280 460" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="hb-aura" cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#05070a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hb-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#0ea5e9" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.05" />
        </linearGradient>
        <filter id="hb-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <rect x="-40" y="-20" width="280" height="460" fill="url(#hb-aura)" />

      {/* soft glow layer */}
      <g filter="url(#hb-glow)" opacity="0.9">
        {FRONT.map((r) => <path key={r.id} d={r.d} fill="#2dd4bf" opacity="0.35" />)}
      </g>
      {/* body */}
      <g>
        {FRONT.map((r) => (
          <path key={r.id} d={r.d} fill="url(#hb-fill)" stroke="#5eead4" strokeOpacity="0.35"
                strokeWidth="0.8" strokeLinejoin="round" />
        ))}
      </g>

      {/* scan points */}
      {POINTS.map((p) => (
        <g key={`${p.x}-${p.y}`}>
          <circle cx={p.x} cy={p.y} r="4" fill="#eef2f6" />
          <circle cx={p.x} cy={p.y} r="4" fill="none" stroke="#5eead4" strokeWidth="1.5">
            <animate attributeName="r" values="4;16" dur="3.2s" begin={p.delay} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0" dur="3.2s" begin={p.delay} repeatCount="indefinite" />
          </circle>
        </g>
      ))}
    </svg>
  );
}
