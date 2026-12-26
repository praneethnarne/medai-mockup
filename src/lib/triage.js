// Turning a result into one level of care. One rule runs through it: when two signals disagree,
// the more cautious one wins, and nothing here can lower the level.

import { CONDITIONS } from "../data/conditions.js";
import { GROUPS } from "../data/groups.js";

const ORDER = ["routine", "prompt", "urgent"];
const worse = (a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a);

export const RISK_OF_TYPE = {
  mel: "malignant",
  bcc: "malignant",
  scc: "malignant",
  akiec: "indeterminate",
  bkl: "benign",
  nv: "benign",
  df: "benign",
  vasc: "benign",
};

// What a patient would be asked at an appointment. The first four are the warning signs every
// care card already lists; a yes to any of them means a doctor should look, whatever the photo says.
export const SYMPTOMS = [
  { key: "grew", label: "Growing", warning: true },
  { key: "changed", label: "Changing shape or colour", warning: true },
  { key: "bleed", label: "Bleeding or not healing", warning: true },
  { key: "hurt", label: "Painful", warning: true },
  { key: "itch", label: "Itchy", warning: false },
  { key: "raised", label: "Raised", warning: false },
];

export const warningSigns = (symptoms) =>
  SYMPTOMS.filter((s) => s.warning && symptoms?.[s.key]).map((s) => s.label);

/** Older saved results and simulated ones may lack `status`. */
export const statusOf = (r) => {
  if (r.status === "blank" && r.shownAnyway) return afterConfirm(r); // the person knows better
  return r.status ?? (r.lowConfidence ? "unsure" : "answer");
};

const afterConfirm = (r) =>
  r.triage && Math.max(...Object.values(r.triage)) >= r.threshold ? "answer" : "unsure";

export const isGroupAnswer = (r) =>
  statusOf(r) === "answer" && Boolean(r.kind) && r.kind.top !== "spot_growth";

/** The risk group with the highest combined score, or null if the result has no such scores. */
export function topRisk(result) {
  if (!result.triage) return null;
  return Object.entries(result.triage).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/**
 * The likeliest single type can be harmless while the cancer types together outweigh it
 * (nevus 35%, three cancers 22% each). Then the risk group is the answer, not the type.
 */
export function riskOverridesType(result) {
  const risk = topRisk(result);
  const typeRisk = RISK_OF_TYPE[result.predicted];
  if (statusOf(result) !== "answer" || !risk || !typeRisk) return null;
  const rank = ["benign", "indeterminate", "malignant"];
  return rank.indexOf(risk) > rank.indexOf(typeRisk) ? risk : null;
}

/** The risk group of the answer as shown: the type's own, or the higher one that overrides it. */
export const answerRisk = (result) => riskOverridesType(result) ?? RISK_OF_TYPE[result.predicted];

/** The photo itself is in doubt, so a harmless answer from it can't be relied on. */
export const doubted = (r) => Boolean(r.doubtSkin || r.shownAnyway || r.looksLike);

/** routine | prompt | urgent */
export function careLevel(result) {
  let level;
  if (isGroupAnswer(result)) level = GROUPS[result.kind.top]?.triage ?? "prompt";
  else if (statusOf(result) !== "answer") level = "prompt"; // no answer is never reassurance
  else {
    level = CONDITIONS[result.predicted]?.triage ?? "prompt";
    if (riskOverridesType(result)) level = worse(level, "prompt");
  }
  if (doubted(result)) level = worse(level, "prompt");
  // Checked again with the other setting: a milder second answer never cancels the first one's advice.
  if (["prompt", "urgent"].includes(result.firstLevel)) level = worse(level, result.firstLevel);
  return warningSigns(result.symptoms).length ? worse(level, "prompt") : level;
}

/**
 * Advice for a spot photographed more than once (scans newest first). A milder answer to a newer
 * photo never cancels an earlier warning: the model can't tell whether a spot has improved.
 * An earlier photo it couldn't judge is different: a better photo settles that.
 * @returns {{ level: "routine" | "prompt" | "urgent", from: object } | null} from: the scan that decided
 */
export function spotCare(scans) {
  const usable = scans.filter((s) => statusOf(s) !== "blank");
  if (!usable.length) return null;
  return usable.slice(1).filter((s) => statusOf(s) === "answer").reduce(
    (best, s) => (worse(best.level, careLevel(s)) === best.level ? best : { level: careLevel(s), from: s }),
    { level: careLevel(usable[0]), from: usable[0] },
  );
}

/** Short name for lists and headings. */
export function titleOf(result) {
  const status = statusOf(result);
  if (status === "blank") return "Nothing to see in this photo";
  if (status === "unfamiliar") return "Photo not recognised";
  if (isGroupAnswer(result)) return GROUPS[result.kind.top]?.name ?? result.kind.top;
  if (status === "unsure") return "Not sure, see a doctor";
  const risk = riskOverridesType(result);
  if (risk === "malignant") return "Possible skin cancer";
  if (risk === "indeterminate") return "Possible pre-cancer";
  return CONDITIONS[result.predicted]?.name ?? "Unknown";
}
