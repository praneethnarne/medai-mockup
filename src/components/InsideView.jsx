import { useEffect, useRef, useState } from "react";
import data from "../data/inside.json";

/**
 * One photo on its way through the model, in 3D, showing stop number `step`. Give it key={photo}:
 * a new photo needs a new canvas. scores: [{ type, value, risk }], highest first, and always the
 * same array for the same photo.
 */
export default function InsideView({ photo, step, scores, onSwipe }) {
  const canvasRef = useRef(null);
  const scene = useRef(null);
  const press = useRef(null);
  const [state, setState] = useState("loading"); // loading | ready | flat
  const start = useRef(0);
  start.current = step;

  useEffect(() => {
    let alive = true;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const flat = () => alive && setState("flat");
    import("./insideScene.js")
      .then(({ createInside }) => alive && createInside(canvasRef.current, {
        photo: `/samples/${photo}_photo.jpg`, heat: `/samples/${photo}_heat.png`, sheet: `/samples/${photo}_inside.webp`,
        tile: data.tile, layers: data.layers.length, scores, step: start.current, still, onLost: flat,
      }))
      .then((s) => {
        if (!s) return;
        if (!alive) return s.dispose();
        scene.current = s;
        s.go(start.current);
        setState("ready");
      })
      .catch(flat);
    return () => {
      alive = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [photo, scores]);

  useEffect(() => { scene.current?.go(step); }, [step]);

  return (
    <>
      {state !== "flat" ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`absolute inset-0 size-full cursor-grab touch-pan-y select-none ${state === "ready" ? "" : "opacity-0"}`}
          onPointerDown={(e) => {
            press.current = { x: e.clientX, from: e.clientX, touch: e.pointerType === "touch" };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const p = press.current;
            if (!p || p.touch) return;
            scene.current?.turn((e.clientX - p.x) * 0.006);
            p.x = e.clientX;
          }}
          onPointerUp={(e) => {
            const p = press.current;
            press.current = null;
            if (p?.touch && Math.abs(e.clientX - p.from) > 40) onSwipe?.(e.clientX < p.from ? 1 : -1); // a swipe
          }}
          onPointerCancel={() => (press.current = null)}
        />
      ) : (
        <Flat photo={photo} step={step} />
      )}
      {state === "loading" && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">Loading</p>}
    </>
  );
}

/** The same stops without 3D. */
function Flat({ photo, step }) {
  const row = step - 1;
  if (row >= 0 && row < data.layers.length)
    return (
      <div className="mx-auto grid h-full aspect-square max-w-full grid-cols-4 gap-1 p-3">
        {Array.from({ length: 16 }, (_, i) => (
          <span
            key={i}
            style={{
              backgroundImage: `url(/samples/${photo}_inside.webp)`,
              backgroundSize: `${data.show * 100}% ${data.layers.length * 100}%`,
              backgroundPosition: `${(i / (data.show - 1)) * 100}% ${(row / (data.layers.length - 1)) * 100}%`,
            }}
          />
        ))}
      </div>
    );
  return (
    <div className="relative mx-auto h-full aspect-square max-w-full p-3">
      <img src={`/samples/${photo}_photo.jpg`} alt="" className="size-full rounded-lg object-cover" />
      {step === data.layers.length + 1 && <img src={`/samples/${photo}_heat.png`} alt="" className="absolute inset-3 opacity-65" style={{ width: "calc(100% - 1.5rem)" }} />}
    </div>
  );
}
