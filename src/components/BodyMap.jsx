import { useEffect, useRef, useState } from "react";
import { BACK, FRONT, REGIONS } from "../data/bodyRegions.js";
import BodyFlat from "./BodyFlat.jsx";

const pill = (on) => `min-h-11 rounded-full px-4 ${on ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`;

/**
 * Pick a place on the body: turn the figure and tap it, or choose from the list.
 * onChange(regionId, point): point is the exact spot on the figure, or null when chosen by name.
 * Where 3D isn't available the flat map is shown instead.
 */
export default function BodyMap({ value, point, onChange }) {
  const canvasRef = useRef(null);
  const scene = useRef(null);
  const press = useRef(null);
  const [state, setState] = useState("loading"); // loading | ready | flat

  useEffect(() => {
    let alive = true;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("./bodyScene.js")
      .then(({ createBody }) => alive && createBody(canvasRef.current, { still, onLost: () => alive && setState("flat") }))
      .then((s) => {
        if (!s) return;
        if (!alive) return s.dispose();
        scene.current = s;
        setState("ready");
      })
      .catch(() => alive && setState("flat"));
    return () => {
      alive = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (state === "ready") scene.current?.choose(value ?? null, point);
  }, [state, value, point]);

  if (state === "flat") return <BodyFlat value={value} onChange={(id) => onChange(id, null)} />;

  function up(e) {
    const p = press.current;
    press.current = null;
    if (!p || p.moved) return;
    const found = scene.current?.hit(e.clientX, e.clientY);
    if (found) onChange(found.region, found.point);
  }

  return (
    <div className="flex flex-col items-center">
      <div className="inline-flex rounded-full bg-ground p-1 text-sm font-medium ring-1 ring-line">
        <button type="button" className={pill(false)} onClick={() => scene.current?.face(false)}>Front</button>
        <button type="button" className={pill(false)} onClick={() => scene.current?.face(true)}>Back</button>
      </div>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="h-96 w-full max-w-sm cursor-pointer touch-pan-y select-none sm:h-[28rem]"
        onPointerDown={(e) => {
          press.current = { x: e.clientX, start: [e.clientX, e.clientY], moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p) {
            if (e.pointerType === "mouse") scene.current?.hover(scene.current.hit(e.clientX, e.clientY)?.region ?? null);
            return;
          }
          if (Math.hypot(e.clientX - p.start[0], e.clientY - p.start[1]) > 6) p.moved = true;
          if (p.moved) scene.current?.turn((e.clientX - p.x) * 0.011);
          p.x = e.clientX;
        }}
        onPointerUp={up}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => scene.current?.hover(null)}
      />
      <label className="mt-2 w-full max-w-sm text-xs text-muted">
        Tap the figure, drag to turn it, or choose here
        <select
          value={value ?? ""}
          onChange={(e) => {
            const id = e.target.value || null;
            onChange(id, null);
            if (id) scene.current?.show(id);
          }}
          className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-ground px-3 text-sm font-medium text-ink"
        >
          <option value="">Not chosen</option>
          <optgroup label="Front">{FRONT.map((r) => <option key={r.id} value={r.id}>{REGIONS[r.id].label}</option>)}</optgroup>
          <optgroup label="Back">{BACK.map((r) => <option key={r.id} value={r.id}>{REGIONS[r.id].label}</option>)}</optgroup>
        </select>
      </label>
    </div>
  );
}
