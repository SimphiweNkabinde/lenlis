/* Lenlis service worker.
 * - App pages: network-first, falling back to the last cached copy (so the app opens offline).
 * - Static assets (/_next/static, icons): cache-first.
 * - Replicache handles data (IndexedDB), so /api and /auth are never cached.
 * Swap this for Serwist if you want a build-time precache manifest. */
const V = "v1";
const PAGES = `pages-${V}`;
const STATIC = `static-${V}`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(PAGES).then((c) => c.add("/offline.html")));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (!key.endsWith(V)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "WARM") event.waitUntil(warm(event.data.urls || []));
  if (event.data?.type === "CLEAR") event.waitUntil(clearUserCaches());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(req));
  } else if (req.mode === "navigate") {
    event.respondWith(navigate(req, url));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

// Pages are keyed by path only: `/list?id=…` and `/?folder=…` share one cached shell.
async function navigate(req, url) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && !res.redirected && res.type === "basic") cache.put(url.origin + url.pathname, res.clone());
    return res;
  } catch {
    return (
      (await cache.match(req, { ignoreSearch: true, ignoreVary: true })) ||
      (await cache.match("/offline.html"))
    );
  }
}

async function warm(urls) {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  const assets = new Set();
  for (const u of urls) {
    try {
      const res = await fetch(u, { headers: { Accept: "text/html" } });
      if (!res.ok || res.redirected) continue; // signed out: don't cache the login page as the app
      await pages.put(new URL(u, self.location.origin).href, res.clone());
      const html = await res.text();
      for (const m of html.matchAll(/static\/(?:chunks|css|media)\/[A-Za-z0-9_\-.~%\/]+?\.(?:js|css|woff2)/g)) assets.add("/_next/" + m[0]);
    } catch {
      /* offline: keep whatever is cached */
    }
  }
  await Promise.all([...assets].map(async (a) => ((await statics.match(a)) ? null : statics.add(a).catch(() => null))));
}

async function clearUserCaches() {
  await caches.delete(PAGES);
  const c = await caches.open(PAGES);
  await c.add("/offline.html").catch(() => null);
}
