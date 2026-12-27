import { useEffect } from "react";
import { BACK, FRONT, REGIONS } from "../data/bodyRegions.js";
import useBody, { useTurn } from "../lib/useBody.js";
import BodyFlat from "./BodyFlat.jsx";

const pill = "min-h-11 rounded-full px-4 text-muted hover:text-ink";

/**
 * Pick a place on the body: turn the figure and tap it, or choose from the list.
 * onChange(regionId, point): point is the exact spot on the figure, or null when chosen by name.
 * Where 3D isn't available the flat map is shown instead.
 */
export default function BodyMap({ value, point, onChange }) {
  const { canvasRef, scene, state } = useBody();
  const turn = useTurn(scene, (x, y) => {
    const found = scene.current?.near(x, y);
    if (found) onChange(found.region, found.point);
  });

  useEffect(() => {
    if (state === "ready") scene.current?.choose(value ?? null, point);
  }, [scene, state, value, point]);

  if (state === "flat") return <BodyFlat value={value} onChange={(id) => onChange(id, null)} />;

  return (
    <div className="flex flex-col items-center">
      <div className="inline-flex rounded-full bg-ground p-1 text-sm font-medium ring-1 ring-line">
        <button type="button" className={pill} onClick={() => scene.current?.face(false)}>Front</button>
        <button type="button" className={pill} onClick={() => scene.current?.face(true)}>Back</button>
      </div>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="h-96 w-full max-w-sm cursor-pointer touch-pan-y select-none sm:h-[28rem]"
        {...turn}
        onPointerMove={(e) => {
          turn.onPointerMove(e);
          if (e.pointerType === "mouse" && !e.buttons) scene.current?.hover(scene.current.hit(e.clientX, e.clientY)?.region ?? null);
        }}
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
