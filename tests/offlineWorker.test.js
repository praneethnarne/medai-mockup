// public/sw.js against networks that work, drop, or connect and never answer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8")
  .replace(/const FILES = .*;/, 'const FILES = ["/", "/models/m.json", "/assets/a.js"];');
assert.ok(source.includes('"/assets/a.js"'), "sw.js no longer has a FILES line to fill in");

function worker(network, kept = { "/": "kept page", "/models/m.json": "kept description", "/assets/a.js": "kept file" }) {
  const on = {};
  let asked = 0;
  vm.runInNewContext(source, {
    self: { addEventListener: (k, f) => (on[k] = f), location: { origin: "https://site" } },
    caches: { match: async (path) => kept[path] },
    fetch: () => { asked += 1; return network(); },
    URL, Request, setTimeout, clearTimeout, Date, Promise,
  });
  const get = (path, mode = "cors") => {
    let answer;
    on.fetch({ request: { url: `https://site${path}`, method: "GET", mode }, respondWith: (p) => (answer = p) });
    return answer;
  };
  return { get, asked: () => asked };
}
const silent = () => new Promise(() => {});
const settle = () => new Promise((r) => setImmediate(r));

test("the newest page when the network answers", async () => {
  assert.equal(await worker(async () => "new page").get("/about", "navigate"), "new page");
});

test("the kept page when the network is off", async () => {
  const w = worker(async () => { throw new TypeError("offline"); });
  assert.equal(await w.get("/about", "navigate"), "kept page");
  assert.equal(await w.get("/models/m.json"), "kept description");
});

test("the kept page after three seconds of silence, then at once for a minute", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  try {
    const w = worker(silent);
    let got;
    w.get("/about", "navigate").then((r) => (got = r));
    await settle();
    mock.timers.tick(2900);
    await settle();
    assert.equal(got, undefined);
    mock.timers.tick(200);
    await settle();
    assert.equal(got, "kept page");

    assert.equal(await w.get("/models/m.json"), "kept description");
    assert.equal(w.asked(), 1); // no second wait

    mock.timers.tick(61_000);
    w.get("/about", "navigate");
    await settle();
    assert.equal(w.asked(), 2); // after a minute it tries the network again
  } finally {
    mock.timers.reset();
  }
});

test("with nothing kept it waits for the network, however slow", async () => {
  assert.equal(await worker(async () => "new page", {}).get("/", "navigate"), "new page");
});

test("the model file itself is left to the model store", () => {
  assert.equal(worker(silent).get("/models/m.onnx"), undefined);
});
