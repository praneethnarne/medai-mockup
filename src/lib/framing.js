import { photoQuality } from "./engine/image.js";

// The spot covers a median 27% of the PAD-UFES-20 test photos (medai results/eval/
// seg_effb0__pad_ufes_20_test__mask_stats.json): a ring 58% as wide as the picture. Too close is
// worse than too far: the middle 40% of a photo gives 68% accuracy, the whole photo 84%, and a view
// 1.3 times wider 83% (validation photos, medai PR 81).
export const RING = 0.58;

const HINTS = {
  bright: "Too bright. Move out of direct light.",
  blurry: "Blurry. Hold still, or move back a little.",
  far: "Too far away. Move closer, until the spot fills the small ring.",
  near: "Too close. Move back, until the spot fits the small ring.",
  skin: "Point the camera at the skin, with the spot in the small ring.",
};

/** No model to look at frames: only light and focus count. */
export const NO_VIEW = { distance: null, skin: true, none: true };

/**
 * What to tell someone aiming the camera, from one frame (RGBA bytes). seen: what the model made of a
 * recent frame, null while it hasn't answered, NO_VIEW if it won't. light: "off" when this phone's lamp could be switched on.
 * ok: the photo may be taken. advice: it could still be better. Darkness alone, "too far" and the skin check only
 * advise, because they are wrong more often on dark skin. The dark limit would hold back 13.7% of phone photos of
 * skin types V-VI and 3.7% of types I-II (medai results/eval/dark_limit_by_tone.json). Of the photos called too far,
 * 38.0% and 21.6% still are when seen from nearer (far_check_by_tone.json), so moving closer doesn't always help.
 */
export function frameHint(rgba, width, height, { seen = NO_VIEW, light = null } = {}) {
  const { issues } = photoQuality(rgba, width, height);
  const lamp = light === "off" ? "Turn the light on." : "Find more light.";
  const dark = issues.includes("dark");
  if (issues.includes("bright")) return { ok: false, text: HINTS.bright };
  if (issues.includes("blurry")) return { ok: false, text: dark ? `Too dark to see it sharply. ${lamp}` : HINTS.blurry }; // darkness blurs
  if (!seen) return { ok: false, text: "Checking the distance. Keep the spot in the small ring." };
  if (seen.distance) return seen.distance === "far" ? { ok: true, advice: true, text: HINTS.far } : { ok: false, text: HINTS[seen.distance] };
  if (dark) return { ok: true, advice: true, text: `It looks dark. ${lamp}` };
  if (!seen.skin) return { ok: true, advice: true, text: HINTS.skin };
  return { ok: true, text: seen.none ? "Light and focus look fine. Fit the spot in the small ring." : "Good. Hold still and take the photo." };
}

const KEPT = 0.58; // of the camera's shorter side: phones can't focus from so near that a small spot fills more
const ENOUGH = 448; // pixels a kept photo needs, twice what the model sees
const ON_SCREEN = 0.86; // of the view's width, so that a little of what is round the circle still shows

/**
 * The photo is what the circle on the screen holds, cut to the square round it. From a width x height camera picture:
 * side, x, y: the part that is kept. zoom: how much the view magnifies the picture's centred square.
 * circle: the circle's width as a share of the view.
 */
export function framing(width, height) {
  const whole = Math.min(width, height);
  const side = Math.min(whole, Math.max(Math.round(whole * KEPT), ENOUGH));
  const shown = Math.min(whole, side / ON_SCREEN);
  return { side, x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), zoom: whole / shown, circle: side / shown };
}
