import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import {
  findVisualCandidates, findVisuals, getVisualMediaUrl, visualCategories, visualLicenses,
} from "../features/bible-visuals/index.js";
import { validateVisualCatalog } from "../features/bible-visuals/validate.js";

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const bible = await read("../개역한글_1961.json");
const books = await read("../data/books.json");
const ids = (entries) => entries.map(({ id }) => id);

test("visual metadata validates against the Bible and the book index", () => {
  assert.ok(validateVisualCatalog(bible));
  assert.equal(books[7].name, "룻기");
  assert.equal(books[42].name, "요한복음");
  assert.deepEqual(
    new Set([...findVisuals(), ...findVisualCandidates()].map(({ category }) => category)),
    new Set(Object.keys(visualCategories)),
  );
});

test("visual searches match chapter and overlapping verse ranges once per entry", () => {
  assert.deepEqual(ids(findVisuals({ reference: { book: 7, chapter: 2 } })), [
    "ruth-gleaning-sculpture", "cultivated-barley-field", "bethlehem-skyline", "ruth-boaz-comic",
  ]);
  assert.deepEqual(ids(findVisuals({ reference: { book: 7, chapter: 2, first: 6, last: 10 } })), [
    "ruth-boaz-comic",
  ]);
  assert.deepEqual(findVisuals({ reference: { book: 7, chapter: 2, first: 8, last: 9 } }), []);
  assert.deepEqual(ids(findVisuals({ reference: { book: 42, chapter: 20, first: 11, last: 18 } })), [
    "mary-magdalene-woodcut",
  ]);
  assert.deepEqual(findVisuals({ reference: { book: 42, chapter: 20, first: 18, last: 18 } }), []);
  for (const reference of [
    null,
    { book: "7", chapter: 2 },
    { book: 7, chapter: 0, first: 1, last: 1 },
    { book: 7, chapter: 2, first: 1 },
    { book: 7, chapter: 2, first: 4, last: 3 },
  ]) assert.deepEqual(findVisuals({ reference }), []);
});

test("visual tag and category filters combine with the selected passage", () => {
  assert.deepEqual(ids(findVisuals({ tag: "  이삭    줍기 ".normalize("NFD") })), [
    "ruth-gleaning-sculpture", "cultivated-barley-field", "ruth-boaz-comic",
  ]);
  assert.deepEqual(ids(findVisuals({
    tag: "보리",
    category: "plant",
    reference: { book: 7, chapter: 1, first: 19, last: 22 },
  })), ["cultivated-barley-field"]);
  assert.deepEqual(findVisuals({ tag: "이삭" }), []);
  assert.deepEqual(findVisuals({ tag: " " }), []);
  assert.deepEqual(findVisuals({ category: "toString" }), []);
});

test("unapproved candidates have source notes and expose no display media", () => {
  assert.deepEqual(findVisuals({ category: "map" }), []);
  const [map] = findVisualCandidates({ tag: "모압", reference: { book: 7, chapter: 1 } });
  assert.equal(map.id, "moab-bethlehem-map");
  assert.match(map.review.note, /역사 지리/);
  assert.match(map.sources[0].rightsNote, /ODbL/);
  const [generated] = findVisualCandidates({ tag: "ai", category: "tabernacle" });
  assert.equal(generated.ai, "generated");
  assert.match(generated.review.note, /승인/);
  assert.ok(findVisualCandidates().every((entry) =>
    entry.review.status === "blocked" && !Object.hasOwn(entry, "media")));
  assert.ok(Object.isFrozen(findVisuals()[0].media[0].rights));
});

test("every licensed image resolves locally and the two comic panels retain original bytes", async () => {
  const directory = new URL("../features/bible-visuals/assets/", import.meta.url);
  const allMedia = findVisuals().flatMap(({ media }) => media);
  const panelHashes = new Map([
    ["ruth-boaz-panel-1.jpg", "d0d29d8594a7a5820be7b73fe333d9ad3aab52a7"],
    ["ruth-boaz-panel-2.jpg", "2e94f9ef528b42c2209b814c095fb79cd1fe57a5"],
  ]);
  assert.deepEqual((await readdir(directory)).sort(), allMedia.map(({ file }) => file).sort());
  for (const { file, rights, source, alt } of allMedia) {
    assert.ok(alt);
    assert.ok(source.credit);
    assert.ok(visualLicenses[rights.license].url);
    assert.equal(getVisualMediaUrl(file), new URL(file, directory).href);
    const bytes = await readFile(new URL(getVisualMediaUrl(file)));
    assert.deepEqual(bytes.subarray(0, 2), Buffer.from([0xff, 0xd8]));
    assert.deepEqual(bytes.subarray(-2), Buffer.from([0xff, 0xd9]));
    if (panelHashes.has(file))
      assert.equal(createHash("sha1").update(bytes).digest("hex"), panelHashes.get(file));
  }
  for (const file of ["missing.jpg", "../ruth-boaz-panel-1.jpg", "https://example.org/image.jpg"])
    assert.equal(getVisualMediaUrl(file), null);
});

test("visual validation rejects invalid passages, licensing, metadata and candidate files", () => {
  const invalidAssets = [
    (entry) => { entry.refs[0].last = 999; },
    (entry) => { entry.refs[0].book = 66; },
    (entry) => { entry.refs[0].first = 0; },
    (entry) => entry.refs.push(entry.refs[0]),
    (entry) => entry.tags.push(entry.tags[0].normalize("NFD")),
    (entry) => { entry.category = "unregistered"; },
    (entry) => { entry.ai = "unknown"; },
    (entry) => { entry.review.status = "reviewed"; },
    (entry) => { entry.media[0].alt = " "; },
    (entry) => { entry.media[0].file = "../unknown.jpg"; },
    (entry) => { entry.media[0].source.credit = ""; },
    (entry) => { entry.media[0].source.url = "javascript:alert(1)"; },
    (entry) => { entry.media[0].rights.license = "CC-BY-NC-ND-4.0"; },
    (entry) => { entry.media[0].rights.verifiedOn = "2026-02-30"; },
    (entry) => { entry.media[0].rights.evidenceUrl = "http://example.org"; },
  ];
  for (const mutate of invalidAssets) {
    const assets = structuredClone(findVisuals());
    mutate(assets[0]);
    assert.throws(() => validateVisualCatalog(bible, { assets }));
  }
  const assets = structuredClone(findVisuals());
  const comic = assets.find(({ category }) => category === "comic");
  comic.media.pop();
  assert.throws(() => validateVisualCatalog(bible, { assets }), /comic panels/);
  const candidates = structuredClone(findVisualCandidates());
  candidates[0].id = assets[0].id;
  assert.throws(() => validateVisualCatalog(bible, { candidates }), /duplicate ID/);
  candidates[0].id = "separate-candidate";
  candidates[0].media = [];
  assert.throws(() => validateVisualCatalog(bible, { candidates }), /must not include media/);
  delete candidates[0].media;
  candidates[0].review.note = "";
  assert.throws(() => validateVisualCatalog(bible, { candidates }), /missing note/);
});
