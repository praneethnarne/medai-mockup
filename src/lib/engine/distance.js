// Is the camera at a good distance? Judged from the phone model's own view of a frame: its attention
// maps, scores and two checks. Learned and measured by tools/distance/run.py, see result.json there.
import learned from "../../data/distance.json" with { type: "json" };

const CELLS = 7;

/** The 403 numbers the two prompts are made from, in the order run.py uses. */
export function distanceInput(out, size) {
  const cell = size / CELLS;
  const maps = out.cams.data.length / (size * size);
  const x = [];
  for (let m = 0; m < maps; m += 1)
    for (let r = 0; r < CELLS; r += 1)
      for (let c = 0; c < CELLS; c += 1) x.push(out.cams.data[m * size * size + (r * cell + cell / 2) * size + c * cell + cell / 2]);
  return [...x, ...out.probs.data, out.skin.data[0], out.ood.data[0] / 1000];
}

/** "far", "near", or null when the distance looks fine or this model has no such check. */
export function distanceOf(x, version) {
  if (version !== learned.model) return null;
  const score = ({ weights, bias }) => weights.reduce((sum, w, i) => sum + w * x[i], bias);
  if (score(learned.far) > 0) return "far"; // first: from too far away cancers look harmless
  return score(learned.near) > 0 ? "near" : null;
}

/**
 * The middle of a picture, as its own picture. A "harmless" must also hold there: from further away
 * the model overlooks cancers, and this is the same photo taken from nearer.
 */
export function middleOf(rgba, width, height, share = learned.middle) {
  const side = Math.round(Math.min(width, height) * share);
  const x = Math.round((width - side) / 2);
  const y = Math.round((height - side) / 2);
  const out = new Uint8ClampedArray(side * side * 4);
  for (let r = 0; r < side; r += 1) out.set(rgba.subarray(((y + r) * width + x) * 4, ((y + r) * width + x + side) * 4), r * side * 4);
  return { rgba: out, side };
}
