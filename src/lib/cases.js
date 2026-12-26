// Real cases with a known diagnosis, and which of them a photo is closest to. The numbers come
// from the model itself (medai backend/src/eval/similar_cases.py); the same script tested them.

import { HARMLESS_BAR, RISK_OF_TYPE } from "./triage.js";

const length = (v) => Math.hypot(...v) || 1;

/** Positions of the k known cases closest in direction to the photo, nearest first. */
export function nearest(at, { cases, dims, k }) {
  const here = at.slice(0, dims);
  const size = length(here);
  return cases
    .map((c, i) => [i, c.near.reduce((sum, v, d) => sum + v * here[d], 0) / (size * length(c.near))])
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, k)
    .map(([i]) => i);
}

/** Where the photo goes on the 3D map. One far outside is drawn at the edge. */
export function onMap(at, { dims }) {
  const p = at.slice(dims, dims + 3);
  const r = length(p);
  return r > 1.5 ? p.map((v) => (v * 1.5) / r) : p;
}

/** Can this result be compared? Only when the same model file placed the photo and the cases. */
export const comparable = (result, data) =>
  Boolean(data && result?.place?.model === data.model && Array.isArray(result.place.at) && result.place.at.length === data.dims + 3 && result.place.at.every(Number.isFinite));

/** Of the test photos it gave an answer for, how often that was right when most of the closest cases agreed, or didn't. */
export function trackRecord({ byAgreement, k }, most) {
  const rows = byAgreement.filter((r) => r.agree > k / 2 === most);
  const sum = (key) => rows.reduce((a, r) => a + r[key], 0);
  return { right: sum("right"), n: sum("n") };
}

/**
 * What to say about the closest cases. They never change the advice: they explain the answer,
 * or add doubt to it.
 * show is false when there is already a warning and most of these cases were harmless, because
 * a row of harmless spots under "see a doctor" would read as reassurance. silent: for the same
 * reason, nothing at all is said when those cases also agree with a harmless answer.
 */
export function compare(result, data, risk, level) {
  const ids = nearest(result.place.at, data);
  const same = ids.filter((i) => RISK_OF_TYPE[data.cases[i].type] === risk).length;
  const harmless = ids.filter((i) => RISK_OF_TYPE[data.cases[i].type] === "benign").length;
  const most = same > data.k / 2;
  const show = level === "routine" || harmless <= data.k / 2;
  return { ids, same, most, record: trackRecord(data, most), show, silent: !show && most };
}

/** What the model said about a known case: its risk group, or null where it would give no answer. */
export const saidOf = (c, { threshold }) =>
  (c.score >= (c.said === "benign" ? Math.max(threshold, HARMLESS_BAR) : threshold) ? c.said : null);
export const gotWrong = (c, data) => saidOf(c, data) !== null && c.said !== RISK_OF_TYPE[c.type];

let loading;
export const loadCases = () => (loading ??= import("../data/cases.json").then((m) => m.default, (e) => {
  loading = undefined; // try again next time
  throw e;
}));

/** CSS for one small photo cut from the sheet, at any size. */
export function cutOut(i, { columns, cases }, sheet) {
  const rows = Math.ceil(cases.length / columns);
  return {
    backgroundImage: `url(${sheet})`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${((i % columns) / (columns - 1)) * 100}% ${(Math.floor(i / columns) / (rows - 1)) * 100}%`,
  };
}
