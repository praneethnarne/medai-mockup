import { useEffect, useRef, useState } from "react";
import sheet from "../assets/cases.webp";
import useNear from "../lib/useNear.js";
import { RISK_OF_TYPE } from "../lib/triage.js";

const KEYS = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] };
const round = "flex size-11 items-center justify-center rounded-full border border-line bg-surface/85 text-xl hover:bg-ground";

/**
 * The known cases in 3D. looks: per case 0 faded, 1 normal, 2 picked. you: { at, photo, near }.
 * onFlat is called where 3D isn't available, so the page can show the grid instead.
 */
export default function CasesMap({ data, looks, you = null, onPick, onFlat, controls = true, className }) {
  const canvasRef = useRef(null);
  const scene = useRef(null);
  const press = useRef(null);
  const [ready, setReady] = useState(false);
  const near = useNear(canvasRef);

  useEffect(() => {
    if (!near || !data) return;
    let alive = true;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const flat = () => alive && onFlat?.();
    import("./casesScene.js")
      .then(({ createCases }) => alive && createCases(canvasRef.current, {
        sheet, columns: data.columns, you, still, onLost: flat,
        cases: data.cases.map((c) => ({ at: c.at, group: RISK_OF_TYPE[c.type] })),
      }))
      .then((s) => {
        if (!s) return;
        if (!alive) return s.dispose();
        scene.current = s;
        setReady(true);
      })
      .catch(flat);
    return () => {
      alive = false;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [near, data, you, onFlat]);

  useEffect(() => {
    if (ready && looks) scene.current?.show(looks);
  }, [ready, looks]);

  return (
    <div className={`relative ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        tabIndex={ready ? 0 : -1}
        aria-label="Real cases as small photos in 3D. Arrow keys turn it. The grid view shows the same photos as buttons."
        className={`absolute inset-0 size-full cursor-grab touch-pan-y select-none rounded-2xl ${ready ? "" : "opacity-0"}`}
        onKeyDown={(e) => {
          const by = KEYS[e.key];
          if (!by) return;
          e.preventDefault();
          scene.current?.turn(...by);
        }}
        onPointerDown={(e) => {
          press.current = { at: [e.clientX, e.clientY], start: [e.clientX, e.clientY], moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p) return;
          if (Math.hypot(e.clientX - p.start[0], e.clientY - p.start[1]) > 6) p.moved = true;
          if (p.moved) scene.current?.turn((e.clientX - p.at[0]) * 0.007, (e.clientY - p.at[1]) * 0.007);
          p.at = [e.clientX, e.clientY];
        }}
        onPointerUp={(e) => {
          const p = press.current;
          press.current = null;
          if (p && !p.moved) onPick?.(scene.current?.pick(e.clientX, e.clientY) ?? null);
        }}
        onPointerCancel={() => (press.current = null)}
      />
      {!ready && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">Loading the photos</p>}
      {controls && ready && (
        <div className="absolute bottom-3 right-3 flex flex-col gap-2">
          <button type="button" aria-label="Closer" className={round} onClick={() => scene.current?.zoom(0.78)}>+</button>
          <button type="button" aria-label="Further away" className={round} onClick={() => scene.current?.zoom(1.28)}>−</button>
        </div>
      )}
    </div>
  );
}
