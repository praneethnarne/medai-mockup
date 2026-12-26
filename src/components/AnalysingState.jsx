import { useEffect, useRef, useState } from "react";

// Shown while the model works. `progress` (0..1) is the one-off model download, when there is one.
export default function AnalysingState({ imageUrl, progress, mode }) {
  const downloading = progress != null && progress < 1;
  const canvas = useRef(null);
  const [flat, setFlat] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (flat) return undefined;
    let alive = true;
    let scene;
    const fail = () => alive && setFlat(true);
    import("./scanScene.js")
      .then(({ createScan }) => alive && createScan(canvas.current, { photo: imageUrl, onLost: fail }))
      .then((s) => {
        if (s && !alive) s.dispose();
        else scene = s;
      })
      .catch(fail);
    return () => {
      alive = false;
      scene?.dispose();
    };
  }, [flat, imageUrl]);

  return (
    <div className={`mx-auto flex max-w-sm flex-col items-center text-center ${flat ? "py-10" : "min-h-[calc(100svh-11rem)] justify-end pb-6"}`} role="status">
      {flat ? (
        <div className="scan relative size-56 overflow-hidden rounded-2xl border border-line bg-ground">
          <img src={imageUrl} alt="" className="size-full object-cover" />
        </div>
      ) : (
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full" />
      )}
      <h1 className="mt-6 text-2xl font-bold">{downloading ? "Getting the model ready" : "Checking your photo"}</h1>
      <p className="mt-1 text-sm text-muted">
        {downloading
          ? "An 11 MB download, only the first time. A second one for the other photo type follows after your check."
          : { device: "On this device. Your photo isn't uploaded.", server: "On the connected model server." }[mode] ??
            "Simulation: this is not a real result."}
      </p>
      {downloading && (
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-routine-wash">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
    </div>
  );
}
