"use client";

import { useEffect } from "react";

/** Registers the service worker (production only, to keep dev caching out of the way). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("SW registration failed", e));
  }, []);
  return null;
}

/** Asks the service worker to cache the app pages so they open offline. Rendered only when signed in. */
export function WarmCache() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "WARM", urls: ["/", "/list", "/settings"] }));
  }, []);
  return null;
}
