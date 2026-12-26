// Development check, not part of the site: open /tools/parity/index.html with PARITY_DIR set.
import { nearest } from "../../src/lib/cases.js";
import cases from "../../src/data/cases.json";
import { predictOnDevice } from "../../src/lib/onDevice.js";

const out = document.getElementById("out");
const rows = await (await fetch("/parity-files/reference.json")).json();
const kinds = {};
const worst = [];
const started = performance.now();
for (const [n, r] of rows.entries()) {
  const blob = await (await fetch(`/parity-files/${r.file}`)).blob();
  const got = await predictOnDevice(new File([blob], r.file, { type: blob.type }), { source: r.model });
  const diff = Math.max(...Object.keys(r.probs).map((k) => Math.abs(r.probs[k] - got.probabilities[k])));
  const top = Object.keys(r.probs).reduce((a, b) => (r.probs[b] > r.probs[a] ? b : a));
  const k = (kinds[r.kind] ??= { photos: 0, sameTopType: 0, sameVerdict: 0, compared: 0, sameFive: 0, sameOf5: 0, diffs: [], ms: [] });
  k.photos += 1;
  k.sameTopType += got.predicted === top;
  k.sameVerdict += got.status === r.status;
  k.diffs.push(diff);
  if (r.closest) {
    const mine = nearest(got.place.at, cases);
    const shared = mine.filter((i) => r.closest.includes(i)).length;
    k.compared += 1;
    k.sameFive += shared === cases.k;
    k.sameOf5 += shared;
  }
  k.ms.push(got.inferenceMs);
  if (got.predicted !== top || got.status !== r.status || diff > 0.05)
    worst.push({ file: r.file, diff: +diff.toFixed(4), python: `${top}/${r.status}`, browser: `${got.predicted}/${got.status}` });
  if (n % 20 === 0) out.textContent = `${n}/${rows.length}`;
}
const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const report = Object.fromEntries(
  Object.entries(kinds).map(([k, v]) => [k, {
    photos: v.photos, sameTopType: v.sameTopType, sameVerdict: v.sameVerdict,
    ...(v.compared && { sameFiveClosest: v.sameFive, closestShared: +(v.sameOf5 / v.compared / cases.k).toFixed(4) }),
    medianProbDiff: +mid(v.diffs).toFixed(5), maxProbDiff: +Math.max(...v.diffs).toFixed(5), medianMs: mid(v.ms),
  }]),
);
const sum = (k) => Object.values(report).reduce((a, r) => a + r[k], 0);
window.parity = {
  what: "Browser vs Python, written by tools/parity/run.js",
  date: new Date().toLocaleDateString("en-CA"),
  photos: sum("photos"), sameTopType: sum("sameTopType"), sameVerdict: sum("sameVerdict"),
  maxProbDiff: Math.max(...Object.values(report).map((r) => r.maxProbDiff)),
  report, worst, seconds: Math.round((performance.now() - started) / 1000) };
out.textContent = `DONE\n${JSON.stringify(window.parity, null, 2)}`;
