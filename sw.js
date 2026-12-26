/* Asset revision is generated from deployed runtime file contents. */
importScripts("./sw-assets.js");
const SHELL = `krv-shell-${self.KRV_REVISION}`,
  DATA = `krv-data-${self.KRV_BIBLE_REVISION}`;
const absolute = (p) => new URL(p, self.registration.scope).href;
const SHARE_INBOX = "krv-shared-images-v1";

function isGeminiShareUrl(text) {
  return /^https:\/\/(?:share\.gemini\.google\/|gemini\.google\.com\/share\/|g\.co\/gemini\/share\/)[a-z0-9_-]{6,80}\/?$/i.test(text);
}

async function receiveStudyShare(request) {
  let kind = "image";
  try {
    const data = await request.formData();
    const images = data.getAll("image");
    const answers = data.getAll("answer");
    let value, contentType;
    if (images.length) {
      const [image] = images;
      if (images.length !== 1 || !(image instanceof Blob) || !image.size ||
          image.size > 20 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
        return Response.redirect(absolute("#shared-image-error"), 303);
      }
      value = image;
      contentType = image.type;
    } else if (answers.length) {
      kind = "answer";
      const [answer] = answers;
      const text = typeof answer === "string" ? answer.trim().replace(/\r\n?/g, "\n") : "";
      // Chrome can share selected text as a quoted excerpt followed by its highlight URL.
      const excerpt = /^"([\s\S]+)"\n[ \t]*https?:\/\/\S+#:~:text=\S+$/i.exec(text);
      const body = excerpt ? excerpt[1].trim() : text;
      const gemini = isGeminiShareUrl(body);
      if (answers.length !== 1 || !body || body.length > 16000 || (!gemini && /^https?:\/\/\S+$/i.test(body))) {
        return Response.redirect(absolute("#shared-answer-error"), 303);
      }
      if (gemini) kind = "gemini";
      value = body;
      contentType = "text/plain; charset=UTF-8";
    } else {
      return Response.redirect(absolute("#shared-image-error"), 303);
    }
    const inbox = await caches.open(SHARE_INBOX);
    const prefix = absolute(".shared-");
    const now = Date.now();
    for (const key of await inbox.keys()) {
      const [, filename] = key.url.slice(prefix.length).split("/");
      if (key.url.startsWith(prefix) && Number(filename?.split("-", 1)[0]) <= now) {
        await inbox.delete(key);
      }
    }
    const id = `${now + 24 * 60 * 60 * 1000}-${crypto.randomUUID()}`;
    await inbox.put(absolute(`.shared-${kind}/${id}`), new Response(value, {
      headers: { "Content-Type": contentType, "Cache-Control": "no-store" },
    }));
    return Response.redirect(absolute(`#shared-${kind}-${id}`), 303);
  } catch {
    return Response.redirect(absolute(`#shared-${kind}-error`), 303);
  }
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) =>
        cache.addAll(
          self.KRV_ASSETS.map(
            (p) => new Request(absolute(p), { cache: "reload" }),
          ),
        ),
      ),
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
  if (event.request.method === "POST" && url.href === absolute("share-image")) {
    event.respondWith(receiveStudyShare(event.request));
    return;
  }
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  const path = url.href.slice(self.registration.scope.length).split("?")[0];
  if (path.startsWith("data/")) {
    const targetCache = path.startsWith("data/bible/") ? DATA : SHELL;
    const refresh = async () => {
      try {
        const r = await fetch(
          new Request(event.request, { cache: "no-cache" }),
        );
        if (r.ok) {
          const cache = await caches.open(targetCache);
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
        (await (await caches.open(targetCache)).match(event.request)) ||
        (await pending) ||
        new Response(
          JSON.stringify({ error: "오프라인 저장되지 않은 자료입니다." }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ))(),
    );
  } else if (event.request.mode === "navigate")
    event.respondWith(
      caches
        .open(SHELL)
        .then((cache) => cache.match(absolute("index.html")))
        .then((cached) => cached || fetch(event.request)),
    );
  else if (self.KRV_ASSETS.includes(path))
    event.respondWith(
      caches
        .open(SHELL)
        .then((cache) => cache.match(event.request))
        .then((r) => r || fetch(event.request)),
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
            await cache.add(
              new Request(absolute(`data/bible/${i}.json`), {
                cache: "reload",
              }),
            );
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
