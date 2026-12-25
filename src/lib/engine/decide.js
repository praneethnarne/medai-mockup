// The model's scores -> the app's answer. Mirrors predict() in medai backend/src/demo/inference.py.

/** Add up the type probabilities inside each risk group. */
export function riskGroups(probs, groups) {
  const out = { benign: 0, indeterminate: 0, malignant: 0 };
  probs.forEach((p, i) => {
    out[groups[i]] += p;
  });
  return out;
}

/**
 * answer      the top risk group clears the calibrated threshold
 * unsure      it does not
 * unfamiliar  the photo sits far from everything in training AND no type reaches 50%
 * blank       the picture has nothing in it (the model alone answers even a blank wall)
 *
 * doubtSkin is a caution shown beside the result, never a refusal: the skin check wrongly doubts
 * dark skin more often than light (medai, *__skin_gate_by_tone.json).
 *
 * MIN_DETAIL is the spread of grey levels: the flattest of 800 PAD-UFES-20 photos scores
 * 6.9, and of 1,824 SCIN and Fitzpatrick17k photos 7.2 (darkest skin tones: 15.6). See medai
 * results/eval/grey_spread_by_tone.json.
 */
export const MIN_DETAIL = 4;

export function decide(probs, meta, oodScore, { skin = 0, detail = Infinity } = {}) {
  const triage = riskGroups(probs, meta.triage);
  let top = 0;
  probs.forEach((p, i) => {
    if (p > probs[top]) top = i;
  });
  const alien = meta.oodThreshold != null && oodScore > meta.oodThreshold;
  let status = Math.max(...Object.values(triage)) >= meta.threshold ? "answer" : "unsure";
  if (alien && probs[top] < 0.5) status = "unfamiliar";
  if (detail < MIN_DETAIL) status = "blank";
  return { status, top, triage, doubtSkin: skin < 0 };
}
