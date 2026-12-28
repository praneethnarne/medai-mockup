// Keeps the site on the device so it opens and works without a connection.
// The build fills in the version and file list (vite.config.js). The models are kept separately,
// by src/lib/engine/worker.js, so a new version of the site does not download them again.
const CACHE = "spotscope-site-1698e7120d";
const FILES = ["/medai-mockup/","/medai-mockup/icon.svg","/medai-mockup/assets/__vite-browser-external-Cgmn0awE-CdeRE9j7.js","/medai-mockup/assets/body-M1ZFL-mp.bin","/medai-mockup/assets/bodyScene-B7PDySzs.js","/medai-mockup/assets/bodyShape-BkgbwzIg.js","/medai-mockup/assets/browser-BGfciO5o.js","/medai-mockup/assets/cases-DHu-sVHL.js","/medai-mockup/assets/cases-dN8HijsW.webp","/medai-mockup/assets/casesScene-XcGjGGRt.js","/medai-mockup/assets/gapView-4RlBIszB.js","/medai-mockup/assets/ibm-plex-mono-latin-400-normal-pQfRb10J.woff2","/medai-mockup/assets/ibm-plex-mono-latin-500-normal-D2yMuP1p.woff2","/medai-mockup/assets/index-Chca2y25.js","/medai-mockup/assets/index-Xh3Vb4gv.css","/medai-mockup/assets/insideScene-BJZ-CleJ.js","/medai-mockup/assets/journeyScene-B3hiaPgg.js","/medai-mockup/assets/ort-wasm-simd-threaded-qh98TCA_.wasm","/medai-mockup/assets/plus-jakarta-sans-extra-wght-normal-BRlk4pgH.woff2","/medai-mockup/assets/plus-jakarta-sans-latin-ext-wght-normal-lDTdmkD6.woff2","/medai-mockup/assets/plus-jakarta-sans-latin-wght-normal-CR8a237g.woff2","/medai-mockup/assets/plus-jakarta-sans-vietnamese-wght-normal-BHK7hIBp.woff2","/medai-mockup/assets/reliefScene-w7T2z6oy.js","/medai-mockup/assets/scanScene-DgRvvTTb.js","/medai-mockup/assets/three.module-CgXmVnbm.js","/medai-mockup/assets/worker-7zX8q72E.js","/medai-mockup/samples/arm_melanoma.jpg","/medai-mockup/samples/arm_nevus.jpg","/medai-mockup/samples/carcinoma_heat.png","/medai-mockup/samples/carcinoma_inside.webp","/medai-mockup/samples/carcinoma_photo.jpg","/medai-mockup/samples/example_carcinoma.jpg","/medai-mockup/samples/example_melanoma.jpg","/medai-mockup/samples/example_mole.jpg","/medai-mockup/samples/melanoma_heat.png","/medai-mockup/samples/melanoma_inside.webp","/medai-mockup/samples/melanoma_photo.jpg","/medai-mockup/samples/mole_heat.png","/medai-mockup/samples/mole_inside.webp","/medai-mockup/samples/mole_photo.jpg","/medai-mockup/samples/real_melanoma.jpg","/medai-mockup/samples/real_nevus.jpg","/medai-mockup/models/ham_effb0_colab.json","/medai-mockup/models/pad_ft_effb0_phoneaug.json"];
const ROOT = new URL("./", self.location).pathname; // "/" or the folder the site lives in
// Files in /assets/ have a new name whenever they change. The rest must skip the browser's own
// cache, or an old home page could be kept with the new files and fail offline.
const fresh = (f) => (f.startsWith(`${ROOT}assets/`) ? f : new Request(f, { cache: "reload" }));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map(fresh))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("spotscope-site-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Crowded Wi-Fi often connects but never answers. Then the kept copy is used after a short wait,
// and straight away for the next minute, so that every page doesn't cost the same wait again.
const PATIENCE = 3000;
let silentUntil = 0;

// "no-cache" asks the site whether there is a newer one. Without it the browser may reuse a page for ten
// minutes (GitHub Pages allows that), and people would go on using a release that was just undone.
const newest = (request) => fetch(request, { cache: "no-cache" });

async function newestOrKept(request, path) {
  const kept = await caches.match(path);
  if (!kept) return newest(request);
  if (Date.now() < silentUntil) return kept;
  let timer;
  const waited = new Promise((resolve) => {
    timer = setTimeout(() => {
      silentUntil = Date.now() + 60_000;
      resolve(kept);
    }, PATIENCE);
  });
  return Promise.race([newest(request).catch(() => kept), waited]).finally(() => clearTimeout(timer));
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    // Newest page when online, the kept one when not.
    e.respondWith(newestOrKept(e.request, ROOT));
  } else if (url.pathname.startsWith(`${ROOT}models/`)) {
    // The newest description when the network answers, because a kept one could describe an older
    // model file. The model store only ever uses the two as a matching pair.
    if (FILES.includes(url.pathname)) e.respondWith(newestOrKept(e.request, url.pathname));
  } else if (FILES.includes(url.pathname)) {
    e.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(e.request)));
  }
});
