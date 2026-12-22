// Shared service worker for the Store and Admin PWAs.
// Both pages live in the same directory and therefore share the same service-worker scope.
const CACHE = "msc-web-shell-v2";
const SHELL = [
  "./store.html",
  "./index.html",
  "./manifest.json",
  "./admin-manifest.json",
  "./store-icon.svg",
  "./logo.png",
  "./firebase-config.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("msc-web-") && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok && url.pathname.includes("/admin-panel/")) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request).then(cached => {
      if (cached) return cached;
      const isAdminDocument = /\/admin-panel\/(?:index\.html)?$/.test(url.pathname);
      return caches.match(isAdminDocument ? "./index.html" : "./store.html");
    }))
  );
});
