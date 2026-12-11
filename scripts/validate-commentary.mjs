import { parseRefs } from "../lib/refs.js";
import { legacyKeywords, parseKeywordId } from "../lib/keyword-ids.js";
import { httpsSourceUrl } from "../lib/source-links.js";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;
const reviewStatuses = ["draft", "pending", "reviewed", "disputed", "correction-needed"];
const claimTypes = ["observation", "background", "interpretation", "application"];

function fields(object, required, optional = []) {
  assert.ok(object && typeof object === "object" && !Array.isArray(object));
  for (const key of required) assert.ok(Object.hasOwn(object, key), `Missing field: ${key}`);
  for (const key of Object.keys(object))
    assert.ok(required.includes(key) || optional.includes(key), `Unknown field: ${key}`);
}

function validateSources(sources) {
  assert.ok(sources && typeof sources === "object" && !Array.isArray(sources));
  for (const [id, source] of Object.entries(sources)) {
    assert.match(id, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
    fields(source, ["kind", "title", "citation"], ["url", "termsUrl"]);
    assert.ok(["handoff", "scripture", "bibliography"].includes(source.kind));
    assert.ok(nonempty(source.title) && nonempty(source.citation));
    for (const field of ["url", "termsUrl"])
      if (Object.hasOwn(source, field)) assert.ok(httpsSourceUrl(source[field]), `Invalid ${field}: ${id}`);
  }
}

function validateClaim(claim, keywordId, bible, sources, ids) {
  fields(claim, ["id", "type", "text", "refs", "sources", "review"]);
  assert.ok(typeof claim.id === "string" && claim.id.startsWith(`${keywordId}-`));
  assert.match(claim.id.slice(keywordId.length + 1), /^f[1-9]\d*$/);
  assert.ok(!ids.has(claim.id), `Duplicate claim ID: ${claim.id}`);
  ids.add(claim.id);
  assert.ok(claimTypes.includes(claim.type) && nonempty(claim.text));
  assert.ok(Array.isArray(claim.refs));
  for (const ref of claim.refs) {
    fields(ref, ["book", "chapter", "first", "last"]);
    assert.ok(Object.values(ref).every(Number.isInteger));
    assert.ok(bible[ref.book], `Invalid book in ${claim.id}`);
    parseRefs(`${ref.chapter}:${ref.first}–${ref.last}`, bible[ref.book].chapters);
  }
  assert.ok(Array.isArray(claim.sources));
  assert.equal(new Set(claim.sources).size, claim.sources.length);
  for (const sourceId of claim.sources)
    assert.ok(typeof sourceId === "string" && Object.hasOwn(sources, sourceId),
      `Unregistered source ${sourceId} in ${claim.id}`);

  const { review } = claim;
  fields(review, ["status"], ["note", "reviewer", "date"]);
  assert.ok(reviewStatuses.includes(review.status));
  if (review.note !== undefined) assert.ok(nonempty(review.note));
  if (review.status === "correction-needed" || review.status === "disputed")
    assert.ok(nonempty(review.note), `Review note required: ${claim.id}`);
  if (["reviewed", "disputed"].includes(review.status)) {
    assert.ok(nonempty(review.reviewer), `Reviewer required: ${claim.id}`);
    assert.match(review.date ?? "", /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(review.date).toISOString().slice(0, 10), review.date);
    const hasScripture = claim.refs.length > 0 &&
      claim.sources.some((id) => sources[id].kind === "scripture");
    const hasBibliography = claim.sources.some((id) => sources[id].kind === "bibliography");
    assert.ok(hasScripture || hasBibliography, `Review evidence required: ${claim.id}`);
    if (claim.type === "background") assert.ok(hasBibliography,
      `External bibliography required for reviewed background: ${claim.id}`);
  } else {
    assert.ok(review.reviewer === undefined && review.date === undefined,
      `Reviewer and date belong to a completed review: ${claim.id}`);
  }
}

export function validateCommentary(d, bible, sources) {
  fields(d, ["version", "book", "chapter", "origin", "keywords"]);
  assert.equal(d.version, 2);
  assert.ok(Number.isInteger(d.book) && bible[d.book]);
  const chapters = bible[d.book].chapters;
  assert.ok(Number.isInteger(d.chapter) && chapters[d.chapter - 1]);
  assert.ok(["human-reviewed", "ai-draft", "ai-reviewed"].includes(d.origin));
  assert.ok(
    Array.isArray(d.keywords) &&
      d.keywords.length >= 3 &&
      d.keywords.length <= 5,
  );
  const keywordIds = new Set(), claimIds = new Set();
  for (const k of d.keywords) {
    fields(k, ["id", "title", "term", "refs", "claims"]);
    const id = parseKeywordId(k.id);
    assert.ok(id && id.book === d.book && id.chapter === d.chapter, `Invalid keyword ID: ${k.id}`);
    assert.ok(!keywordIds.has(k.id), `Duplicate keyword ID: ${k.id}`);
    keywordIds.add(k.id);
    assert.ok(nonempty(k.title));
    assert.ok(
      typeof k.term === "string" &&
        k.term === k.term.trim() &&
        Array.from(k.term).length >= 2 &&
        Array.from(k.term).length <= 6,
    );
    assert.ok(
      chapters[d.chapter - 1].some((v) => v.includes(k.term)),
      `Term absent: ${k.term}`,
    );
    assert.ok(
      Array.isArray(k.claims) && k.claims.length >= 2 && k.claims.length <= 4,
    );
    assert.ok(typeof k.refs === "string" && k.refs.trim());
    parseRefs(k.refs, chapters, d.chapter);
    for (const claim of k.claims) validateClaim(claim, k.id, bible, sources, claimIds);
  }
  for (const slug of legacyKeywords[`${d.book}-${d.chapter}`] ?? [])
    assert.ok(keywordIds.has(`${d.book}-${d.chapter}-${slug}`), `Missing legacy keyword: ${slug}`);
  return true;
}
export async function validateAll() {
  const root = new URL("../", import.meta.url);
  const bible = JSON.parse(
    await readFile(new URL("개역한글_1961.json", root), "utf8"),
  );
  const index = JSON.parse(
    await readFile(new URL("data/commentary/index.json", root), "utf8"),
  );
  const sources = JSON.parse(
    await readFile(new URL("data/commentary/sources.json", root), "utf8"),
  );
  validateSources(sources);
  let n = 0;
  let claims = 0;
  for (const [book, chapters] of Object.entries(index))
    for (const chapter of chapters) {
      const d = JSON.parse(
        await readFile(
          new URL(`data/commentary/${book}/${chapter}.json`, root),
          "utf8",
        ),
      );
      assert.equal(d.book, Number(book));
      assert.equal(d.chapter, chapter);
      validateCommentary(d, bible, sources);
      n += d.keywords.length;
      claims += d.keywords.reduce((sum, word) => sum + word.claims.length, 0);
    }
  const actual = [];
  for (const b of await readdir(new URL("data/commentary/", root), {
    withFileTypes: true,
  }))
    if (b.isDirectory())
      for (const f of await readdir(
        new URL(`data/commentary/${b.name}/`, root),
      ))
        actual.push(`${b.name}/${f}`);
  const expected = Object.entries(index).flatMap(([b, cs]) =>
    cs.map((c) => `${b}/${c}.json`),
  );
  assert.deepEqual(actual.sort(), expected.sort());
  console.log(`Validated ${expected.length} chapters, ${n} keywords, ${claims} claims`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await validateAll();
