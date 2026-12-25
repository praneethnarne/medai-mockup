import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import TriageBadge from "./TriageBadge.jsx";
import { REGIONS } from "../data/bodyRegions.js";
import { placesOf } from "../lib/places.js";
import useBody, { useTurn } from "../lib/useBody.js";

/** The 3D figure with pins. places: from placesOf(), most serious first. active: id to turn towards. */
export function PinnedBody({ places, active, onOpen, onFlat, className }) {
  const { canvasRef, scene, state } = useBody();
  const turn = useTurn(scene, (x, y) => {
    const id = scene.current?.pinAt(x, y);
    if (id) onOpen(id);
  });

  useEffect(() => {
    if (state === "flat") onFlat?.();
    if (state !== "ready") return;
    scene.current?.setPins(places);
    if (places.length) scene.current?.pointOut(places[0].id, true);
  }, [scene, state, places, onFlat]);

  useEffect(() => {
    if (state === "ready" && active) scene.current?.pointOut(active);
  }, [scene, state, active]);

  if (state === "flat") return null; // the list beside it says the same
  return <canvas ref={canvasRef} aria-hidden="true" className={`cursor-grab touch-pan-y select-none ${className}`} {...turn} />;
}

/** Saved spots on the 3D body, with the same spots as a list of links beside it. */
export default function BodyPins({ scans, spots }) {
  const places = useMemo(() => placesOf(scans, spots), [scans, spots]);
  const [active, setActive] = useState(null);
  const [flat, setFlat] = useState(false);
  const onFlat = useCallback(() => setFlat(true), []);
  const navigate = useNavigate();

  return (
    <section className="mt-6 grid items-center gap-x-8 gap-y-2 rounded-2xl border border-line bg-surface p-4 sm:p-6 md:grid-cols-[1fr_1.2fr]">
      <PinnedBody places={places} active={active} onOpen={(id) => navigate(places.find((p) => p.id === id).to)} onFlat={onFlat} className="h-80 w-full sm:h-96" />
      <div className="min-w-0 self-start md:pt-4">
        <h2 className="text-lg font-semibold">Where your spots are</h2>
        {!flat && <p className="mt-1 text-sm text-muted">Drag the figure to turn it. Tap a pin to open it.</p>}
        <ul className="-mx-1 mt-3 max-h-72 divide-y divide-line overflow-y-auto p-1">
          {places.map((p) => (
            <li key={p.id}>
              <Link
                to={p.to}
                onMouseEnter={() => setActive(p.id)}
                onFocus={() => setActive(p.id)}
                onMouseLeave={() => setActive(null)}
                onBlur={() => setActive(null)}
                className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-2 hover:bg-ground"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block text-xs text-muted">{REGIONS[p.region].label !== p.name && REGIONS[p.region].label} {p.simulated && <span className="text-prompt">Simulated</span>}</span>
                </span>
                <TriageBadge triage={p.level} size="sm" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
