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
    "mary-magdalene-tomb-tissot", "mary-magdalene-woodcut",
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

test("threshing floor and tomb images appear only in the depicted passages", () => {
  const at = (book, chapter, first) => findVisuals({ reference: { book, chapter, first, last: first } });
  for (const verse of [6, 8, 9, 10]) assert.deepEqual(at(7, 3, verse), []);
  const [ruth] = at(7, 3, 7);
  assert.equal(ruth.id, "ruth-threshing-floor");
  assert.equal(ruth.media[0].rights.license, "CC-BY-SA-3.0");
  assert.match(ruth.media[0].alt, /덮개 끝에 손을 댄다\.$/);
  for (const verse of [11, 18]) assert.deepEqual(at(42, 20, verse), []);
  for (const verse of [12, 13]) assert.deepEqual(ids(at(42, 20, verse)), ["mary-magdalene-tomb-tissot"]);
  for (const verse of [14, 15, 16, 17]) assert.deepEqual(ids(at(42, 20, verse)), ["mary-magdalene-woodcut"]);
  const [tissot] = at(42, 20, 12);
  assert.equal(tissot.media[0].rights.license, "PDM-1.0");
  for (const entry of [ruth, tissot]) {
    assert.equal(entry.review.reviewer, "Claude Code (CC)");
    assert.equal(entry.review.date, "2026-12-11");
  }
  const reviewedIds = new Set([ruth.id, tissot.id]);
  for (const { id, review } of findVisuals()) {
    assert.equal(review.status, reviewedIds.has(id) ? "reviewed" : "pending");
  }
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

test("Matthew 2:1 serves the same Bethlehem photo verified on the tablet", async () => {
  const photosAt = (verse) => findVisuals({
    reference: { book: 39, chapter: 2, first: verse, last: verse },
    tag: "베들레헴",
    category: "place-photo",
  });
  const [photo] = photosAt(1);
  assert.deepEqual(ids(photosAt(1)), ["bethlehem-skyline"]);
  assert.deepEqual(photosAt(5), []);
  const bytes = await readFile(new URL(getVisualMediaUrl(photo.media[0].file)));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),
    "906b33652353886598767dca26832b1fb7536e3e56c58a45585d7931e9e218c3");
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

test("every catalogued image resolves locally and originals match source checksums", async () => {
  const directory = new URL("../features/bible-visuals/assets/", import.meta.url);
  const allMedia = findVisuals().flatMap(({ media }) => media);
  const originalHashes = new Map([
    ["ruth-boaz-panel-1.jpg", "d0d29d8594a7a5820be7b73fe333d9ad3aab52a7"],
    ["ruth-boaz-panel-2.jpg", "2e94f9ef528b42c2209b814c095fb79cd1fe57a5"],
    ["ruth-threshing-floor.jpg", "c0e1c72772b2ae72e6c8f485b56b700020490f3f"],
    ["mary-magdalene-tomb-tissot.jpg", "a5e63ad733db149b64ef58ca111cbb50c0150f03"],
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
    if (originalHashes.has(file))
      assert.equal(createHash("sha1").update(bytes).digest("hex"), originalHashes.get(file));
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
