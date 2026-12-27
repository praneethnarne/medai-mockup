import assert from "node:assert/strict";
import { test } from "node:test";
import { backupText, isLocked, lock, readBackup, unlock } from "../src/lib/backup.js";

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

test("a protected copy opens with its password and shows nothing without it", async () => {
  const text = backupText({ scans: [scan("a", { note: "caf\u00e9 \u0c2e\u0c1a\u0c4d\u0c1a" })], spots: [spot("s1")] });
  const file = await lock(text, "correct horse");
  assert.equal(isLocked(file), true);
  assert.equal(isLocked(text), false);
  assert.ok(!file.includes(PHOTO) && !file.includes("chest"));
  assert.equal(await unlock(file, "correct horse"), text);
  assert.notEqual(file, await lock(text, "correct horse")); // a new salt every time
  await assert.rejects(unlock(file, "Correct horse"), /password doesn't open/);
});

test("a protected copy that was changed or cut short is refused", async () => {
  const file = JSON.parse(await lock("{}", "correct horse"));
  const flipped = (file.data[0] === "A" ? "B" : "A") + file.data.slice(1);
  await assert.rejects(unlock(JSON.stringify({ ...file, data: flipped }), "correct horse"), /password doesn't open/);
  await assert.rejects(unlock(JSON.stringify({ ...file, rounds: 1e12 }), "correct horse"), /password doesn't open/); // would freeze the page
  await assert.rejects(unlock(JSON.stringify({ ...file, locked: 2 }), "correct horse"), /newer version/);
  assert.throws(() => readBackup(JSON.stringify(file), none), /isn't a SpotScope copy/);
});
