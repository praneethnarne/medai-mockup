// The model must prove itself on a known picture before it may answer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { agrees, pictureFor } from "../src/lib/engine/selfCheck.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const models = ["pad_ft_effb0_phoneaug", "ham_effb0_colab"].map((m) => read(`../public/models/${m}.json`));
const known = read("../src/data/selfcheck.json");

test("every model on the site has a known answer", () => {
  for (const m of models) {
    const { probs } = known.models[m.version] ?? assert.fail(`${m.run} ${m.version}: run tools/selfcheck.py`);
    assert.equal(probs.length, m.classes.length);
    assert.ok(Math.abs(probs.reduce((a, b) => a + b) - 1) < 1e-3);
    assert.equal(pictureFor(m.version, m.imageSize).length, m.imageSize ** 2 * 3);
  }
});

test("right scores pass; wrong, missing or broken ones don't", () => {
  const { version } = models[0];
  const right = known.models[version].probs;
  assert.equal(agrees(right, version), true);
  assert.equal(agrees(right.map((p) => p + 0.005), version), true); // rounding differs a little between browsers
  assert.equal(agrees(right.map((p, i) => (i ? p : p - 0.02)), version), false);
  assert.equal(agrees(right.map(() => NaN), version), false);
  assert.equal(agrees(right.slice(1), version), false);
  assert.equal(agrees([...right].reverse(), version), false);
});

test("a version nobody has checked has no picture, so results say it wasn't checked", () => {
  assert.equal(pictureFor("000000000000", 224), null);
});
