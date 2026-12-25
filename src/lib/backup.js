import { careLevel, statusOf, titleOf } from "./triage.js";

const APP = "spotscope";
const VERSION = 1;
const ID = /^[\w-]{1,40}$/;
const PHOTO = /^data:image\/(jpeg|png|webp);base64,/;
const PHOTOS = ["photoUrl", "cropUrl", "heatUrl"];

const isNumbers = (o) => o == null || (typeof o === "object" && Object.values(o).every(Number.isFinite));
const isRow = (r) => r && typeof r === "object" && ID.test(r.id) && typeof r.createdAt === "string" && !Number.isNaN(Date.parse(r.createdAt));
const isPoint = (p) => p == null || (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));

/** True if every page can show this scan. Photos must be inside the file, never a web address. */
function isScan(s) {
  if (!isRow(s) || !isPoint(s.point) || !isNumbers(s.triage) || !isNumbers(s.probabilities)) return false;
  if (!PHOTOS.every((k) => s[k] == null || (typeof s[k] === "string" && PHOTO.test(s[k])))) return false;
  if (s.imageUrl != null || !(s.photoUrl || s.cropUrl)) return false;
  if (statusOf(s) === "answer" && !(s.triage && s.probabilities && Number.isFinite(s.confidence))) return false;
  if (s.quality?.issues && !Array.isArray(s.quality.issues)) return false;
  try {
    return Boolean(careLevel(s) && typeof titleOf(s) === "string");
  } catch {
    return false;
  }
}

const isSpot = (s) => isRow(s) && typeof s.name === "string" && s.name.length <= 200 && isPoint(s.point);

export const backupText = ({ scans, spots }, now = new Date()) =>
  JSON.stringify({ app: APP, version: VERSION, savedAt: now.toISOString(), scans, spots });

/**
 * What a saved file would add to what is here. Nothing already here is changed or removed.
 * @returns {{ scans, spots, already: number, unreadable: number }}
 * @throws Error with a message for the person
 */
export function readBackup(text, here) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("This file is damaged or isn't a SpotScope copy.");
  }
  if (file?.app !== APP || !Array.isArray(file.scans) || !Array.isArray(file.spots)) throw new Error("This isn't a SpotScope copy.");
  if (file.version !== VERSION) throw new Error("This copy was made by a newer version of SpotScope. Reload this page and try again.");
  const has = (rows) => new Set(rows.map((r) => r.id));
  const [scansHere, spotsHere] = [has(here.scans), has(here.spots)];
  const goodSpots = file.spots.filter(isSpot);
  const goodScans = file.scans.filter(isScan);
  const known = new Set([...spotsHere, ...goodSpots.map((s) => s.id)]);
  const once = (rows, taken) => rows.filter((r) => !taken.has(r.id) && taken.add(r.id));
  const spots = once(goodSpots, spotsHere);
  const scans = once(goodScans, scansHere).map((s) => (s.spotId && !known.has(s.spotId) ? { ...s, spotId: null } : s));
  return {
    scans,
    spots,
    already: goodScans.length - scans.length,
    unreadable: file.scans.length - goodScans.length + (file.spots.length - goodSpots.length),
  };
}
