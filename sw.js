/* Asset revision is generated from deployed runtime file contents. */
importScripts("./sw-assets.js");
const SHELL = `krv-shell-${self.KRV_REVISION}`,
  DATA = `krv-data-${self.KRV_BIBLE_REVISION}`;
const absolute = (p) => new URL(p, self.registration.scope).href;
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(self.KRV_ASSETS.map(absolute))),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (k) =>
              (k.startsWith("krv-shell-") || k.startsWith("krv-data-")) &&
              k !== SHELL &&
              k !== DATA,
          )
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  const path = url.href.slice(self.registration.scope.length).split("?")[0];
  if (path.startsWith("data/")) {
    const refresh = async () => {
      try {
        const r = await fetch(event.request);
        if (r.ok) {
          const cache = await caches.open(DATA);
          await cache.put(event.request, r.clone());
        }
        return r;
      } catch {
        return null;
      }
    };
    const pending = refresh();
    event.waitUntil(pending);
    event.respondWith(
      (async () =>
        (await (await caches.open(DATA)).match(event.request)) ||
        (await caches.match(event.request)) ||
        (await pending) ||
        new Response(
          JSON.stringify({ error: "오프라인 저장되지 않은 자료입니다." }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ))(),
    );
  } else if (event.request.mode === "navigate")
    event.respondWith(
      fetch(event.request).catch(() => caches.match(absolute("index.html"))),
    );
  else if (self.KRV_ASSETS.includes(path))
    event.respondWith(
      caches.match(event.request).then((r) => r || fetch(event.request)),
    );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "ACTIVATE_UPDATE") {
    self.skipWaiting();
    return;
  }
  const port = event.ports[0];
  if (!port) return;
  if (event.data?.type === "DOWNLOAD_BIBLE")
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(DATA);
          for (let i = 0; i < 66; i++) {
            await cache.add(absolute(`data/bible/${i}.json`));
            port.postMessage({ progress: i + 1, total: 66 });
          }
          port.postMessage({ done: true });
        } catch {
          port.postMessage({
            error: "저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.",
          });
        }
      })(),
    );
  if (event.data?.type === "OFFLINE_STATUS")
    event.waitUntil(
      (async () => {
        const cache = await caches.open(DATA);
        let saved = 0;
        for (let i = 0; i < 66; i++)
          if (await cache.match(absolute(`data/bible/${i}.json`))) saved++;
        port.postMessage({ saved, total: 66 });
      })(),
    );
});
