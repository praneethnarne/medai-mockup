// The safety rules: advice may be raised, never lowered. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../src/lib/engine/decide.js";
import { CONDITIONS } from "../src/data/conditions.js";
import { RISK_OF_TYPE, SYMPTOMS, careLevel, riskOverridesType, titleOf } from "../src/lib/triage.js";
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

test("a photo that isn't skin gets no answer, until the person says it is", () => {
  const probs = at({ mel: 0.95, nv: 0.05 });
  for (const extra of [{ skin: -0.1 }, { detail: 1 }]) assert.equal(decide(probs, meta, 0, extra).status, "not_skin");
  assert.equal(decide(probs, meta, 0, { skin: 0, detail: 40 }).status, "answer");
  const r = { ...result({ mel: 0.95, nv: 0.05 }), status: "not_skin" };
  assert.equal(titleOf(r), "Doesn't look like skin");
  assert.notEqual(careLevel(r), "routine");
  assert.equal(careLevel({ ...r, skinConfirmed: true }), "urgent");
  assert.equal(careLevel({ ...result({ nv: 1 }), status: "not_skin", skinConfirmed: true }), "prompt");
  const weak = { ...result({ nv: 0.6, mel: 0.4 }), status: "not_skin", skinConfirmed: true };
  assert.equal(careLevel(weak), "prompt");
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
