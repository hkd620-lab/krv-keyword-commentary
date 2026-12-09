import { catalog, languages } from "./catalog.js";

export { languages };

const entriesById = new Map();
const entriesByOriginal = new Map();
const entriesByPronunciation = new Map();
const occurrencesByChapter = new Map();

function originalKey(value) {
  return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replaceAll("ς", "σ").trim();
}

function pronunciationKey(value) {
  return value.normalize("NFC").replace(/[\s\p{Dash_Punctuation}]/gu, "");
}

function addToIndex(index, key, entry) {
  if (!index.has(key)) index.set(key, new Set());
  index.get(key).add(entry);
}

function chapterKey({ book, chapter }) {
  return `${book}:${chapter}`;
}

for (const entry of catalog.entries) {
  entriesById.set(entry.id, entry);
  addToIndex(entriesByOriginal, originalKey(entry.lemma), entry);
  for (const pronunciation of [entry.pronunciation, ...(entry.pronunciationAliases ?? [])]) {
    addToIndex(entriesByPronunciation, pronunciationKey(pronunciation), entry);
  }
  for (const occurrence of entry.occurrences) {
    addToIndex(entriesByOriginal, originalKey(occurrence.form), entry);
    addToIndex(entriesByPronunciation, pronunciationKey(occurrence.pronunciation), entry);
    const key = chapterKey(occurrence.ref);
    if (!occurrencesByChapter.has(key)) occurrencesByChapter.set(key, []);
    occurrencesByChapter.get(key).push({ entry, occurrence });
  }
}

export function getLexiconEntry(id) {
  return entriesById.get(id) ?? null;
}

export function getLexiconSource(id) {
  return Object.hasOwn(catalog.sources, id) ? catalog.sources[id] : null;
}

export function findByOriginal(query, { language } = {}) {
  const key = typeof query === "string" ? originalKey(query) : "";
  if (!key) return [];
  return [...(entriesByOriginal.get(key) ?? [])].filter(
    (entry) => language === undefined || entry.language === language,
  );
}

export function findByPronunciation(query, { language, prefix = false } = {}) {
  const key = typeof query === "string" ? pronunciationKey(query) : "";
  if (!key) return [];

  const matches = new Set(entriesByPronunciation.get(key));
  if (prefix) {
    for (const [pronunciation, entries] of entriesByPronunciation) {
      if (!pronunciation.startsWith(key)) continue;
      for (const entry of entries) matches.add(entry);
    }
  }
  return [...matches].filter((entry) => language === undefined || entry.language === language);
}

export function isPassageRange(ref) {
  if (!ref) return false;
  const { book, chapter, first, last } = ref;
  return [book, chapter, first, last].every(Number.isSafeInteger)
    && book >= 0 && chapter >= 1 && first >= 1 && last >= first;
}

export function findByPassage(ref) {
  if (!isPassageRange(ref)) return [];

  const matches = new Map();
  for (const { entry, occurrence } of occurrencesByChapter.get(chapterKey(ref)) ?? []) {
    if (occurrence.ref.last < ref.first || occurrence.ref.first > ref.last) continue;
    if (!matches.has(entry)) matches.set(entry, []);
    matches.get(entry).push(occurrence);
  }
  return [...matches].map(([entry, occurrences]) => ({ entry, occurrences }));
}
