import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { titleFor } from "../src/lib/pageTitle.js";

test("every page has a title of its own", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const paths = [...app.matchAll(/path="(\/[^"]*)"/g)].map((m) => m[1]);
  const titles = paths.map(titleFor);
  assert.ok(paths.length > 8);
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(!titles.includes(titleFor("/nothing-here")));
  assert.equal(titleFor("/constructor"), titleFor("/nothing-here"));
});
