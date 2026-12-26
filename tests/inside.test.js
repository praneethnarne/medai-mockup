import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { RISK_OF_TYPE } from "../src/lib/triage.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const inside = json("../src/data/inside.json");

test("the inside pictures come from the model the site runs", () => {
  assert.equal(inside.model, json("../public/models/pad_ft_effb0_phoneaug.json").version);
});

test("the inside page and the front page give each example the same answer", () => {
  for (const [name, example] of Object.entries(json("../src/data/examples.json"))) {
    const { predicted, scores } = inside.photos[name];
    assert.equal(predicted, example.predicted);
    for (const [risk, value] of Object.entries(example.triage)) {
      const sum = Object.entries(scores).reduce((t, [type, v]) => t + (RISK_OF_TYPE[type] === risk ? v : 0), 0);
      assert.ok(Math.abs(sum - value) < 0.01, `${name} ${risk}: ${sum} and ${value}`);
    }
    assert.ok(existsSync(new URL(`../public/samples/${name}_inside.webp`, import.meta.url)));
  }
});
