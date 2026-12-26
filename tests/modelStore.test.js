// A model and its description must always be a matched pair.
import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { fingerprint, getModel, isKept, shareModel, storeModel } from "../src/lib/engine/modelStore.js";

const URL_ = "https://site.test/models/m";
const bytesOf = (s) => new TextEncoder().encode(s).buffer;
const textOf = (b) => new TextDecoder().decode(b);

class FakeCache {
  map = new Map();
  keys = async () => [...this.map.keys()].map((url) => ({ url }));
  match = async (r) => this.map.get(r.url ?? r)?.clone();
  put = async (r, res) => void this.map.set(r.url ?? r, res);
  delete = async (r) => this.map.delete(r.url ?? r);
}

let site;
let cache;
const publish = async (content) => (site = { content, meta: { version: await fingerprint(bytesOf(content)), says: content } });
beforeEach(() => {
  cache = new FakeCache();
  globalThis.fetch = async (url) => {
    if (!site) throw new TypeError("offline");
    return url.endsWith(".json") ? new Response(JSON.stringify(site.meta)) : new Response(site.content);
  };
});
const get = async () => {
  const { meta, bytes } = await getModel(URL_, undefined, cache);
  return [meta.says, textOf(bytes)];
};

test("downloads once, then works offline", async () => {
  await publish("one");
  assert.deepEqual(await get(), ["one", "one"]);
  site = null;
  assert.deepEqual(await get(), ["one", "one"]);
});

test("a new model replaces the old pair, and works offline straight away", async () => {
  await publish("one");
  await get();
  await publish("two");
  assert.deepEqual(await get(), ["two", "two"]);
  assert.equal(cache.map.size, 2);
  site = null;
  assert.deepEqual(await get(), ["two", "two"]);
});

test("an old description is never used with a new model", async () => {
  await publish("one");
  const old = site.meta;
  await publish("two");
  site.meta = old;
  await assert.rejects(get(), /doesn't match/);
  assert.equal(cache.map.size, 0);
});

test("a model kept without its own description is ignored", async () => {
  await cache.put(`${URL_}.onnx?v=old`, new Response("stale"));
  site = null;
  await assert.rejects(get(), /isn't on your device/);
  await publish("two");
  assert.deepEqual(await get(), ["two", "two"]);
  assert.ok(![...cache.map.keys()].some((k) => k.endsWith("v=old")));
});

test("an update that can't be downloaded falls back to the older matched pair", async () => {
  await publish("one");
  await get();
  await publish("two");
  const online = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.includes(".onnx")) throw new TypeError("connection dropped");
    return online(url);
  };
  assert.deepEqual(await get(), ["one", "one"]);
});

test("a connection that drops halfway through an update uses the kept model, or says why not", async () => {
  await publish("one");
  await get();
  await publish("two");
  const whole = globalThis.fetch;
  globalThis.fetch = async (url) =>
    url.endsWith(".json") ? whole(url) : new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(1)), pull: (c) => c.error(new TypeError("network error")) }));
  assert.deepEqual(await get(), ["one", "one"]);
  cache = new FakeCache();
  await assert.rejects(get(), /Connect to the internet/);
});

test("knows whether a complete pair is on the device", async () => {
  assert.equal(await isKept(cache, URL_), false);
  assert.equal(await isKept(null, URL_), false);
  await publish("one");
  await get();
  assert.equal(await isKept(cache, URL_), true);
  assert.equal(await isKept(cache, "https://site.test/models/other"), false);
  await cache.delete(`${URL_}.json?v=${site.meta.version}`); // half a pair is no pair
  assert.equal(await isKept(cache, URL_), false);
});

test("a download that goes silent stops after 20 seconds, a slow one doesn't", async () => {
  await publish("one");
  const settle = () => new Promise((r) => setImmediate(r));
  let line; // the connection the model is coming down
  globalThis.fetch = async (url, { signal } = {}) => {
    if (url.endsWith(".json")) return new Response(JSON.stringify(site.meta));
    return new Response(new ReadableStream({ start: (c) => { line = c; signal.addEventListener("abort", () => c.error(signal.reason)); } }));
  };
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const bytes = new TextEncoder().encode("one");
    const slow = get();
    for (const b of bytes) {
      for (let i = 0; i < 5; i++) await settle();
      mock.timers.tick(15_000);
      line.enqueue(Uint8Array.of(b));
    }
    for (let i = 0; i < 5; i++) await settle();
    line.close();
    assert.deepEqual(await slow, ["one", "one"]);

    cache = new FakeCache();
    const stuck = assert.rejects(get(), /isn't on your device yet/);
    for (let i = 0; i < 5; i++) await settle();
    mock.timers.tick(20_500);
    await stuck;
  } finally {
    mock.timers.reset();
  }
});

test("a model stored for later works offline, and is not downloaded twice", async () => {
  await publish("one");
  assert.equal(await storeModel(URL_, cache), true);
  site = null;
  assert.equal(await storeModel(URL_, cache), false); // already there, so the network isn't asked
  assert.deepEqual(await get(), ["one", "one"]);
});

test("without a place to keep it, a model is not downloaded for later", async () => {
  await publish("one");
  let asked = 0;
  const real = globalThis.fetch;
  globalThis.fetch = (...a) => ((asked += 1), real(...a));
  assert.equal(await storeModel(URL_, null), false);
  assert.equal(asked, 0);
});

test("asking for a model that is already on its way shares the download and its progress", async () => {
  await publish("one");
  const real = globalThis.fetch;
  let downloads = 0;
  let arrive;
  const held = new Promise((r) => (arrive = r));
  globalThis.fetch = async (url, o) => {
    if (url.includes(".onnx")) {
      downloads += 1;
      await held;
    }
    const res = await real(url, o);
    if (url.includes(".onnx")) res.headers.set("content-length", String(site.content.length));
    return res;
  };
  const seen = [];
  const background = storeModel(URL_, cache);
  await new Promise((r) => setTimeout(r));
  const asked = shareModel(URL_, (v) => seen.push(v), cache);
  arrive();
  const { bytes } = await asked;
  await background;
  assert.equal(textOf(bytes), "one");
  assert.equal(downloads, 1);
  assert.equal(seen.at(-1), 1);
});

test("a failed download can be tried again", async () => {
  site = null;
  await assert.rejects(shareModel(URL_, undefined, cache), /isn't on your device/);
  await publish("one");
  assert.equal(textOf((await shareModel(URL_, undefined, cache)).bytes), "one");
});
