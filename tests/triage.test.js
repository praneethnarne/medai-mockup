// The safety rules: advice may be raised, never lowered. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../src/lib/engine/decide.js";
import { CONDITIONS } from "../src/data/conditions.js";
import evaluation from "../src/data/evaluation.json" with { type: "json" };
import { HARMLESS_BAR, RISK_OF_TYPE, SYMPTOMS, barFor, careLevel, riskOverridesType, spotCare, statusOf, titleOf } from "../src/lib/triage.js";
import meta from "../public/models/pad_ft_effb0_phoneaug.json" with { type: "json" };

const at = (scores) => meta.classes.map((c) => scores[c] ?? 0);
const result = (scores, extra = {}) => {
  const probs = at(scores);
  const { status, top, triage } = decide(probs, meta, 0);
  return { status, predicted: meta.classes[top], confidence: probs[top], triage, threshold: meta.threshold, ...extra };
};
const ORDER = ["routine", "prompt", "urgent"];

test("the site's risk groups match the model's", () => {
  meta.classes.forEach((c, i) => assert.equal(RISK_OF_TYPE[c], meta.triage[i]));
});

test("a clear mole is routine", () => {
  const r = result({ nv: 0.95, mel: 0.05 });
  assert.equal(r.status, "answer");
  assert.equal(careLevel(r), "routine");
});

test("cancer split across types outranks a harmless single type", () => {
  const r = result({ nv: 0.34, mel: 0.2, bcc: 0.23, scc: 0.23 });
  assert.equal(r.status, "answer");
  assert.equal(r.predicted, "nv");
  assert.equal(riskOverridesType(r), "malignant");
  assert.equal(titleOf(r), "Possible skin cancer");
  assert.notEqual(careLevel(r), "routine");
});

test("no answer is never routine", () => {
  assert.equal(careLevel(result({ nv: 0.6, mel: 0.4 })), "prompt");
  assert.equal(careLevel({ status: "unfamiliar", predicted: "nv" }), "prompt");
});

test("unfamiliar needs both an alien photo and no type above half", () => {
  const far = meta.oodThreshold + 1;
  assert.equal(decide(at({ nv: 0.45, bkl: 0.45, mel: 0.1 }), meta, far).status, "unfamiliar");
  assert.equal(decide(at({ nv: 0.9, mel: 0.1 }), meta, far).status, "answer");
});

test("a blank photo gets no answer unless the person asks for it", () => {
  const probs = at({ mel: 0.95, nv: 0.05 });
  assert.equal(decide(probs, meta, 0, { detail: 1 }).status, "blank");
  assert.equal(decide(probs, meta, 0, { detail: 40 }).status, "answer");
  const blank = { ...result({ nv: 1 }), status: "blank" };
  assert.notEqual(careLevel(blank), "routine");
  assert.equal(careLevel({ ...blank, shownAnyway: true }), "prompt");
  assert.equal(careLevel({ ...result({ mel: 0.95, nv: 0.05 }), status: "blank", shownAnyway: true }), "urgent");
});

test("doubting that a photo is skin never hides the result, and never lowers the advice", () => {
  const d = decide(at({ mel: 0.95, nv: 0.05 }), meta, 0, { skin: -5 });
  assert.equal(d.doubtSkin, true);
  assert.equal(d.status, "answer");
  for (const type of Object.keys(CONDITIONS)) {
    const plain = careLevel(result({ [type]: 1 }));
    for (const doubt of [{ doubtSkin: true }, { looksLike: "clinic" }, { looksLike: "phone" }]) {
      const doubtful = careLevel(result({ [type]: 1 }, doubt));
      assert.notEqual(doubtful, "routine");
      assert.ok(ORDER.indexOf(doubtful) >= ORDER.indexOf(plain), type);
    }
  }
});

test("reported symptoms only ever raise the advice", () => {
  for (const type of Object.keys(CONDITIONS)) {
    const plain = result({ [type]: 1 });
    for (const { key, warning } of SYMPTOMS) {
      const told = careLevel({ ...plain, symptoms: { [key]: true } });
      assert.ok(ORDER.indexOf(told) >= ORDER.indexOf(careLevel(plain)), `${type} + ${key}`);
      if (warning) assert.notEqual(told, "routine", `${type} + ${key}`);
    }
  }
});

test("care advice names no drugs or doses", () => {
  const text = JSON.stringify(CONDITIONS).toLowerCase();
  for (const word of ["fluorouracil", "imiquimod", "hydrocortisone", "ibuprofen", "paracetamol", " mg", "tablet"])
    assert.ok(!text.includes(word), word);
});

