// Scans and tracked spots, kept on this device only.
//
// By default everything lives for this tab: closing it removes the lot, which is the right
// default for photos of someone's body on what may be a shared computer. If the visitor turns
// on "keep on this device", the same records go to IndexedDB and stay until they delete them.

import { useSyncExternalStore } from "react";
import { placeName } from "./places.js";

const KEEP = "spotscope.keep";
const SESSION = "spotscope.session";
const EMPTY = { scans: [], spots: [] };

let state = { ...EMPTY, keep: false, ready: false, saveFailed: false };
const listeners = new Set();
const emit = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("spotscope", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("scans", { keyPath: "id" });
      req.result.createObjectStore("spots", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, work) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(["scans", "spots"], mode);
      const out = work(t);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

const readAll = () =>
  tx("readonly", (t) => {
    const out = {};
    for (const name of ["scans", "spots"]) {
      const req = t.objectStore(name).getAll();
      req.onsuccess = () => (out[name] = req.result);
    }
    return out;
  });

const newestFirst = (rows) => [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

function readSession() {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(SESSION) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

// The tab's storage is small. If it fills up, the scans stay usable in memory and the page says so.
function writeSession() {
  try {
    sessionStorage.setItem(SESSION, JSON.stringify({ scans: state.scans, spots: state.spots }));
    if (state.saveFailed) emit({ saveFailed: false });
  } catch {
    emit({ saveFailed: true });
  }
}

export const NOT_DELETED = "That couldn't be deleted. It is still on this device. Close other tabs with this site, reload and try again.";
export const NO_ROOM = "There is no room left to save. Reloading or closing this tab loses the newest scans, unless you delete some older ones first.";

const wantsKeep = () => {
  try {
    return localStorage.getItem(KEEP) === "yes";
  } catch {
    return false; // storage unavailable: this tab only
  }
};

/** Copies that the model-server library saved by itself before it was told not to. */
function clearServerCopies() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("gradio:run-history:"))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage unavailable: nothing was kept
  }
}

const clearDb = () =>
  tx("readwrite", (t) => {
    t.objectStore("scans").clear();
    t.objectStore("spots").clear();
  });

export const ready = (async () => {
  clearServerCopies();
  let keep = wantsKeep();
  let data = readSession();
  if (keep) {
    try {
      data = await readAll();
    } catch {
      keep = false;
    }
  } else {
    // Keeping is off, so nothing may be left behind, whatever went wrong earlier.
    await clearDb().catch(() => {});
  }
  emit({ scans: newestFirst(data.scans), spots: newestFirst(data.spots), keep, ready: true });
})();

// Other tabs on the same site. Without this, a tab left open after keeping is turned off elsewhere
// would go on saving photos that no page shows and no button deletes.
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("spotscope");
const tellTabs = () => channel?.postMessage("changed");

async function followOtherTab() {
  await ready;
  const keep = wantsKeep();
  if (keep) {
    if (!state.keep) {
      const mine = { scans: state.scans, spots: state.spots }; // this tab's own scans join the kept ones
      await tx("readwrite", (t) => {
        for (const name of ["scans", "spots"]) mine[name].forEach((r) => t.objectStore(name).put(r));
      });
      sessionStorage.removeItem(SESSION);
    }
    const data = await readAll();
    emit({ scans: newestFirst(data.scans), spots: newestFirst(data.spots), keep: true });
  } else if (state.keep) {
    emit({ ...EMPTY, keep: false }); // the tab that turned it off still has them until it closes
  }
}
if (channel) channel.onmessage = () => followOtherTab().catch(() => {});

async function put(name, row) {
  await ready;
  if (state.keep && !wantsKeep()) await followOtherTab(); // turned off elsewhere a moment ago
  emit({ [name]: newestFirst([row, ...state[name].filter((r) => r.id !== row.id)]) });
  if (!state.keep) return writeSession();
  try {
    await tx("readwrite", (t) => t.objectStore(name).put(row));
    tellTabs();
    if (state.saveFailed) emit({ saveFailed: false });
  } catch {
    emit({ saveFailed: true });
  }
}

export const saveScan = (scan) => put("scans", scan);

