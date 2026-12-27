// Runs the trained model on this device, off the main thread so the page stays smooth.
// The photo is never uploaded: it goes from the file picker to this worker and no further.

import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { decide, riskGroups } from "./decide.js";
import { distanceInput, distanceOf, middleOf } from "./distance.js";
import { greyDetail, heatPixels, photoQuality, resizeAndCrop, toTensor } from "./image.js";
import { CACHE, shareModel, storeModel } from "./modelStore.js";
import { oneAtATime } from "./queue.js";
import { FAILED, agrees, pictureFor } from "./selfCheck.js";

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, import.meta.url).href }; // in full: this worker is started from a blob, which has no address
ort.env.wasm.numThreads = 1; // more needs special server headers; one is fast enough here

const MAX_SIDE = 4096; // beyond this phones run out of canvas memory
const KEEP_SIDE = 720; // the copy kept with the result, for comparing photos later
const sessions = new Map();
const alone = oneAtATime(); // the runtime breaks if two models load or run at the same moment
const openCache = () => globalThis.caches?.open(CACHE).catch(() => null);

function load(name, base, onProgress) {
  if (!sessions.has(name)) {
    const job = (async () => {
      const { meta, bytes } = await shareModel(`${base}${name}`, onProgress, await openCache());
      return alone(() => prepare(meta, bytes));
    })();
    job.catch(() => sessions.delete(name)); // allow another try after a failed download
    sessions.set(name, job);
  }
  return sessions.get(name);
}

async function prepare(meta, bytes) {
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  const size = meta.imageSize;
  const known = pictureFor(meta.version, size);
  if (known) {
    const image = new ort.Tensor("float32", toTensor(known, size, meta.mean, meta.std), [1, 3, size, size]);
    if (!agrees(Array.from((await session.run({ image })).probs.data), meta.version)) throw new Error(FAILED);
  }
  return { meta, session, checked: Boolean(known) };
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

/** One pass of the model over a picture. */
async function look(meta, session, rgba, width, height) {
  const size = meta.imageSize;
  const rgb = resizeAndCrop(rgba, width, height, meta.resize, size);
  const image = new ort.Tensor("float32", toTensor(rgb, size, meta.mean, meta.std), [1, 3, size, size]);
  return { rgb, out: await alone(() => session.run({ image })) };
}

/** A quick look at one camera frame while someone is aiming. */
async function aim({ frame, side, model, base }) {
  const { meta, session } = await load(model, base, () => {});
  const { out } = await look(meta, session, frame, side, side);
  return { distance: distanceOf(distanceInput(out, meta.imageSize), meta.version), skin: !meta.skinGate || out.skin.data[0] >= 0 };
}

async function predict({ file, model, base }, onProgress) {
  const { meta, session, checked } = await load(model, base, onProgress);
  const started = performance.now();
  const { rgba, width, height, canvas } = await decode(file);
  const size = meta.imageSize;
  const { rgb, out } = await look(meta, session, rgba, width, height);
  const probs = Array.from(out.probs.data);
  const oodScore = out.ood.data[0];
  const { status, top, triage, doubtSkin } = decide(probs, meta, oodScore, {
    skin: meta.skinGate ? out.skin.data[0] : 0,
    detail: greyDetail(rgb),
  });
  // Only a harmless answer needs the second look (triage.js, middleDisagrees), and only the phone model was tested with it.
  let middleRisk = null;
  if (meta.clinicCheck && triage.benign >= Math.max(triage.indeterminate, triage.malignant)) {
    const middle = middleOf(rgba, width, height);
    const near = await look(meta, session, middle.rgba, middle.side, middle.side);
    middleRisk = 1 - riskGroups(Array.from(near.out.probs.data), meta.triage).benign;
  }
  const inferenceMs = Math.round(performance.now() - started);

  const cam = out.cams.data.subarray(top * size * size, (top + 1) * size * size);
  const view = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i += 1) view.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);

  return {
    simulated: false,
    onDevice: true,
    model: meta.run,
    modelVersion: meta.version,
    selfChecked: checked,
    calibrated: meta.calibrated,
    threshold: meta.threshold,
    kind: null,
    status,
    doubtSkin,
    // The kind of photo it looks like when that isn't the kind this model was made for.
    looksLike: ["clinic", "phone"].find((kind) => meta[`${kind}Check`] && out[kind].data[0] > 0) ?? null,
    predicted: meta.classes[top],
    confidence: probs[top],
    triage,
    middleRisk,
    probabilities: Object.fromEntries(meta.classes.map((c, i) => [c, probs[i]])),
    oodScore,
    // Where this photo sits among the known cases (lib/cases.js); only the phone model has them.
    place: out.case ? { model: meta.version, at: Array.from(out.case.data, (v) => +v.toFixed(4)) } : null,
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
    let result = true;
    if (type === "load") await load(data.model, data.base, onProgress);
    else if (type === "store") result = await storeModel(`${data.base}${data.model}`, await openCache());
    else if (type === "aim") result = await aim(data);
    else result = await predict(data, onProgress);
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({ id, error: e?.message ?? "The model could not run on this device." });
  }
};
