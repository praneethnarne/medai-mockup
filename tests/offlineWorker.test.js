// public/sw.js against networks that work, drop, or connect and never answer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import vm from "node:vm";

const code = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
assert.match(code, /const FILES = .*;/, "sw.js no longer has a FILES line to fill in");

// At the top of an address, and in a folder as on GitHub Pages.
for (const root of ["/", "/medai-mockup/"]) {
const source = code.replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(["", "models/m.json", "assets/a.js"].map((f) => root + f))};`);

function worker(network, kept = { [root]: "kept page", [`${root}models/m.json`]: "kept description", [`${root}assets/a.js`]: "kept file" }) {
  const on = {};
  let asked = 0;
  const how = [];
  vm.runInNewContext(source, {
    self: { addEventListener: (k, f) => (on[k] = f), location: { origin: "https://site", href: `https://site${root}sw.js`, toString() { return this.href; } } },
    caches: { match: async (path) => kept[path] },
    fetch: (_, options) => { asked += 1; how.push(options?.cache); return network(); },
    URL, Request, setTimeout, clearTimeout, Date, Promise,
  });
  const get = (path, mode = "cors") => {
    let answer;
    on.fetch({ request: { url: `https://site${root}${path.slice(1)}`, method: "GET", mode }, respondWith: (p) => (answer = p) });
    return answer;
  };
  return { get, asked: () => asked, how };
}
const silent = () => new Promise(() => {});
const settle = () => new Promise((r) => setImmediate(r));

test(`the newest page when the network answers (${root})`, async () => {
  assert.equal(await worker(async () => "new page").get("/about", "navigate"), "new page");
});

test(`an update or an undone release reaches people on their next visit (${root})`, async () => {
  for (const kept of [undefined, {}]) {
    const w = worker(async () => "new page", kept);
    await w.get("/about", "navigate");
    await w.get("/models/m.json");
    assert.deepEqual(w.how, ["no-cache", "no-cache"]); // else the browser may reuse the old one for ten minutes
  }
});

test(`the kept page when the network is off (${root})`, async () => {
  const w = worker(async () => { throw new TypeError("offline"); });
  assert.equal(await w.get("/about", "navigate"), "kept page");
  assert.equal(await w.get("/models/m.json"), "kept description");
});

test(`the kept page after three seconds of silence, then at once for a minute (${root})`, async () => {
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

test(`with nothing kept it waits for the network, however slow (${root})`, async () => {
  assert.equal(await worker(async () => "new page", {}).get("/", "navigate"), "new page");
});

test(`the model file itself is left to the model store (${root})`, () => {
  assert.equal(worker(silent).get("/models/m.onnx"), undefined);
});

test(`a kept file is served from the device (${root})`, async () => {
  assert.equal(await worker(silent).get("/assets/a.js"), "kept file");
});
}
