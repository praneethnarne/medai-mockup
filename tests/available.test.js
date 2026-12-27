// Made-up results are allowed only when the site itself says it has no model.
import assert from "node:assert/strict";
import { test } from "node:test";
import { modelHere } from "../src/lib/engine/available.js";

const json = () => new Response("{}", { headers: { "content-type": "application/json" } });
const model = () => new Response(null, { headers: { "content-type": "application/octet-stream" } });
const page = () => new Response("<html>", { headers: { "content-type": "text/html" } });
const missing = () => new Response("", { status: 404 });
const broken = () => new Response("", { status: 503 });
const dropped = () => { throw new TypeError("offline"); };

for (const [name, meta, onnx, want] of [
  ["both files there", json, model, "yes"],
  ["fresh clone: description only", json, missing, "no"],
  ["fresh clone on a host that answers with the home page", json, page, "no"],
  ["no files at all", page, page, "no"],
  ["connection dropped", dropped, dropped, "unknown"],
  ["connection dropped halfway", json, dropped, "unknown"],
  ["server trouble", broken, broken, "unknown"],
  ["server trouble halfway", json, broken, "unknown"],
  ["host that refuses to say", json, () => new Response("", { status: 405 }), "unknown"],
  ["too many requests", () => new Response("", { status: 429 }), model, "unknown"],
])
  test(name, async () => {
    globalThis.fetch = async (url) => (url.endsWith(".json") ? meta() : onnx());
    assert.equal(await modelHere("/models/m"), want);
  });

test("a model already on this device needs no network", async () => {
  globalThis.fetch = () => assert.fail("it asked the network");
  assert.equal(await modelHere("/models/m", async () => true), "yes");
});

test("a problem with the browser's storage falls back to asking the site", async () => {
  globalThis.fetch = async (url) => (url.endsWith(".json") ? json() : model());
  assert.equal(await modelHere("/models/m", async () => { throw new Error("no storage"); }), "yes");
});
