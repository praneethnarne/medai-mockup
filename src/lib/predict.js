// The seam between the interface and inference. Three sources, best available first:
//
//   server      a SpotScope model server the visitor connected (Gradio app in praneethnarne/medai)
//   device      the same trained model running in this browser (lib/onDevice.js); nothing uploaded
//   simulation  made-up results, only when this copy of the site has no model files; never on the published site
//
// Every screen says which one produced the result.

import { runPrediction as runSimulated } from "./mockPredict.js";
import { BUILD, LOCKED } from "./build.js";
import { onDeviceAvailable, predictOnDevice } from "./onDevice.js";

const KEY = "medai.api";
const LOCAL = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.)/;

function clean(url) {
  const u = (url ?? "").trim();
  if (!u) return "";
  const bare = u.replace(/\/+$/, "");
  if (/^https?:\/\//i.test(bare)) return bare;
  return LOCAL.test(bare) ? `http://${bare}` : `https://${bare}`;
}

export function getServerUrl() {
  if (LOCKED) return "";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
  } catch {
    // storage unavailable (private window): fall through
  }
  return clean(import.meta.env.VITE_MEDAI_API ?? "");
}

// A link can carry ?api=<server>. Following a link must not quietly send someone's skin photos
// to a server they have never heard of, so the address is only offered: the visitor accepts it.
export function getOfferedServer() {
  if (LOCKED) return "";
  try {
    const url = clean(new URLSearchParams(window.location.search).get("api"));
    return url && url !== getServerUrl() && URL.canParse(url) ? url : "";
  } catch {
    return "";
  }
}

export function setServerUrl(url) {
  try {
    if (url) localStorage.setItem(KEY, clean(url));
    else localStorage.removeItem(KEY);
  } catch {
    // ignore: nothing to remember it in
  }
  window.dispatchEvent(new Event("medai-api-changed"));
}

export async function getMode() {
  if (getServerUrl()) return "server";
  return LOCKED || (await onDeviceAvailable()) ? "device" : "simulation";
}

let cached = { url: null, client: null };

async function client(url) {
  if (cached.url !== url || !cached.client) {
    const { Client } = await import("@gradio/client"); // large, and only needed with a server
    // Left on, it keeps its own copy of every photo and result, out of reach of "Delete everything".
    cached = { url, client: await Client.connect(url, { record_history: false }) };
  }
  return cached.client;
}

/** Resolves true if the server answers and exposes /predict_json. */
export async function checkServer(url = getServerUrl()) {
  if (!url) return false;
  try {
    const c = await client(url);
    const api = await c.view_api();
    return Boolean(api?.named_endpoints?.["/predict_json"]);
  } catch {
    cached = { url: null, client: null };
    return false;
  }
}

/**
 * @param {File} file
 * @param {{ forceLowConfidence?: boolean, source?: "phone" | "dermatoscope", onProgress?: (v: number) => void }} [options]
 *   source: which trained model answers, the phone-photo or the dermatoscope one.
 *   forceLowConfidence: simulation only.
 */
export async function runPrediction(file, options = {}) {
  const source = options.source ?? "phone";
  const mode = await getMode();
  let result;
  if (mode === "device") {
    result = await predictOnDevice(file, options);
  } else if (mode === "server") {
    const url = getServerUrl();
    const c = await client(url);
    const res = await c.predict(source === "dermatoscope" ? "/predict_json_derm" : "/predict_json", [file]);
    const data = res?.data?.[0];
    if (!data || data.error) throw new Error(data?.error ?? "The model server returned nothing.");
    result = { ...data, server: url };
  } else {
    const sim = await runSimulated(file, options);
    result = { ...sim, status: sim.lowConfidence ? "unsure" : "answer", threshold: 0.6 };
  }
  return { ...result, mode, source, site: BUILD, createdAt: new Date().toISOString() };
}
