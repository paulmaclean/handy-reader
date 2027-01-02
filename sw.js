// Keeps the app itself on the device so it opens offline. Books and translations live in IndexedDB.
// The build stamps its own number here, so every release installs as a new worker with its own cache.
const BUILD = "2027-01-02.2022";
const FILES = ["./icon-192.png","./icon-512.png","./icon.svg","./manifest.webmanifest","./privacy.es.html","./privacy.html","./assets/addon-fit-DIOBYJe3.js","./assets/charis-sil-latin-400-italic-N0eavgvh.woff2","./assets/charis-sil-latin-400-normal-BLVKNS72.woff2","./assets/charis-sil-latin-700-italic-D8ELPHe8.woff2","./assets/charis-sil-latin-700-normal-Cdmg5mnP.woff2","./assets/charis-sil-latin-ext-400-italic-BCa-R1A-.woff2","./assets/charis-sil-latin-ext-400-normal-CXSie3Eq.woff2","./assets/index-DjyzHNN0.css","./assets/index-fUNkz4yc.js","./assets/xterm-BrP-ENHg.css","./assets/xterm-CQREEN_L.js"];
const CACHE = `handy-reader-${BUILD}`;
const home = new URL("./", location).href;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch(home, { cache: "reload" });
      // The host may still be serving the previous page. Give up; the browser tries again at the next check.
      if (!(await page.clone().text()).includes(BUILD)) throw new Error("The new version isn't fully published yet");
      await cache.addAll(FILES);
      await cache.put(home, page);
    })(),
  );
});

/** Which release a window is showing. Older ones don't answer. */
const versionOf = (client) =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data);
    setTimeout(resolve, 1500);
    client.postMessage("version", [port2]);
  });

self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((n) => n.startsWith("handy-reader-") && n !== CACHE);
      await Promise.all(old.map((n) => caches.delete(n)));
      await self.clients.claim();
      if (!old.length) return;
      // Move open windows to the new version. The query makes it a real reload even when a book is open.
      for (const c of await self.clients.matchAll({ type: "window" })) {
        if ((await versionOf(c)) === BUILD) continue; // just refreshed by hand, so it's already the new one
        const url = new URL(c.url);
        url.search = `?v=${BUILD}`;
        c.navigate(url.href).catch(() => {});
      }
    })(),
  ),
);

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  const page = request.mode === "navigate" && !/\/privacy(\.es)?\.html$/.test(new URL(request.url).pathname);
  const key = page ? home : request;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(key);
      if (saved) return saved;
      const res = await fetch(request);
      if (res.ok) e.waitUntil(cache.put(key, res.clone()));
      return res;
    })(),
  );
});
