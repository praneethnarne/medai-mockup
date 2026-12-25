import assert from "node:assert/strict";
import { test } from "node:test";
import { backupText, readBackup } from "../src/lib/backup.js";

const PHOTO = "data:image/jpeg;base64,AAAA";
const scan = (id, more = {}) => ({
  id, createdAt: "2026-12-26T02:00:00.000Z", status: "answer", predicted: "nv", confidence: 0.9, threshold: 0.64,
  triage: { benign: 0.9, indeterminate: 0.05, malignant: 0.05 }, probabilities: { nv: 0.9, mel: 0.1 },
  photoUrl: PHOTO, cropUrl: PHOTO, heatUrl: null, region: "chest", point: [0, 1, 0], spotId: null, ...more,
});
const spot = (id) => ({ id, name: "Chest", region: "chest", point: null, createdAt: "2026-12-26T02:00:00.000Z" });
const none = { scans: [], spots: [] };
const read = (scans, spots = [], here = none) => readBackup(backupText({ scans, spots }), here);

test("a saved copy comes back the same", () => {
  const scans = [scan("a", { spotId: "s1" }), scan("b", { status: "blank", predicted: null, triage: null, probabilities: null, confidence: null })];
  const out = read(scans, [spot("s1")]);
  assert.deepEqual(out, { scans, spots: [spot("s1")], already: 0, unreadable: 0 });
});

test("what is already here is never replaced", () => {
  const out = read([scan("a", { predicted: "nv" }), scan("b")], [spot("s1")], { scans: [scan("a", { predicted: "mel" })], spots: [spot("s1")] });
  assert.deepEqual([out.scans.map((s) => s.id), out.spots, out.already], [["b"], [], 1]);
});

test("a scan of a missing spot stands alone, and repeats are added once", () => {
  const out = read([scan("a", { spotId: "gone" }), scan("a")]);
  assert.deepEqual(out.scans.map((s) => [s.id, s.spotId]), [["a", null]]);
});

test("damaged scans are skipped, not shown", () => {
  const bad = [
    { photoUrl: "https://example.com/x.jpg" }, // would tell that site the file was opened
    { imageUrl: "https://example.com/x.jpg" },
    { photoUrl: "data:image/svg+xml;base64,AAAA" },
    { photoUrl: null, cropUrl: null },
    { createdAt: "yesterday" },
    { id: "../x" },
    { triage: { benign: "high" } },
    { point: [0, 1] },
    { quality: { issues: "blurry" } },
  ];
  const out = read([...bad.map((b, i) => scan(`x${i}`, b)), null, scan("ok")]);
  assert.deepEqual([out.scans.map((s) => s.id), out.unreadable], [["ok"], bad.length + 1]);
});

test("other files are refused with a reason", () => {
  const whole = backupText({ scans: [scan("a")], spots: [] });
  assert.throws(() => readBackup(whole.slice(0, -20), none), /damaged/);
  assert.throws(() => readBackup("[]", none), /isn't a SpotScope copy/);
  assert.throws(() => readBackup('{"app":"spotscope","version":2,"scans":[],"spots":[]}', none), /newer version/);
});

test("made-up results and unusual photo types come back too", () => {
  const simulated = scan("demo-abc", { simulated: true, triage: undefined, cropUrl: undefined, photoUrl: "data:image/heic;base64,AAAA" });
  const out = read([JSON.parse(JSON.stringify(simulated))]);
  assert.deepEqual([out.scans.length, out.unreadable], [1, 0]);
});
