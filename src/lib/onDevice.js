// Page-side handle on the in-browser model (engine/worker.js does the work).

import { modelHere } from "./engine/available.js";
import { CACHE, isKept } from "./engine/modelStore.js";
import workerUrl from "./engine/worker.js?worker&url";

export const MODELS = { phone: "pad_ft_effb0_phoneaug", dermatoscope: "ham_effb0_colab" };
const BASE = `${import.meta.env.BASE_URL}models/`;

let worker = null;
let nextId = 0;
const waiting = new Map();

function call(message, onProgress) {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined")
    return Promise.reject(new Error("This browser is too old to run the model. Update it, or open this page in a newer one."));
  if (!worker) {
    // Started through a blob: such a worker keeps this page's security policy, so it can't send a photo
    // anywhere either. A worker started from its own address would have no policy at all on GitHub Pages.
    const start = URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL(workerUrl, window.location.href).href)};`], { type: "text/javascript" }));
    worker = new Worker(start, { type: "module" });
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      if (data.progress != null) return job.onProgress?.(data.progress);
      waiting.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data.result);
    };
    worker.onerror = () => {
      waiting.forEach((job) => job.reject(new Error("The model could not run on this device.")));
      waiting.clear();
      worker = null; // start afresh next time
    };
  }
  nextId += 1;
  const id = nextId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onProgress });
    worker.postMessage({ id, base: new URL(BASE, window.location.href).href, ...message });
  });
}

let here;
/** False only when the site has no model to run; see engine/available.js. */
export async function onDeviceAvailable() {
  const url = new URL(`${BASE}${MODELS.phone}`, window.location.href).href;
  here ??= modelHere(url, async () => isKept(await caches.open(CACHE), url));
  const answer = await here;
  if (answer === "unknown") here = undefined; // ask again next time
  return answer !== "no";
}

export const preloadModel = (source = "phone", onProgress) =>
  call({ type: "load", model: MODELS[source] ?? MODELS.phone }, onProgress);

/** What the model makes of one square camera frame: { distance: "far" | "near" | null, skin }. */
export const aimOnDevice = (frame, side) => call({ type: "aim", model: MODELS.phone, frame, side });

// A photo checked with the wrong setting needs the other model for its recheck. Fetching that one
// after the first check means the recheck works offline too. Not when the visitor is saving data.
let stored = false;
function storeTheOther(source) {
  if (stored || navigator.connection?.saveData) return;
  stored = true;
  call({ type: "store", model: source === "dermatoscope" ? MODELS.phone : MODELS.dermatoscope }).catch(() => {
    stored = false; // try again after the next check
  });
}

export async function predictOnDevice(file, { source = "phone", onProgress } = {}) {
  const result = await call({ type: "predict", model: MODELS[source] ?? MODELS.phone, file }, onProgress);
  storeTheOther(source);
  return { ...result, id: crypto.randomUUID?.().slice(0, 8) ?? Date.now().toString(36) };
}
