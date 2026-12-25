import { useState } from "react";

// Two photos of one spot, one over the other; drag to wipe between them.
export default function CompareSlider({ before, after, beforeLabel, afterLabel, beforeAlt, afterAlt, sliderLabel }) {
  const [at, setAt] = useState(50);
  return (
    <div className="relative aspect-square w-full select-none overflow-hidden rounded-xl bg-ground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
      <img src={after} alt={afterAlt ?? `Photo from ${afterLabel}`} className="absolute inset-0 size-full object-cover" />
      <img
        src={before}
        alt={beforeAlt ?? `Photo from ${beforeLabel}`}
        className="absolute inset-0 size-full object-cover"
        style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}
      />
      <span className="absolute left-2 top-2 rounded-md bg-ground/80 px-2 py-1 text-xs">{beforeLabel}</span>
      <span className="absolute right-2 top-2 rounded-md bg-ground/80 px-2 py-1 text-xs">{afterLabel}</span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${at}%` }}>
        <span className="absolute left-1/2 top-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ground">
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 5L2.5 8l3 3M10.5 5l3 3-3 3" />
          </svg>
        </span>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        value={at}
        onChange={(e) => setAt(Number(e.target.value))}
        aria-label={sliderLabel ?? "Slide between the earlier and later photo"}
        className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
      />
    </div>
  );
}
