import { photoQuality } from "./engine/image.js";

// The spot covers a median 27% of the PAD-UFES-20 test photos (medai results/eval/
// seg_effb0__pad_ufes_20_test__mask_stats.json): a circle 58% as wide as the picture. Closer is
// worse: keeping only the middle 40% of a photo drops accuracy from 84% to 68% (validation photos).
export const CIRCLE = 0.58;

const HINTS = {
  dark: "Too dark. Find more light.",
  bright: "Too bright. Move out of direct light.",
  blurry: "Blurry. Hold still, or move back a little.",
};

/** What to tell someone aiming the camera, from one frame (RGBA bytes). ok: nothing to fix. */
export function frameHint(rgba, width, height) {
  const { issues } = photoQuality(rgba, width, height);
  const first = ["dark", "bright", "blurry"].find((k) => issues.includes(k)); // light first: it causes blur
  return first ? { ok: false, text: HINTS[first] } : { ok: true, text: "Good. Keep the spot inside the circle." };
}

/** The centred square of a width x height picture. */
export const centreSquare = (width, height) => {
  const side = Math.min(width, height);
  return { side, x: (width - side) / 2, y: (height - side) / 2 };
};
