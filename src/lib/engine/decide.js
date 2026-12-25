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
 */
export function decide(probs, meta, oodScore) {
  const triage = riskGroups(probs, meta.triage);
  let top = 0;
  probs.forEach((p, i) => {
    if (p > probs[top]) top = i;
  });
  const alien = meta.oodThreshold != null && oodScore > meta.oodThreshold;
  let status = Math.max(...Object.values(triage)) >= meta.threshold ? "answer" : "unsure";
  if (alien && probs[top] < 0.5) status = "unfamiliar";
  return { status, top, triage };
}
