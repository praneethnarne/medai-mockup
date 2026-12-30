// Keeps the site on the device so it opens and works without a connection.
// The build fills in the version and file list (vite.config.js). The models are kept separately,
// by src/lib/engine/worker.js, so a new version of the site does not download them again.
const CACHE = "spotscope-site-__VERSION__";
const FILES = ["__FILES__"];
const ROOT = new URL("./", self.location).pathname; // "/" or the folder the site lives in
// Files in /assets/ have a new name whenever they change. The rest must skip the browser's own
// cache, or an old home page could be kept with the new files and fail offline.
const fresh = (f) => (f.startsWith(`${ROOT}assets/`) ? f : new Request(f, { cache: "reload" }));

// No skipWaiting: a tab opened before an update still needs the old version's files, which the published
// site no longer has. The new version takes over once those tabs are closed; online pages are the newest anyway.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map(fresh))));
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
