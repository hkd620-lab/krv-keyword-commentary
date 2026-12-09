import { sermonNoteFields } from "./sermon-storage.js";

const prefix = "krv-sermon-draft-v1:";
const browserStores = ["sessionStorage", "localStorage"];
const memory = new Map();

function warnBeforeClosing(event) {
  event.preventDefault();
  event.returnValue = "";
}

function forgetMemory(id) {
  memory.delete(id);
  if (!memory.size) window.removeEventListener("beforeunload", warnBeforeClosing);
}

function readFrom(storageName, key) {
  try {
    return window[storageName].getItem(key);
  } catch {
    return null;
  }
}

function readFields(fields) {
  return Object.entries(sermonNoteFields).every(([key, limit]) =>
    typeof fields?.[key] === "string" && fields[key].length <= (key === "date" ? 16 : limit));
}

export function readSermonDraft(id) {
  if (typeof id !== "string" || !/^[a-f\d]{32}$/.test(id)) return null;
  const key = prefix + id;
  const candidates = [memory.get(id), ...browserStores.map((store) => readFrom(store, key))];
  let newest = null;
  for (const saved of candidates) {
    if (!saved) continue;
    try {
      const draft = JSON.parse(saved);
      if (draft.id === id && Number.isFinite(draft.updatedAt) &&
          readFields(draft.values) && readFields(draft.baseline) &&
          (draft.original === null ||
            (/^[a-f\d]{32}$/.test(draft.original?.id) && readFields(draft.original))) &&
          (!newest || draft.updatedAt > newest.updatedAt))
        newest = draft;
    } catch {
      // The other browser store may still have a readable copy.
    }
  }
  return newest;
}

export function listSermonDrafts() {
  const ids = new Set(memory.keys());
  for (const storageName of browserStores) {
    try {
      const storage = window[storageName];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) ids.add(key.slice(prefix.length));
      }
    } catch {
      // Continue with the stores available in this browser.
    }
  }
  return [...ids].map(readSermonDraft).filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function writeSermonDraft(draft) {
  const key = prefix + draft.id;
  const saved = JSON.stringify(draft);
  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      window[storageName].setItem(key, saved);
    } catch {
      continue;
    }
    if (storageName === "localStorage") {
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // The draft was already saved in localStorage.
      }
    }
    forgetMemory(draft.id);
    return storageName;
  }
  memory.set(draft.id, saved);
  window.addEventListener("beforeunload", warnBeforeClosing);
  return "memory";
}

export function removeSermonDraft(draft) {
  const key = prefix + draft.id;
  const closing = JSON.stringify(draft);
  if (JSON.stringify(readSermonDraft(draft.id)) !== closing) return;
  for (const storageName of browserStores) {
    try {
      const storage = window[storageName];
      const stored = JSON.parse(storage.getItem(key));
      if (stored && stored.updatedAt <= draft.updatedAt) storage.removeItem(key);
    } catch {
      // An inaccessible store can be checked again on the next visit.
    }
  }
  forgetMemory(draft.id);
}