test("checking again with the other setting never lowers the advice", () => {
  const mole = result({ nv: 0.95, mel: 0.05 });
  assert.equal(careLevel({ ...mole, firstLevel: "urgent" }), "urgent");
  assert.equal(careLevel({ ...mole, firstLevel: "prompt" }), "prompt");
  assert.equal(careLevel({ ...mole, firstLevel: "routine" }), "routine");
  assert.equal(careLevel({ ...result({ mel: 0.95, nv: 0.05 }), firstLevel: "routine" }), "urgent");
  assert.equal(careLevel({ ...mole, firstLevel: "nonsense" }), "routine"); // from an edited saved copy
});

test("the bar for harmless is the one that was measured", () => {
  assert.equal(HARMLESS_BAR, evaluation.harmlessBar.bar);
});

test("only a weak harmless answer is withheld", () => { // the rows of medai's test_harmless_bar.py
  const said = (scores) => statusOf(result(scores));
  assert.equal(said({ nv: 0.96, mel: 0.04 }), "answer");
  assert.equal(said({ nv: 0.94, mel: 0.06 }), "unsure");
  assert.equal(said({ nv: 0.7, mel: 0.3 }), "unsure");
  assert.equal(said({ bkl: 0.1, akiec: 0.2, mel: 0.7 }), "answer"); // cancer at the same score is still said
  assert.equal(said({ nv: 0.5, mel: 0.5 }), "unsure");
  // harmless as a group, but the likeliest type is a cancer: left as it was, and never routine
  const mixed = result({ nv: 0.33, bkl: 0.33, mel: 0.34 });
  assert.equal(statusOf(mixed), "answer");
  assert.notEqual(careLevel(mixed), "routine");
  for (const type of ["mel", "bcc", "scc", "akiec"]) assert.notEqual(careLevel(result({ nv: 0.33, bkl: 0.33, [type]: 0.34 })), "routine", type);
});

test("the stricter rule reaches scans saved before it, and photos shown anyway", () => {
  const saved = { status: "answer", predicted: "nv", threshold: 0.64, triage: { benign: 0.72, indeterminate: 0.08, malignant: 0.2 } };
  for (const r of [saved, { ...saved, status: undefined }, { ...saved, status: "blank", shownAnyway: true }]) {
    assert.equal(statusOf(r), "unsure");
    assert.equal(careLevel(r), "prompt");
    assert.equal(titleOf(r), "Not sure, see a doctor");
  }
  assert.equal(statusOf({ ...saved, status: "unfamiliar" }), "unfamiliar");
});

test("the clinic model keeps its own threshold", () => {
  const r = { status: "answer", source: "dermatoscope", predicted: "nv", threshold: 0.79, triage: { benign: 0.795, indeterminate: 0, malignant: 0.205 } };
  assert.equal(barFor(r), 0.79);
  assert.equal(statusOf(r), "answer");
});

test("the stricter rule never lowers the advice, for one photo or for a spot", () => {
  const old = (r) => careLevel({ ...r, source: "dermatoscope" }); // the same result without the rule
  const clear = result({ nv: 0.99, mel: 0.01 });
  for (const a of Object.keys(CONDITIONS))
    for (const b of Object.keys(CONDITIONS))
      for (let p = 0.5; p <= 1; p += 0.02)
        for (const extra of [{}, { symptoms: { bleed: true } }, { doubtSkin: true }, { firstLevel: "urgent" }]) {
          const r = result({ [b]: 1 - p, [a]: p }, extra);
          if (a === b) continue;
          assert.ok(ORDER.indexOf(careLevel(r)) >= ORDER.indexOf(old(r)), `${a} ${b} ${p}`);
          const spot = (x) => ORDER.indexOf(spotCare([clear, x]).level);
          assert.ok(spot(r) >= spot({ ...r, source: "dermatoscope" }), `spot ${a} ${b} ${p}`);
        }
});

test("a reported warning sign outlasts a milder newer photo, whatever became of the earlier one", () => {
  const clear = result({ nv: 0.99, mel: 0.01 });
  const weak = result({ nv: 0.6, mel: 0.4 });
  const bleeds = { symptoms: { bleed: true } };
  for (const earlier of [clear, weak, { ...weak, status: undefined, lowConfidence: true }, { ...clear, status: "blank" }, { ...clear, status: "unfamiliar" }]) {
    const care = spotCare([clear, { ...earlier, ...bleeds }]);
    assert.equal(care.level, "prompt", earlier.status);
    assert.equal(care.from.symptoms.bleed, true);
  }
  assert.equal(spotCare([clear, weak]).level, "routine"); // a better photo still settles one it couldn't judge
  assert.equal(spotCare([clear, { ...weak, symptoms: { itch: true } }]).level, "routine");
  assert.equal(spotCare([{ ...clear, status: "blank" }]), null);
});
