const KEY = "krv-reading-v1";
const validId = (s) =>
  typeof s === "string" &&
  /^(?:[0-9]|[1-5][0-9]|6[0-5])-(?:[1-9]|[1-9][0-9]|1[0-4][0-9]|150)-[0-4]$/.test(
    s,
  );
const validLocation = (last) =>
  last &&
  Number.isInteger(last.b) &&
  last.b >= 0 &&
  last.b < 66 &&
  Number.isInteger(last.c) &&
  last.c >= 1 &&
  last.c <= 150 &&
  typeof last.href === "string" &&
  new RegExp(
    `^#b-${last.b}-${last.c}(?:-k[0-4]|-v[1-9]\\d{0,2}(?:-[1-9]\\d{0,2})?)?$`,
  ).test(last.href);
export function sanitizeState(raw) {
  const defaults = {
    version: 1,
    last: null,
    completed: [],
    favorites: [],
    fontSize: "medium",
  };
  if (!raw || typeof raw !== "object" || raw.version !== 1) return defaults;
  return {
    version: 1,
    last: validLocation(raw.last)
      ? { b: raw.last.b, c: raw.last.c, href: raw.last.href }
      : null,
    completed: Array.isArray(raw.completed)
      ? [...new Set(raw.completed.filter(validId))].slice(0, 10000)
      : [],
    favorites: Array.isArray(raw.favorites)
      ? [...new Set(raw.favorites.filter(validId))].slice(0, 1000)
      : [],
    fontSize: ["small", "medium", "large"].includes(raw.fontSize)
      ? raw.fontSize
      : "medium",
  };
}
export function readState(getStorage = () => globalThis.localStorage) {
  try {
    return {
      state: sanitizeState(JSON.parse(getStorage().getItem(KEY))),
      available: true,
    };
  } catch {
    return { state: sanitizeState(null), available: false };
  }
}
export function writeState(state, getStorage = () => globalThis.localStorage) {
  try {
    getStorage().setItem(KEY, JSON.stringify(sanitizeState(state)));
    return true;
  } catch {
    return false;
  }
}
