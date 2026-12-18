const inboxName = "krv-shared-images-v1";
const incomingKey = "krv-shared-image";
const locationKey = "krv-share-destination";
const validId = /^\d{13}-[a-f0-9-]{36}$/;
const imageUrl = (id) => new URL(`../.shared-image/${id}`, import.meta.url);
let pending;
try { pending = sessionStorage.getItem(incomingKey) ?? undefined; } catch {}

export function hasSharedImage() {
  return Boolean(pending);
}

export async function readSharedImage(id = pending) {
  if (!id || !validId.test(id) || Number(id.slice(0, 13)) <= Date.now()) return null;
  const image = await (await caches.open(inboxName)).match(imageUrl(id));
  return image ? { id, file: await image.blob() } : null;
}

export async function acceptSharedImage(id) {
  if (!await readSharedImage(id)) return false;
  pending = id;
  try { sessionStorage.setItem(incomingKey, id); } catch {}
  return true;
}

export async function clearSharedImage(id) {
  if (pending === id) {
    pending = undefined;
    try { sessionStorage.removeItem(incomingKey); } catch {}
  }
  try { await (await caches.open(inboxName)).delete(imageUrl(id)); } catch {}
}

export function rememberShareDestination({ book, chapter, verse, word }) {
  try { localStorage.setItem(locationKey, JSON.stringify({ book, chapter, verse, word })); } catch {}
}

export function shareDestination() {
  try {
    const target = JSON.parse(localStorage.getItem(locationKey));
    if (target && Number.isInteger(target.book) && target.book >= 0 && target.book < 66 &&
        Number.isInteger(target.chapter) && target.chapter > 0 &&
        Number.isInteger(target.verse) && target.verse > 0 &&
        typeof target.word === "string" && target.word.length <= 100) return target;
  } catch {}
  return null;
}
