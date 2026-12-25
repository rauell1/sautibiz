/* global FILES, VERSION */

/*
 * Only the Android app registers this, for /app and the pages under it. The other pages
 * keep the worker that every browser gets, public/sw.js. It keeps the shop on the phone ready
 * and shows it when the website does not answer. Everything else goes to
 * the internet as usual.
 */

// FILES and VERSION are filled in by scripts/build-offline.mjs. File names change with their contents.

const CACHE = `shop-${VERSION}`;
const PAGE = "/offline/index.html";
const PATIENCE = 6_000;
/** Until then the website is known not to answer, so nobody waits for it a second time. */
let silentUntil = 0;

/** Gives up when there is a connection but no answer. Otherwise a tap would do nothing at all. */
async function inTime(request) {
  if (Date.now() < silentUntil) throw new Error("not answering");
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      silentUntil = Date.now() + PATIENCE;
      reject(new Error("too slow"));
    }, PATIENCE);
  });
  try {
    return await Promise.race([fetch(request), late]);
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all([PAGE, ...FILES].map(async (file) => {
      // The large files rarely change. An earlier version's copy saves the owner's data bundle.
      const kept = file === PAGE ? undefined : await caches.match(file);
      if (kept) return cache.put(file, kept);
      const response = await fetch(file, { cache: "no-cache" });
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      // Hosts may redirect to a shorter address. A page that remembers a redirect is refused by the browser.
      return cache.put(file, new Response(await response.blob(), { headers: response.headers }));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith("shop-") && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

const fromCache = async (file) => (await caches.match(file)) ?? Response.error();

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;
  if (event.request.mode === "navigate" && (url.pathname === "/app" || url.pathname.startsWith("/app/"))) {
    event.respondWith((async () => {
      try {
        const response = await inTime(event.request);
        // A gateway that cannot reach the site is as good as no internet.
        return response.status >= 502 && response.status <= 504 ? await fromCache(PAGE) : response;
      } catch {
        return fromCache(PAGE);
      }
    })());
  } else if (event.request.headers.has("rsc") && !event.request.headers.has("next-router-prefetch") && url.pathname.startsWith("/app")) {
    // A tap in the menu. When this fails, the page is opened the ordinary way, as above.
    event.respondWith(inTime(event.request).catch(() => Response.error()));
  } else if (url.pathname.startsWith("/offline/")) {
    event.respondWith(caches.match(event.request).then((kept) => kept ?? fetch(event.request)));
  }
});
