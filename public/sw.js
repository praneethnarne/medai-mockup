// Keeps the site on the device so it opens and works without a connection.
// The build fills in the version and file list (vite.config.js). The models are kept separately,
// by src/lib/engine/worker.js, so a new version of the site does not download them again.
const CACHE = "spotscope-site-__VERSION__";
const FILES = ["__FILES__"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("spotscope-site-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    // Newest page when online, the kept one when not.
    e.respondWith(fetch(e.request).catch(() => caches.match("/")));
  } else if (url.pathname.startsWith("/models/")) {
    // Never serve a kept model description while online: it could describe an older model file.
    if (FILES.includes(url.pathname)) e.respondWith(fetch(e.request).catch(() => caches.match(url.pathname)));
  } else if (FILES.includes(url.pathname)) {
    e.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(e.request)));
  }
});