export async function updateScan(id, patch) {
  await ready;
  const row = state.scans.find((s) => s.id === id);
  if (row) await put("scans", { ...row, ...patch });
}

/** Start following a spot from one of its scans; returns the spot's id. */
export async function trackSpot(scan, name) {
  const spot = {
    id: `s${Date.now().toString(36)}`,
    name,
    region: scan.region ?? null,
    point: scan.point ?? null,
    createdAt: new Date().toISOString(),
  };
  await put("spots", spot);
  await updateScan(scan.id, { spotId: spot.id });
  return spot.id;
}

export const renameSpot = (spot, name) => put("spots", { ...spot, name });

/** Set or change where a spot is, on the spot and on every photo of it. */
export async function placeSpot(id, region, point) {
  await ready;
  const spot = state.spots.find((s) => s.id === id);
  if (!spot) return;
  await put("spots", { ...spot, region, point, name: placeName(spot, region) });
  for (const s of state.scans.filter((x) => x.spotId === id)) await updateScan(s.id, { region, point });
}

// The newest photo as it was picked, in case it has to be checked again: the copy kept with a scan is
// smaller, which can change a close answer. Only in this tab's memory, and gone when its scan is.
let original = null;
export const keepOriginal = (id, file) => (original = { id, file });
export const originalOf = (id) => (original?.id === id ? original.file : null);

// Deleting: the stored copy goes first. If that fails it throws, and the page still shows what is still there.
export async function deleteScan(id) {
  await ready;
  const { keep } = state;
  if (keep) await tx("readwrite", (t) => t.objectStore("scans").delete(id));
  if (originalOf(id)) original = null;
  emit({ scans: state.scans.filter((s) => s.id !== id) });
  if (keep) tellTabs();
  else writeSession();
}

/** Stops following the spot. Its scans stay in the history. */
export async function deleteSpot(id) {
  await ready;
  const { keep } = state;
  const freed = state.scans.filter((s) => s.spotId === id).map((s) => ({ ...s, spotId: null }));
  if (keep)
    await tx("readwrite", (t) => {
      t.objectStore("spots").delete(id);
      freed.forEach((s) => t.objectStore("scans").put(s));
    });
  emit({
    spots: state.spots.filter((s) => s.id !== id),
    scans: state.scans.map((s) => (s.spotId === id ? { ...s, spotId: null } : s)),
  });
  if (keep) tellTabs();
  else writeSession();
}

/** Adds rows from a saved copy. All of them or, if there is no room, none. */
export async function addRows({ scans, spots }) {
  await ready;
  if (state.keep && !wantsKeep()) await followOtherTab(); // turned off elsewhere a moment ago
  const next = { scans: newestFirst([...scans, ...state.scans]), spots: newestFirst([...spots, ...state.spots]) };
  if (state.keep) {
    await tx("readwrite", (t) => {
      scans.forEach((s) => t.objectStore("scans").put(s));
      spots.forEach((s) => t.objectStore("spots").put(s));
    });
    emit(next);
    tellTabs();
  } else {
    sessionStorage.setItem(SESSION, JSON.stringify(next)); // throws when full, before anything changes
    emit({ ...next, saveFailed: false });
  }
}

export async function setKeep(keep) {
  await ready;
  if (keep) {
    await tx("readwrite", (t) => {
      state.scans.forEach((s) => t.objectStore("scans").put(s));
      state.spots.forEach((s) => t.objectStore("spots").put(s));
    });
    localStorage.setItem(KEEP, "yes");
    sessionStorage.removeItem(SESSION);
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it
    emit({ keep: true, saveFailed: false });
    tellTabs();
  } else {
    // Back to this tab only: the stored copy goes, what is on screen stays until the tab closes.
    localStorage.removeItem(KEEP);
    emit({ keep: false });
    writeSession();
    tellTabs(); // before clearing, so no other tab saves in between
    await clearDb();
  }
}

export async function deleteEverything() {
  await ready;
  if (state.keep) await clearDb();
  else await clearDb().catch(() => {}); // nothing was kept there, and private windows may refuse to look
  original = null;
  clearServerCopies();
  emit({ ...EMPTY, saveFailed: false });
  sessionStorage.removeItem(SESSION);
  tellTabs();
}
