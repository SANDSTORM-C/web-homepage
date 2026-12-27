// Publish a new version with each release of the offline files.
const version = "20261227-1";
const scope = self.registration.scope;
const prefix = `android-privacy:${encodeURIComponent(scope)}:`;
const cacheName = prefix + version;
const absolute = path => new URL(path, scope).href;
const pages = new Set(["index.html", "notes.html"].map(absolute));
const assets = new Set([
  ...["app.css", "site.js", "search-index.js", "dial.js", "reader.css", "reader.js", "motion.css", "motion.js", "offline.js"]
    .map(file => `${file}?v=${version}`),
  "fingerprint.svg?v=3",
  "fonts/geist-latin.woff2", "fonts/geist-mono-latin.woff2", "fonts/noto-sans-sc-light.woff2",
  "favicon.png", "favicon.svg", "manifest.webmanifest", "icon-192.png", "icon-512.png"
].map(absolute));
const files = [...pages, ...assets];
const options = {
  cache: "no-cache", mode: "same-origin", credentials: "omit",
  redirect: "error", referrerPolicy: "no-referrer"
};

// Install one complete snapshot. Only these fixed, public URLs ever enter Cache Storage.
async function prepare() {
  const cache = await caches.open(cacheName);
  const existing = new Set((await cache.keys()).map(request => request.url));
  if (!files.every(url => existing.has(url))) {
    await cache.addAll(files.map(url => new Request(url, options)));
  }
}

self.addEventListener("install", event => {
  event.waitUntil(prepare().then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(stale.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Recheck the snapshot after browser storage eviction, before showing the ready label.
self.addEventListener("message", event => {
  const port = event.ports[0];
  if (event.data !== "check-offline" || !port) return;
  event.waitUntil(prepare().then(() => port.postMessage(true), () => port.postMessage(false)));
});

async function networkFirst(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let response;
  try {
    response = await fetch(url, { ...options, signal: controller.signal });
    if (response.status < 500) return response;
  } catch {
    // Disconnected or timed out. Use the complete installed version.
  } finally {
    clearTimeout(timer);
  }
  return await caches.match(url, { cacheName }) || response || Response.error();
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("Range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (assets.has(url.href)) {
    event.respondWith(networkFirst(url.href));
    return;
  }
  // The client keeps its search and fragment. Neither belongs in a network or cache key.
  url.search = "";
  url.hash = "";
  const page = url.href === scope ? absolute("index.html") : url.href;
  if (pages.has(page)) event.respondWith(networkFirst(page));
});
