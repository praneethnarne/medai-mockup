import { useState } from "react";

// A simple front/back body map. Each tappable area belongs to one of the four body-site
// groups the phone-photo dataset (PAD-UFES-20) records, so a scan's location can be
// matched to how the model performed on test photos from the same part of the body.
//
// Shapes are drawn on a 200 x 420 canvas; "left"/"right" are the person's own sides
// (on the front view their left is on the viewer's right).

const SKIN = "var(--color-routine-wash)";

const FRONT = [
  { id: "scalp", label: "Scalp", site: "Head and neck", d: "M76 30 Q76 6 100 6 Q124 6 124 30 Q112 22 100 22 Q88 22 76 30 Z" },
  { id: "face", label: "Face", site: "Head and neck", d: "M76 30 Q88 22 100 22 Q112 22 124 30 Q126 48 118 60 Q110 72 100 72 Q90 72 82 60 Q74 48 76 30 Z" },
  { id: "neck", label: "Neck", site: "Head and neck", d: "M89 70 Q100 76 111 70 L113 86 Q100 90 87 86 Z" },
  { id: "chest", label: "Chest", site: "Trunk", d: "M87 86 Q100 90 113 86 Q132 88 142 98 Q140 126 136 150 L64 150 Q60 126 58 98 Q68 88 87 86 Z" },
  { id: "abdomen", label: "Abdomen", site: "Trunk", d: "M64 150 L136 150 Q134 182 138 212 Q100 220 62 212 Q66 182 64 150 Z" },
  { id: "r_upper_arm", label: "Right upper arm", site: "Upper extremity", d: "M58 98 Q46 100 42 112 L34 166 Q42 172 50 168 L58 124 Z" },
  { id: "l_upper_arm", label: "Left upper arm", site: "Upper extremity", d: "M142 98 Q154 100 158 112 L166 166 Q158 172 150 168 L142 124 Z" },
  { id: "r_forearm", label: "Right forearm", site: "Upper extremity", d: "M34 168 Q42 174 50 170 L42 232 Q34 236 26 230 Z" },
  { id: "l_forearm", label: "Left forearm", site: "Upper extremity", d: "M166 168 Q158 174 150 170 L158 232 Q166 236 174 230 Z" },
  { id: "r_hand", label: "Right hand", site: "Upper extremity", d: "M26 232 Q34 238 42 234 Q44 252 38 266 Q28 270 20 262 Q18 248 26 232 Z" },
  { id: "l_hand", label: "Left hand", site: "Upper extremity", d: "M174 232 Q166 238 158 234 Q156 252 162 266 Q172 270 180 262 Q182 248 174 232 Z" },
  { id: "r_thigh", label: "Right thigh", site: "Lower extremity", d: "M62 214 Q80 220 98 218 L96 300 Q84 304 72 300 Q64 256 62 214 Z" },
  { id: "l_thigh", label: "Left thigh", site: "Lower extremity", d: "M138 214 Q120 220 102 218 L104 300 Q116 304 128 300 Q136 256 138 214 Z" },
  { id: "r_lower_leg", label: "Right lower leg", site: "Lower extremity", d: "M72 302 Q84 306 96 302 Q98 330 92 386 Q84 390 76 386 Q68 340 72 302 Z" },
  { id: "l_lower_leg", label: "Left lower leg", site: "Lower extremity", d: "M128 302 Q116 306 104 302 Q102 330 108 386 Q116 390 124 386 Q132 340 128 302 Z" },
  { id: "r_foot", label: "Right foot", site: "Lower extremity", d: "M76 388 Q84 392 92 388 Q96 402 94 410 Q78 414 64 410 Q66 398 76 388 Z" },
  { id: "l_foot", label: "Left foot", site: "Lower extremity", d: "M124 388 Q116 392 108 388 Q104 402 106 410 Q122 414 136 410 Q134 398 124 388 Z" },
];

