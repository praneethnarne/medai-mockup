import { REGIONS } from "../data/bodyRegions.js";
import { careLevel, titleOf } from "./triage.js";

const ORDER = { urgent: 0, prompt: 1, routine: 2 };

/**
 * What to pin on the body, most serious first: one entry per tracked spot (its newest photo
 * decides the advice) and one per scan that isn't in a spot.
 */
export function placesOf(scans, spots) {
  const tracked = spots.flatMap((spot) => {
    const latest = scans.find((s) => s.spotId === spot.id); // scans are newest first
    return latest && REGIONS[spot.region]
      ? [{ id: spot.id, to: `/spot/${spot.id}`, name: spot.name, region: spot.region, point: spot.point, level: careLevel(latest) }]
      : [];
  });
  const single = scans
    .filter((s) => REGIONS[s.region] && !spots.some((x) => x.id === s.spotId))
    .map((s) => ({ id: s.id, to: `/result/${s.id}`, name: titleOf(s), region: s.region, point: s.point, level: careLevel(s) }));
  return [...tracked, ...single].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}
