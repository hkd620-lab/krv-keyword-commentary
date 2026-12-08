import { keywordHref, legacyKeywordId, parseKeywordId } from "./keyword-ids.js";

const KEY = "krv-reading-v2";
const LEGACY_KEY = "krv-reading-v1";
export const READING_VERSION = 2;

function fromLegacyId(id) {
  if (typeof id !== "string") return null;
  const match = /^(0|[1-9]\d?)-([1-9]\d{0,2})-([0-4])$/.exec(id);
  return match ? legacyKeywordId(+match[1], +match[2], +match[3]) : null;
}

function normalizeLast(last, legacy) {
  if (!last || typeof last.href !== "string") return null;
  const { b, c, href } = last;
  if (!Number.isInteger(b) || b < 0 || b >= 66 ||
      !Number.isInteger(c) || c < 1 || c > 150) return null;
  const base = `#b-${b}-${c}`;
  if (href === base) return { b, c, href };
  if (!href.startsWith(`${base}-`)) return null;
  const suffix = href.slice(base.length);
  const verse = /^-v([1-9]\d{0,2})(?:-([1-9]\d{0,2}))?$/.exec(suffix);
  if (verse && +verse[1] <= +(verse[2] ?? verse[1]) && +(verse[2] ?? verse[1]) <= 176)
    return { b, c, href };
  const oldKeyword = legacy && /^-k([0-4])$/.exec(suffix);
  if (oldKeyword) {
    const id = legacyKeywordId(b, c, +oldKeyword[1]);
    return { b, c, href: id ? keywordHref(id) : base };
  }
  if (suffix.startsWith("-kw-") && parseKeywordId(`${b}-${c}-${suffix.slice(4)}`))
    return { b, c, href };
  return null;
}

function ids(value, legacy, limit) {
  if (!Array.isArray(value)) return [];
  const valid = legacy
    ? value.map(fromLegacyId).filter(Boolean)
    : value.filter((id) => parseKeywordId(id));
  return [...new Set(valid)].slice(0, limit);
}

export function sanitizeState(raw) {
  const legacy = raw?.version === 1;
  const source = legacy || raw?.version === READING_VERSION ? raw : {};
  return {
    version: READING_VERSION,
    last: normalizeLast(source.last, legacy),
    completed: ids(source.completed, legacy, 10000),
    favorites: ids(source.favorites, legacy, 1000),
    fontSize: ["small", "medium", "large"].includes(source.fontSize)
      ? source.fontSize
      : "medium",
  };
}

function parseStored(storage, key) {
  const value = storage.getItem(key);
  if (value == null) return { data: null, corrupt: false };
  try {
    return { data: JSON.parse(value), corrupt: false };
  } catch {
    return { data: null, corrupt: true };
  }
}

export function readState(getStorage = () => globalThis.localStorage) {
  try {
    const storage = getStorage();
    const current = parseStored(storage, KEY);
    if (current.data?.version === READING_VERSION)
      return { state: sanitizeState(current.data), available: true };
    if (current.data?.version > READING_VERSION)
      return { state: sanitizeState(null), available: false };
    const legacy = parseStored(storage, LEGACY_KEY);
    return {
      state: sanitizeState(legacy.data?.version === 1 ? legacy.data : null),
      available: legacy.data?.version === 1 || !(current.corrupt || legacy.corrupt),
    };
  } catch {
    return { state: sanitizeState(null), available: false };
  }
}

export function writeState(state, getStorage = () => globalThis.localStorage) {
  try {
    const storage = getStorage();
    if (parseStored(storage, KEY).data?.version > READING_VERSION) return false;
    // Leave v1 intact as a fallback if writing v2 fails or an older app is open.
    storage.setItem(KEY, JSON.stringify(sanitizeState(state)));
    return true;
  } catch {
    return false;
  }
}
