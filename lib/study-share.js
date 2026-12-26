const inboxName = "krv-shared-images-v1";
const incomingKey = "krv-shared-image";
const locationKey = "krv-share-destination";
const validId = /^\d{13}-[a-f0-9-]{36}$/;
const shareUrl = ({ kind, id }) => new URL(`../.shared-${kind}/${id}`, import.meta.url);
let pending;
try {
  const token = sessionStorage.getItem(incomingKey);
  if (token) {
    const [kind, id] = token.split("/");
    pending = id ? { kind, id } : { kind: "image", id: token };
  }
} catch {}

export function hasStudyShare() {
  return Boolean(pending);
}

export async function readStudyShare(share = pending) {
  if (!share || !["image", "answer", "gemini"].includes(share.kind) ||
      !validId.test(share.id) || Number(share.id.slice(0, 13)) <= Date.now()) return null;
  const entry = await (await caches.open(inboxName)).match(shareUrl(share));
  if (!entry) return null;
  const value = share.kind === "image" ? await entry.blob() : await entry.text();
  return { ...share, value };
}

export async function acceptStudyShare(kind, id) {
  const share = { kind, id };
  if (!await readStudyShare(share)) return false;
  pending = share;
  try { sessionStorage.setItem(incomingKey, `${kind}/${id}`); } catch {}
  return true;
}

export async function clearStudyShare(share) {
  if (pending?.id === share.id && pending.kind === share.kind) {
    pending = undefined;
    try { sessionStorage.removeItem(incomingKey); } catch {}
  }
  try { await (await caches.open(inboxName)).delete(shareUrl(share)); } catch {}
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
