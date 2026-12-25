import { Link } from "react-router-dom";
import TriageBadge from "./TriageBadge.jsx";
import { REGIONS } from "../data/bodyRegions.js";
import { careLevel, statusOf, titleOf } from "../lib/triage.js";

export default function ScanCard({ scan }) {
  const photo = scan.photoUrl ?? scan.cropUrl;
  return (
    <Link to={`/result/${scan.id}`} className="card-hover flex h-full items-start gap-4 rounded-2xl border border-line bg-surface p-4">
      {photo ? <img src={photo} alt="" className="size-20 shrink-0 rounded-xl object-cover" /> : <span className="size-20 shrink-0 rounded-xl bg-ground" />}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="font-semibold leading-snug">{titleOf(scan)}</span>
        <span className="text-xs text-muted">
          {REGIONS[scan.region]?.label && `${REGIONS[scan.region].label}, `}
          {new Date(scan.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        </span>
        {statusOf(scan) !== "blank" && <span className="mt-1.5"><TriageBadge triage={careLevel(scan)} size="sm" /></span>}
        {scan.simulated !== false && <span className="text-xs text-prompt">Simulated</span>}
      </span>
    </Link>
  );
}
