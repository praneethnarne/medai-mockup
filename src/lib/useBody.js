import { useEffect, useRef, useState } from "react";
import useNear from "./useNear.js";

/** The 3D figure on a canvas. state: loading | ready | flat (3D isn't available here). */
export default function useBody() {
  const canvasRef = useRef(null);
  const scene = useRef(null);
  const [state, setState] = useState("loading");
  const near = useNear(canvasRef);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("../components/bodyScene.js")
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
  }, [near]);

  return { canvasRef, scene, state };
}

/** Drag to turn; a press that doesn't move is a tap. */
export function useTurn(scene, onTap) {
  const press = useRef(null);
  return {
    onPointerDown(e) {
      press.current = { x: e.clientX, start: [e.clientX, e.clientY], moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e) {
      const p = press.current;
      if (!p) return;
      if (Math.hypot(e.clientX - p.start[0], e.clientY - p.start[1]) > 6) p.moved = true;
      if (p.moved) scene.current?.turn((e.clientX - p.x) * 0.011);
      p.x = e.clientX;
    },
    onPointerUp(e) {
      const p = press.current;
      press.current = null;
      if (p && !p.moved) onTap(e.clientX, e.clientY);
    },
    onPointerCancel: () => (press.current = null),
  };
}
