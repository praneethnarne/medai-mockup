// Runs the trained model on this device, off the main thread so the page stays smooth.
// The photo is never uploaded: it goes from the file picker to this worker and no further.

import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { decide } from "./decide.js";
import { greyDetail, heatPixels, photoQuality, resizeAndCrop, toTensor } from "./image.js";

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1; // more needs special server headers; one is fast enough here

const CACHE = "spotscope-models-v1";
const MAX_SIDE = 4096; // beyond this phones run out of canvas memory
const KEEP_SIDE = 720; // the copy kept with the result, for comparing photos later
const OFFLINE = "This model isn't on your device yet. Connect to the internet once to download it.";
const sessions = new Map();

async function download(url, onProgress) {
  const cache = await caches.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url).catch(() => {
    throw new Error(OFFLINE);
  });
  if (!res.ok || (res.headers.get("content-type") ?? "").includes("text/html"))
    throw new Error("The model file is missing from this site.");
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
  const blob = new Blob(parts);
  if (cache) {
    // Drop older versions of the same model before keeping this one.
    const path = new URL(url).pathname;
    for (const old of await cache.keys()) if (new URL(old.url).pathname === path) await cache.delete(old);
    await cache.put(url, new Response(blob)).catch(() => {}); // no room: it still works, just downloads again
  }
  return blob.arrayBuffer();
}

function load(name, base, onProgress) {
  if (!sessions.has(name)) {
    const job = (async () => {
      const meta = await fetch(`${base}${name}.json`).then((r) => r.json()).catch(() => {
        throw new Error(OFFLINE);
      });
      const bytes = await download(`${base}${name}.onnx?v=${meta.version ?? "1"}`, onProgress);
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
      return { meta, session };
    })();
    job.catch(() => sessions.delete(name)); // allow another try after a failed download
    sessions.set(name, job);
  }
  return sessions.get(name);
}

async function decode(file) {
  // Phone photos are often stored sideways with a rotation tag; honour it. Leave colours as
  // stored, which is how the training photos were read.
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
    colorSpaceConversion: "none",
  }).catch(() => {
    throw new Error("This photo could not be opened. Try a JPG or PNG.");
  });
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * k));
  const height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { rgba: ctx.getImageData(0, 0, width, height).data, width, height, canvas: ctx.canvas };
}

async function smallCopy(canvas) {
  const k = Math.min(1, KEEP_SIDE / Math.max(canvas.width, canvas.height));
  const out = new OffscreenCanvas(Math.round(canvas.width * k) || 1, Math.round(canvas.height * k) || 1);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return blobToDataUrl(await out.convertToBlob({ type: "image/jpeg", quality: 0.85 }));
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type};base64,${btoa(s)}`;
}

async function toDataUrl(pixels, size, type) {
  const canvas = new OffscreenCanvas(size, size);
  canvas.getContext("2d").putImageData(new ImageData(pixels, size, size), 0, 0);
  return blobToDataUrl(await canvas.convertToBlob({ type, quality: 0.9 }));
}

async function predict({ file, model, base }, onProgress) {
  const { meta, session } = await load(model, base, onProgress);
  const started = performance.now();
  const { rgba, width, height, canvas } = await decode(file);
  const size = meta.imageSize;
  const rgb = resizeAndCrop(rgba, width, height, meta.resize, size);
  const image = new ort.Tensor("float32", toTensor(rgb, size, meta.mean, meta.std), [1, 3, size, size]);
  const out = await session.run({ image });
  const probs = Array.from(out.probs.data);
  const oodScore = out.ood.data[0];
  const { status, top, triage, doubtSkin } = decide(probs, meta, oodScore, {
    skin: meta.skinGate ? out.skin.data[0] : 0,
    detail: greyDetail(rgb),
  });
  const inferenceMs = Math.round(performance.now() - started);

  const cam = out.cams.data.subarray(top * size * size, (top + 1) * size * size);
  const view = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i += 1) view.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);

  return {
    simulated: false,
    onDevice: true,
    model: meta.run,
    calibrated: meta.calibrated,
    threshold: meta.threshold,
    kind: null,
    status,
    doubtSkin,
    predicted: meta.classes[top],
    confidence: probs[top],
    triage,
    probabilities: Object.fromEntries(meta.classes.map((c, i) => [c, probs[i]])),
    oodScore,
    quality: photoQuality(rgba, width, height),
    photoUrl: await smallCopy(canvas),
    cropUrl: await toDataUrl(view, size, "image/jpeg"),
    heatUrl: await toDataUrl(heatPixels(cam), size, "image/png"),
    inferenceMs,
  };
}

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  const onProgress = (value) => self.postMessage({ id, progress: value });
  try {
    const result = type === "load" ? (await load(data.model, data.base, onProgress), true) : await predict(data, onProgress);
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({ id, error: e?.message ?? "The model could not run on this device." });
  }
};
