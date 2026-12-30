// Scans while "keep on this device" is off: kept in this tab only, and never lost or half-saved in silence.
import assert from "node:assert/strict";
import test from "node:test";

const box = () => {
  const rows = new Map();
  return { full: false, getItem: (k) => rows.get(k) ?? null, removeItem: (k) => rows.delete(k), setItem(k, v) { if (this.full) throw new Error("full"); rows.set(k, String(v)); } };
};
globalThis.sessionStorage = box();
globalThis.localStorage = box();
globalThis.BroadcastChannel = undefined; // an open channel to other tabs would keep this test from ending
const store = await import("../src/lib/store.js");
const saved = () => JSON.parse(sessionStorage.getItem("spotscope.session") ?? '{"scans":[],"spots":[]}');
const scan = (id, day) => ({ id, createdAt: `2026-01-0${day}T00:00:00Z` });

test("scans are saved newest first, and following a spot can be undone without losing its photo", async () => {
  await store.saveScan(scan("a", 1));
  await store.saveScan(scan("b", 2));
  assert.deepEqual(saved().scans.map((s) => s.id), ["b", "a"]);
  const spot = await store.trackSpot(saved().scans[1], "Left arm");
  assert.equal(saved().scans[1].spotId, spot);
  await store.deleteSpot(spot);
  assert.deepEqual([saved().spots.length, saved().scans.length, saved().scans[1].spotId], [0, 2, null]);
});

test("a saved copy that doesn't fit is refused whole", async () => {
  const before = saved();
  sessionStorage.full = true;
  await assert.rejects(store.addRows({ scans: [scan("c", 3)], spots: [] }));
  sessionStorage.full = false;
  await store.updateScan("a", { note: "x" }); // writes what the page holds: "c" must not be in it
  assert.deepEqual(saved().scans.map((s) => s.id), before.scans.map((s) => s.id));
});

test("deleting removes one scan, then everything", async () => {
  await store.deleteScan("a");
  assert.deepEqual(saved().scans.map((s) => s.id), ["b"]);
  await store.deleteEverything();
  assert.deepEqual(saved(), { scans: [], spots: [] });
});
