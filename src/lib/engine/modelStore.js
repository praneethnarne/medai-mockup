// Getting a model file and its description (classes, threshold, preprocessing) as a matched pair.
//
// The two must never be mixed: a new model read with an old description gives wrong answers that
// look right. So the description names the model's fingerprint, every download is checked against
// it, and the browser keeps both together. Offline, the newest complete pair is used.

export const CACHE = "spotscope-models-v1";
const OFFLINE = "This model isn't on your device yet. Connect to the internet once to download it.";
const MISMATCH = "The model file doesn't match this version of the site. Reload the page and try again.";

export async function fingerprint(bytes) {
  if (!globalThis.crypto?.subtle) return null; // not available on plain http addresses
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}

async function readAll(res, onProgress) {
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress(Math.min(1, got / total));
  }
  return new Blob(parts).arrayBuffer();
}

const pathOf = (url) => new URL(url).pathname;

async function keptPair(cache, url) {
  for (const req of (await cache?.keys()) ?? []) {
    if (pathOf(req.url) !== pathOf(`${url}.onnx`)) continue;
    const meta = await cache.match(`${url}.json${new URL(req.url).search}`);
    if (meta) return { meta: await meta.json(), bytes: await (await cache.match(req)).arrayBuffer() };
  }
  return null;
}

async function keep(cache, url, meta, bytes) {
  if (!cache) return;
  const v = `?v=${meta.version}`;
  try {
    await cache.put(`${url}.onnx${v}`, new Response(bytes));
    await cache.put(`${url}.json${v}`, new Response(JSON.stringify(meta)));
    for (const old of await cache.keys())
      if ([pathOf(`${url}.onnx`), pathOf(`${url}.json`)].includes(pathOf(old.url)) && new URL(old.url).search !== v) await cache.delete(old);
  } catch {
    // no room: it still works, just downloads again next time
  }
}

/** @returns {Promise<{ meta: object, bytes: ArrayBuffer }>} url has no extension */
export async function getModel(url, onProgress = () => {}, cache = null) {
  const meta = await fetch(`${url}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const kept = await keptPair(cache, url);
  if (kept && (!meta || kept.meta.version === meta.version)) return kept;
  if (!meta) throw new Error(OFFLINE);

  const res = await fetch(`${url}.onnx?v=${meta.version}`).catch(() => null);
  if (!res) {
    if (kept) return kept; // offline with a newer description: the older pair is still a true pair
    throw new Error(OFFLINE);
  }
  if (!res.ok || (res.headers.get("content-type") ?? "").includes("text/html"))
    throw new Error("The model file is missing from this site.");
  const bytes = await readAll(res, onProgress).catch(() => null);
  if (!bytes) {
    if (kept) return kept; // dropped halfway: same as above
    throw new Error(OFFLINE);
  }
  const print = await fingerprint(bytes);
  if (print && meta.version && print !== meta.version) throw new Error(MISMATCH);
  await keep(cache, url, meta, bytes);
  return { meta, bytes };
}
