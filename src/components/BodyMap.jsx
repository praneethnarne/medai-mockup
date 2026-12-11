import { useState } from "react";

// A simple front/back body map. Each tappable area belongs to one of the four body-site
// groups the phone-photo dataset (PAD-UFES-20) records, so a scan's location can be
// matched to how the model performed on test photos from the same part of the body.
//
// Shapes are drawn on a 200 x 420 canvas; "left"/"right" are the person's own sides
// (on the front view their left is on the viewer's right).

const SKIN = "var(--color-routine-wash)";

const FRONT = [
  { id: "scalp", label: "Scalp", site: "Head and neck", d: "M78 22 Q100 2 122 22 L120 34 Q100 26 80 34 Z" },
  { id: "face", label: "Face", site: "Head and neck", d: "M80 34 Q100 26 120 34 L119 58 Q100 78 81 58 Z" },
  { id: "neck", label: "Neck", site: "Head and neck", d: "M88 66 L112 66 L114 84 L86 84 Z" },
  { id: "chest", label: "Chest", site: "Trunk", d: "M60 88 L140 88 L136 150 L64 150 Z" },
  { id: "abdomen", label: "Abdomen", site: "Trunk", d: "M64 150 L136 150 L132 212 L68 212 Z" },
  { id: "r_upper_arm", label: "Right upper arm", site: "Upper extremity", d: "M58 90 L40 96 L30 168 L48 170 Z" },
  { id: "l_upper_arm", label: "Left upper arm", site: "Upper extremity", d: "M142 90 L160 96 L170 168 L152 170 Z" },
  { id: "r_forearm", label: "Right forearm", site: "Upper extremity", d: "M30 170 L48 172 L40 236 L22 232 Z" },
  { id: "l_forearm", label: "Left forearm", site: "Upper extremity", d: "M170 170 L152 172 L160 236 L178 232 Z" },
  { id: "r_hand", label: "Right hand", site: "Upper extremity", d: "M22 234 L40 238 L38 266 L16 262 Z" },
  { id: "l_hand", label: "Left hand", site: "Upper extremity", d: "M178 234 L160 238 L162 266 L184 262 Z" },
  { id: "r_thigh", label: "Right thigh", site: "Lower extremity", d: "M68 214 L99 214 L96 300 L70 300 Z" },
  { id: "l_thigh", label: "Left thigh", site: "Lower extremity", d: "M101 214 L132 214 L130 300 L104 300 Z" },
  { id: "r_lower_leg", label: "Right lower leg", site: "Lower extremity", d: "M70 302 L96 302 L92 386 L74 386 Z" },
  { id: "l_lower_leg", label: "Left lower leg", site: "Lower extremity", d: "M104 302 L130 302 L126 386 L108 386 Z" },
  { id: "r_foot", label: "Right foot", site: "Lower extremity", d: "M72 388 L92 388 L94 410 L64 410 Z" },
  { id: "l_foot", label: "Left foot", site: "Lower extremity", d: "M108 388 L128 388 L136 410 L106 410 Z" },
];

// Back view: mirror the limbs (the person's right is now on the viewer's right).
const mirror = (d) => d.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_, x, y) => `${200 - Number(x)} ${y}`);
const BACK = [
  { id: "back_scalp", label: "Back of head", site: "Head and neck", d: "M78 22 Q100 2 122 22 L120 58 Q100 70 80 58 Z" },
  { id: "back_neck", label: "Back of neck", site: "Head and neck", d: "M88 66 L112 66 L114 84 L86 84 Z" },
  { id: "upper_back", label: "Upper back", site: "Trunk", d: "M60 88 L140 88 L136 150 L64 150 Z" },
  { id: "lower_back", label: "Lower back", site: "Trunk", d: "M64 150 L136 150 L132 212 L68 212 Z" },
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
              stroke="var(--color-line)"
              strokeWidth="1.5"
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
