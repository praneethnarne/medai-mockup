import assert from "node:assert/strict";
import { test } from "node:test";
import { comparable, compare, gotWrong, nearest, onMap, saidOf, trackRecord } from "../src/lib/cases.js";
import { CONDITIONS } from "../src/data/conditions.js";
import data from "../src/data/cases.json" with { type: "json" };
import phone from "../public/models/pad_ft_effb0_phoneaug.json" with { type: "json" };

const small = {
  model: "m", dims: 2, k: 3,
  byAgreement: [{ agree: 0, n: 2, right: 0 }, { agree: 1, n: 2, right: 1 }, { agree: 2, n: 4, right: 3 }, { agree: 3, n: 6, right: 6 }],
  cases: [["mel", [1, 0]], ["nv", [0.9, 0.1]], ["nv", [0.8, 0.3]], ["bcc", [0, 1]], ["bcc", [0.1, 1]]].map(([type, near]) => ({ type, near })),
};
const at = (x, y) => ({ place: { model: "m", at: [x, y, 0, 0, 0] } });

test("the closest cases are by direction, nearest first", () => {
  assert.deepEqual(nearest([5, 0, 0, 0, 0], small), [0, 1, 2]);
  assert.deepEqual(nearest([0, 0.1, 0, 0, 0], small), [3, 4, 2]);
});

test("every known case is closest to itself", () => {
  data.cases.forEach((c, i) => assert.equal(nearest([...c.near, ...c.at], data)[0], i));
});

test("the cases belong to the model file on the site, and every type has a name", () => {
  assert.equal(data.model, phone.version);
  for (const c of data.cases) {
    assert.equal(c.near.length, data.dims);
    assert.equal(c.at.length, 3);
    assert.ok(CONDITIONS[c.type].name);
  }
});

test("harmless look-alikes are never shown under a warning", () => {
  const seen = compare(at(1, 0), small, "malignant", "urgent");
  assert.deepEqual([seen.same, seen.most, seen.show], [1, false, false]);
  assert.equal(compare(at(1, 0), small, "benign", "routine").show, true);
  assert.equal(compare(at(0, 1), small, "malignant", "prompt").show, true);
  assert.equal(compare(at(0, 1), small, "benign", "routine").show, true); // cancers under "harmless" are
});

test("a warning is never followed by a sentence that agrees with a harmless answer", () => {
  assert.equal(compare(at(1, 0), small, "benign", "prompt").silent, true);
  assert.equal(compare(at(1, 0), small, "benign", "routine").silent, false);
  assert.equal(compare(at(1, 0), small, "malignant", "urgent").silent, false); // doubt is still said
});

test("a known case below the threshold counts as no answer, not a wrong one", () => {
  const rule = { threshold: 0.6 };
  assert.equal(saidOf({ said: "malignant", score: 0.59 }, rule), null);
  assert.equal(gotWrong({ type: "nv", said: "malignant", score: 0.59 }, rule), false);
  assert.equal(gotWrong({ type: "nv", said: "malignant", score: 0.6 }, rule), true);
  // "harmless" needs more, here as on a visitor's own photo
  assert.equal(saidOf({ said: "benign", score: 0.94 }, rule), null);
  assert.equal(gotWrong({ type: "mel", said: "benign", score: 0.94 }, rule), false);
  assert.equal(gotWrong({ type: "mel", said: "benign", score: 0.95 }, rule), true);
  assert.equal(gotWrong({ type: "nv", said: "benign", score: 0.96 }, rule), false);
  assert.equal(data.threshold, phone.threshold);
});

test("how often it was right, by whether most cases agreed", () => {
  assert.deepEqual(trackRecord(small, true), { right: 9, n: 10 });
  assert.deepEqual(trackRecord(small, false), { right: 1, n: 4 });
});

test("results from another model file, or without a place, are not compared", () => {
  assert.equal(comparable({ place: { model: "old", at: [1, 0, 0, 0, 0] } }, small), false);
  assert.equal(comparable({}, small), false);
  assert.equal(comparable({ place: { model: "m", at: [1] } }, small), false);
  assert.equal(comparable({ place: { model: "m", at: "12345" } }, small), false);
  assert.equal(comparable(at(1, 0), small), true);
});

test("a photo far off the map is drawn at its edge", () => {
  assert.deepEqual(onMap([0, 0, 3, 0, 0], small), [1.5, 0, 0]);
  assert.deepEqual(onMap([0, 0, 0.3, 0, 0], small), [0.3, 0, 0]);
});
