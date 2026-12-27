import useEngine from "../lib/useLive.js";

const STATES = {
  device: ["bg-accent", "Runs on this device"],
  server: ["bg-accent", "Model server"],
  simulation: ["bg-prompt", "Simulation"],
};

// Says plainly where results come from: the trained model, or the simulation.
export default function DemoBadge({ className = "" }) {
  const { mode } = useEngine();
  if (!mode) return null;
  const [dot, label] = STATES[mode];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-muted ${className}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}
