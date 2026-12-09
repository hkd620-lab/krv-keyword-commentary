import { visualAssets, visualCandidates, visualCategories } from "./catalog.js";

export { visualCategories, visualDepictions, visualLicenses } from "./catalog.js";

export const normalizeVisualTag = (tag) =>
  tag.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();

function validSelection({ book, chapter, first, last }) {
  if (!Number.isSafeInteger(book) || book < 0 ||
      !Number.isSafeInteger(chapter) || chapter < 1) return false;
  if (first === undefined && last === undefined) return true;
  return Number.isSafeInteger(first) && Number.isSafeInteger(last) &&
    first >= 1 && last >= first;
}

function overlaps(ref, selection) {
  return ref.book === selection.book &&
    ref.chapter === selection.chapter &&
    (selection.first === undefined ||
      (ref.first <= selection.last && ref.last >= selection.first));
}

function lookup(entries, { reference, tag, category }) {
  if (reference !== undefined &&
      (!reference || !validSelection(reference))) return [];
  if (category !== undefined && !Object.hasOwn(visualCategories, category)) return [];

  let normalizedTag;
  if (tag !== undefined) {
    if (typeof tag !== "string") return [];
    normalizedTag = normalizeVisualTag(tag);
    if (!normalizedTag) return [];
  }

  return entries.filter((entry) =>
    (category === undefined || entry.category === category) &&
    (normalizedTag === undefined ||
      entry.tags.some((value) => normalizeVisualTag(value) === normalizedTag)) &&
    (reference === undefined || entry.refs.some((ref) => overlaps(ref, reference))));
}

/** Finds records with licensed media. Editorial review is reported on each record. */
export function findVisuals(filters = {}) {
  return lookup(visualAssets, filters);
}

/** Finds candidate records for editorial use. Candidates carry no media files. */
export function findVisualCandidates(filters = {}) {
  return lookup(visualCandidates, filters);
}

const localFiles = new Set(visualAssets.flatMap(({ media }) => media.map(({ file }) => file)));

/** Resolves a catalog media filename relative to this module, including on project Pages. */
export function getVisualMediaUrl(file) {
  return localFiles.has(file) ? new URL(`./assets/${file}`, import.meta.url).href : null;
}
