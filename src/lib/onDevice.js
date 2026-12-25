// Page-side handle on the in-browser model (engine/worker.js does the work).

export const MODELS = { phone: "pad_ft_effb0_phoneaug", dermatoscope: "ham_effb0_colab" };
const BASE = `${import.meta.env.BASE_URL}models/`;

let worker = null;
let nextId = 0;
const waiting = new Map();

function call(message, onProgress) {
  if (!worker) {
    worker = new Worker(new URL("./engine/worker.js", import.meta.url), { type: "module" });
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

let available;
/**
 * Whether this copy of the site ships the model. The .json is in git and the .onnx is not, so a
 * fresh clone has one without the other: check for the model itself. A failed connection is not a
 * missing file, so offline never falls through to simulated results.
 */
export function onDeviceAvailable() {
  available ??= (async () => {
    const url = `${BASE}${MODELS.phone}`;
    const meta = await fetch(`${url}.json`).then((r) => (r.ok ? r.json() : null));
    if (!meta?.classes || typeof OffscreenCanvas === "undefined") return false;
    const head = await fetch(`${url}.onnx`, { method: "HEAD" }).catch(() => null);
    if (!head) return true;
    return head.ok && !(head.headers.get("content-type") ?? "").includes("text/html");
  })().catch(() => {
    available = undefined;
    return false;
  });
  return available;
}

export const preloadModel = (source = "phone", onProgress) =>
  call({ type: "load", model: MODELS[source] ?? MODELS.phone }, onProgress);

export async function predictOnDevice(file, { source = "phone", onProgress } = {}) {
  const result = await call({ type: "predict", model: MODELS[source] ?? MODELS.phone, file }, onProgress);
  return { ...result, id: crypto.randomUUID?.().slice(0, 8) ?? Date.now().toString(36) };
}
