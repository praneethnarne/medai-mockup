import { useEffect, useRef, useState } from "react";
import useNear from "../lib/useNear.js";

const SEEN = 224 / 255; // the model sees the middle of the photo (engine/image.js resizeAndCrop)
const KEYS = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] };

/**
 * A photo in 3D that rises where the model looked. Drag or use the arrow keys to turn it.
 * photo and heat must show the same square; heat is the transparent Grad-CAM layer.
 * whole, if given, is the uncropped photo: sharper, and cut to the same square here.
 * Falls back to the flat picture where 3D is not available.
 */
export default function Relief({ photo, heat, alt, whole, className = "aspect-[5/4]" }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const scene = useRef(null);
  const drag = useRef(null);
  const [state, setState] = useState("loading"); // loading | ready | flat
  const [amount, setAmount] = useState(1);
  const near = useNear(boxRef);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    setState("loading");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("./reliefScene.js")
      .then(({ createRelief }) => alive && createRelief(canvasRef.current, { photo: whole ?? photo, centre: whole ? SEEN : 1, heat, still, onLost: () => alive && setState("flat") }))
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
  }, [near, photo, whole, heat]);

  function change(v) {
    setAmount(v);
    scene.current?.setAmount(v);
  }

  return (
    <div>
      <div
        ref={boxRef}
        className={`relative w-full touch-pan-y select-none rounded-xl ${className}`}
        role="group"
        tabIndex={state === "ready" ? 0 : -1}
        aria-label={state === "ready" ? `${alt} Shown in 3D; arrow keys turn it.` : alt}
        style={{ cursor: state === "ready" ? "grab" : undefined }}
        onKeyDown={(e) => {
          const by = KEYS[e.key];
          if (!by) return;
          e.preventDefault();
          scene.current?.turn(...by);
        }}
        onPointerDown={(e) => {
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const [x, y] = drag.current;
          drag.current = [e.clientX, e.clientY];
          scene.current?.turn((e.clientX - x) * 0.009, (e.clientY - y) * 0.007);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {state !== "flat" && (
          <canvas key={photo} ref={canvasRef} aria-hidden="true" className={`absolute inset-0 size-full ${state === "ready" ? "" : "invisible"}`} />
        )}
        {state !== "ready" && ( // also stands in while the 3D loads
          <span className="absolute inset-y-0 left-1/2 aspect-square h-full -translate-x-1/2 overflow-hidden rounded-xl">
            <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
            <img src={heat} alt="" className="absolute inset-0 size-full object-cover" style={{ opacity: 0.6 * amount }} />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-muted">
        <span>Photo</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={amount}
          onChange={(e) => change(Number(e.target.value))}
          aria-label="How much of the model's attention to show"
          className="h-11 min-w-0 flex-1 accent-[#2dd4bf]"
        />
        <span>Where it looked</span>
      </div>
      <p className="mt-1 text-xs text-muted">Height shows how much each part counted, not the shape of the skin.</p>
    </div>
  );
}