// Back view: mirror the limbs (the person's right is now on the viewer's right).
const mirror = (d) => d.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_, x, y) => `${200 - Number(x)} ${y}`);
const BACK = [
  { id: "back_scalp", label: "Back of head", site: "Head and neck", d: "M76 30 Q76 6 100 6 Q124 6 124 30 Q126 48 118 60 Q110 72 100 72 Q90 72 82 60 Q74 48 76 30 Z" },
  { id: "back_neck", label: "Back of neck", site: "Head and neck", d: "M89 70 Q100 76 111 70 L113 86 Q100 90 87 86 Z" },
  { id: "upper_back", label: "Upper back", site: "Trunk", d: "M87 86 Q100 90 113 86 Q132 88 142 98 Q140 126 136 150 L64 150 Q60 126 58 98 Q68 88 87 86 Z" },
  { id: "lower_back", label: "Lower back", site: "Trunk", d: "M64 150 L136 150 Q134 182 138 212 Q100 220 62 212 Q66 182 64 150 Z" },
  ...FRONT.filter((r) => !["scalp", "face", "neck", "chest", "abdomen"].includes(r.id)).map((r) => ({
    ...r,
    id: `back_${r.id}`,
    label: `${r.label} (back)`.replace("Right lower leg (back)", "Right calf").replace("Left lower leg (back)", "Left calf"),
    d: mirror(r.d),
  })),
];

export const REGIONS = Object.fromEntries([...FRONT, ...BACK].map((r) => [r.id, r]));

function centroid(d) {
  const pts = [...d.matchAll(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const n = pts.length || 1;
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
}

export default function BodyMap({ value, onChange, readOnly = false, size = "md" }) {
  const startBack = value ? value.startsWith("back_") : false;
  const [back, setBack] = useState(startBack);
  const regions = back ? BACK : FRONT;
  const selected = value ? REGIONS[value] : null;
  const [cx, cy] = selected ? centroid(selected.d) : [0, 0];
  const height = size === "sm" ? "h-56" : "h-80 sm:h-96";

  return (
    <div className="flex flex-col items-center">
      <div className="mb-3 inline-flex rounded-full bg-ground p-1 text-xs font-medium ring-1 ring-line">
        {[["Front", false], ["Back", true]].map(([label, isBack]) => (
          <button
            key={label}
            type="button"
            onClick={() => setBack(isBack)}
            className={`min-h-8 rounded-full px-4 ${back === isBack ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 200 420" className={`${height} w-auto`} role="group" aria-label={`Body map, ${back ? "back" : "front"} view`}>
        {regions.map((r) => {
          const isSel = value === r.id;
          return (
            <path
              key={r.id}
              d={r.d}
              role={readOnly ? undefined : "button"}
              tabIndex={readOnly ? -1 : 0}
              aria-label={r.label}
              aria-pressed={readOnly ? undefined : isSel}
              onClick={readOnly ? undefined : () => onChange?.(isSel ? null : r.id)}
              onKeyDown={readOnly ? undefined : (e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange?.(isSel ? null : r.id); }
              }}
              fill={isSel ? "var(--color-accent)" : SKIN}
              fillOpacity={isSel ? 0.85 : 1}
              stroke="var(--color-surface)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              className={readOnly ? "" : "cursor-pointer outline-none transition-colors hover:fill-[var(--color-accent-wash)] focus-visible:stroke-[var(--color-accent)]"}
            >
              <title>{r.label}</title>
            </path>
          );
        })}
        {selected && REGIONS[value] && (back === value.startsWith("back_")) && (
          <g pointerEvents="none">
            <circle cx={cx} cy={cy} r="9" fill="none" stroke="var(--color-urgent)" strokeWidth="2.5" />
            <circle cx={cx} cy={cy} r="3" fill="var(--color-urgent)" />
          </g>
        )}
      </svg>
      <p className="mt-2 min-h-5 text-sm font-medium">{selected ? selected.label : readOnly ? "" : "Tap where the spot is"}</p>
    </div>
  );
}
