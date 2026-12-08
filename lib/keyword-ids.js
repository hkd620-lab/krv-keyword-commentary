// The positions used by the first public release. Keep this list in its
// original order even if a chapter's displayed keywords are reordered.
export const legacyKeywords = Object.freeze({
  "7-1": Object.freeze(["moab", "return", "my-god", "mara"]),
  "7-2": Object.freeze(["gleaning", "by-chance", "wings", "redeemer"]),
  "7-3": Object.freeze(["threshing-floor", "garment", "worthy-woman", "nearer-relative"]),
  "7-4": Object.freeze(["city-gate", "sandal", "witnesses", "obed"]),
});

export function parseKeywordId(id) {
  if (typeof id !== "string" || id.length > 64) return null;
  const match = /^(0|[1-9]\d?)-([1-9]\d{0,2})-([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(id);
  if (!match || +match[1] > 65 || +match[2] > 150) return null;
  return { book: +match[1], chapter: +match[2], slug: match[3] };
}

export function legacyKeywordId(book, chapter, position) {
  if (!Number.isInteger(position) || position < 0) return null;
  const slug = legacyKeywords[`${book}-${chapter}`]?.[position];
  return slug ? `${book}-${chapter}-${slug}` : null;
}

export function keywordHref(id) {
  const { book, chapter, slug } = parseKeywordId(id);
  return `#b-${book}-${chapter}-kw-${slug}`;
}
