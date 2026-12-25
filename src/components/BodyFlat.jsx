import { useState } from "react";
import { BACK, FRONT, REGIONS } from "../data/bodyRegions.js";

// The flat front/back map: works everywhere, and every area is a labelled button.
const SKIN = "var(--color-routine-wash)";

function centroid(d) {
  const pts = [...d.matchAll(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const n = pts.length || 1;
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
}

export default function BodyFlat({ value, onChange, readOnly = false, size = "md" }) {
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
