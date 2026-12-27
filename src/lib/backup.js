import { careLevel, statusOf, titleOf } from "./triage.js";

const APP = "spotscope";
const VERSION = 1;
const ID = /^[\w-]{1,40}$/;
const PHOTO = /^data:image\/(jpeg|png|webp|gif|bmp|avif|heic|heif);base64,/;
const PHOTOS = ["photoUrl", "cropUrl", "heatUrl"];

const isNumbers = (o) => o == null || (typeof o === "object" && Object.values(o).every(Number.isFinite));
const isRow = (r) => r && typeof r === "object" && ID.test(r.id) && typeof r.createdAt === "string" && !Number.isNaN(Date.parse(r.createdAt));
const isPoint = (p) => p == null || (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));

/** True if every page can show this scan. Photos must be inside the file, never a web address. */
function isScan(s) {
  if (!isRow(s) || !isPoint(s.point) || !isNumbers(s.triage) || !isNumbers(s.probabilities)) return false;
  if (!PHOTOS.every((k) => s[k] == null || (typeof s[k] === "string" && PHOTO.test(s[k])))) return false;
  if (s.imageUrl != null || !(s.photoUrl || s.cropUrl)) return false;
  if (s.confidence != null && !Number.isFinite(s.confidence)) return false;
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

// With a password the whole copy is encrypted (AES-256-GCM), with a key made slowly from the password
// (PBKDF2) so that guessing is slow too. Nobody can open it without the password, us included.
const ROUNDS = 600_000;
const toText = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function keyFrom(password, salt, rounds) {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export const canLock = () => Boolean(globalThis.crypto?.subtle); // not on plain http addresses

export async function lock(text, password) {
  const [salt, iv] = [16, 12].map((n) => crypto.getRandomValues(new Uint8Array(n)));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(password, salt, ROUNDS), new TextEncoder().encode(text));
  return JSON.stringify({ app: APP, locked: 1, rounds: ROUNDS, salt: toText(salt), iv: toText(iv), data: toText(new Uint8Array(data)) });
}

const parsed = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
export const isLocked = (text) => {
  const file = parsed(text);
  return file?.app === APP && file.locked != null;
};

/** The copy inside a locked file. @throws Error with a message for the person */
export async function unlock(text, password) {
  const file = parsed(text);
  if (file.locked !== 1) throw new Error("This copy was made by a newer version of SpotScope. Reload this page and try again.");
  if (!canLock()) throw new Error("This page can't open protected copies. Use the site's https address.");
  try {
    if (!(file.rounds >= 1 && file.rounds <= 10_000_000)) throw new Error();
    const key = await keyFrom(password, toBytes(file.salt), file.rounds);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: toBytes(file.iv) }, key, toBytes(file.data)));
  } catch {
    throw new Error("That password doesn't open this file. If you're sure it's right, the file is damaged.");
  }
}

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
