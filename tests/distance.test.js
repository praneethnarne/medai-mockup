import assert from "node:assert/strict";
import { test } from "node:test";
import learned from "../src/data/distance.json" with { type: "json" };
import meta from "../public/models/pad_ft_effb0_phoneaug.json" with { type: "json" };
import { distanceInput, distanceOf, middleOf } from "../src/lib/engine/distance.js";
import { frameHint } from "../src/lib/framing.js";
import { careLevel, middleDisagrees, statusOf } from "../src/lib/triage.js";

test("the distance prompts belong to the model on the site", () => assert.equal(learned.model, meta.version));

test("their input is the attention maps on a 7 x 7 grid, then the scores", () => {
  const size = 224;
  const cams = Float32Array.from({ length: 8 * size * size }, (_, i) => i);
  const x = distanceInput({ cams: { data: cams }, probs: { data: [1, 2, 3, 4, 5, 6, 7, 8] }, skin: { data: [9] }, ood: { data: [2000] } }, size);
  assert.equal(x.length, learned.far.weights.length);
  assert.equal(x[0], 16 * size + 16); // the middle of the first cell, as in run.py
  assert.equal(x[8], 48 * size + 48);
  assert.deepEqual(x.slice(-10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 2]);
});

test("too far, too close, fine, and another model", () => {
  const push = (p, k) => p.weights.map((w) => k * w);
  assert.equal(distanceOf(push(learned.far, 1e6), meta.version), "far");
  assert.equal(distanceOf(push(learned.near, 1e6).map((v, i) => v - 1e6 * learned.far.weights[i]), meta.version), "near");
  assert.equal(distanceOf(push(learned.far, 1e6), "another"), null);
});

test("the middle is cut from the middle", () => {
  const rgba = Uint8ClampedArray.from({ length: 10 * 6 * 4 }, (_, i) => i >> 2);
  const m = middleOf(rgba, 10, 6, 1 / 3);
  assert.equal(m.side, 2);
  assert.deepEqual([0, 4, 8, 12].map((i) => m.rgba[i]), [24, 25, 34, 35]);
});

const harmless = { status: "answer", predicted: "nv", threshold: 0.64, triage: { benign: 0.95, indeterminate: 0.02, malignant: 0.03 } };
test("harmless must also hold for the middle of the photo", () => {
  assert.equal(careLevel({ ...harmless, middleRisk: 0.2 }), "routine");
  assert.equal(careLevel(harmless), "routine"); // older results never had the second look
  assert.equal(statusOf({ ...harmless, middleRisk: 0.7 }), "unsure");
  assert.equal(careLevel({ ...harmless, middleRisk: 0.7 }), "prompt");
});
test("the second look never lowers the advice", () => {
  const urgent = { ...harmless, predicted: "mel", triage: { benign: 0.1, indeterminate: 0.1, malignant: 0.8 } };
  for (const middleRisk of [0, 0.5, 1]) assert.equal(careLevel({ ...urgent, middleRisk }), careLevel(urgent));
  assert.equal(middleDisagrees({ ...harmless, predicted: "mel", middleRisk: 1 }), false);
});

const S = 224;
const fine = Uint8ClampedArray.from({ length: S * S * 4 }, (_, i) => (i % 4 === 3 ? 255 : (((i >> 4) + Math.floor((i >> 2) / S / 4)) % 2 ? 180 : 100)));
const dark = fine.map((v, i) => (i % 4 === 3 ? 255 : v / 4));
test("the camera waits for focus, but only advises where it is wrong more often on dark skin", () => {
  const say = (frame, more) => frameHint(frame, S, S, more);
  assert.match(say(dark, { light: "off" }).text, /Turn the light on/);
  assert.equal(say(dark, { light: "off" }).ok, true); // darkness alone may be dark skin, so it never locks the shutter
  assert.match(say(dark, { seen: { distance: "far", skin: true } }).text, /closer/); // and doesn't hide what does
  assert.match(say(fine, { seen: { distance: "far", skin: true } }).text, /closer/);
  const far = say(fine, { seen: { distance: "far", skin: true } });
  assert.deepEqual([far.ok, far.advice], [true, true]); // wrong more often on dark skin, so it doesn't lock either
  assert.equal(say(fine, { seen: { distance: "near", skin: true } }).ok, false);
  assert.match(say(fine, { seen: { distance: "near", skin: true } }).text, /back/);
  assert.equal(say(fine, { seen: { distance: null, skin: false } }).ok, true);
  assert.equal(say(fine, { seen: { distance: null, skin: true } }).ok, true);
  assert.equal(say(fine, { seen: null }).ok, false); // the model is still looking
  assert.equal(say(fine).ok, true); // no model to look
});
