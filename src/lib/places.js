import { REGIONS } from "../data/bodyRegions.js";
import { careLevel, spotCare, statusOf, titleOf } from "./triage.js";

const ORDER = { urgent: 0, prompt: 1, routine: 2 };

/**
 * What to pin on the body, most serious first: one entry per tracked spot and one per scan that
 * isn't in a spot. Blank photos say nothing, so they are left out.
 */
export function placesOf(scans, spots) {
  const usable = scans.filter((s) => statusOf(s) !== "blank");
  const tracked = spots.flatMap((spot) => {
    const care = spotCare(usable.filter((s) => s.spotId === spot.id)); // scans are newest first
    return care && REGIONS[spot.region]
      ? [{ id: spot.id, to: `/spot/${spot.id}`, name: spot.name, region: spot.region, point: spot.point, level: care.level, simulated: care.from.simulated !== false }]
      : [];
  });
  const single = usable
    .filter((s) => REGIONS[s.region] && !spots.some((x) => x.id === s.spotId))
    .map((s) => ({ id: s.id, to: `/result/${s.id}`, name: titleOf(s), region: s.region, point: s.point, level: careLevel(s), simulated: s.simulated !== false }));
  return [...tracked, ...single].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

export const UNNAMED = "Skin spot";

/** A spot still called after its old place takes the new one's name. A name you typed stays. */
export const placeName = (spot, region) =>
  [UNNAMED, REGIONS[spot.region]?.label].includes(spot.name) ? (REGIONS[region]?.label ?? UNNAMED) : spot.name;
