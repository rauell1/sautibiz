/*
 * Shows a helpful page when there is no internet. It keeps nothing else: shop records are never stored on
 * the phone, and pages always come fresh from the server.
 * Change the number whenever offline.html changes, so phones fetch the new one.
 */
const STORE = "offline-2";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const page = await fetch("/offline.html", { cache: "reload" });
    if (!page.ok) throw new Error("The offline page could not be fetched.");
    // Copied, because browsers refuse to open a saved page that was reached through a redirect.
    const copy = new Response(await page.blob(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    await (await caches.open(STORE)).put("/offline.html", copy);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Only its own: the Android app keeps the shop in a store with another name.
    for (const name of await caches.keys()) if (name.startsWith("offline-") && name !== STORE) await caches.delete(name);
    // Lets the page start loading while this file wakes up.
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || (await fetch(event.request));
    } catch {
      return (await caches.match("/offline.html")) || Response.error();
    }
  })());
});
