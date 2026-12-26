// Before a model may answer, it scores a known picture on this device. A browser or phone that
// calculates wrongly would otherwise give confident wrong answers. The right scores come from the
// same model file run in Python (tools/selfcheck.py), not from a browser.
import known from "../../data/selfcheck.json" with { type: "json" };

export const FAILED = "The model gives wrong scores on this device, so it won't be used here. Try another browser or phone.";

/** Pictures both languages can make exactly, as a value for each x, y and colour. */
const PICTURES = {
  busy: (x, y, c) => (x * 7 + y * 13 + c * 31 + ((x * y) >> 3)) & 255,
  spot: (x, y, c) => ((x - 112) ** 2 + (y - 112) ** 2 < 2500 ? 70 + c * 10 + ((x * 7 + y * 13) & 31) : 180 - c * 25 + ((x * 5 + y * 3) & 15)),
};

/** The picture this model version is checked with, as RGB bytes row by row. Null for a version with no known answer. */
export function pictureFor(version, size, answers = known) {
  const value = PICTURES[answers.models[version]?.picture];
  if (!value) return null;
  const out = new Uint8Array(size * size * 3);
  for (let y = 0, i = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) for (let c = 0; c < 3; c += 1, i += 1) out[i] = value(x, y, c);
  return out;
}

export function agrees(probs, version, answers = known) {
  const right = answers.models[version].probs;
  return probs.length === right.length && right.every((p, i) => Math.abs(p - probs[i]) <= answers.tolerance);
}
