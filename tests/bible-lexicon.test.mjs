import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { catalog } from "../features/bible-lexicon/catalog.js";
import {
  findByOriginal, findByPassage, findByPronunciation, getLexiconEntry, getLexiconSource, languages,
} from "../features/bible-lexicon/index.js";
import { validateLexicon } from "../features/bible-lexicon/validate.js";

async function readData(path) {
  return JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), "utf8"));
}

const [books, ruth, john] = await Promise.all([
  readData("books.json"),
  readData("bible/7.json"),
  readData("bible/42.json"),
]);
const verseCounts = { 7: ruth.chapters.map((chapter) => chapter.length), 42: john.chapters.map((chapter) => chapter.length) };

test("pilot entries have valid passages, licensed sources and the recorded review status", () => {
  assert.equal(books[7].name, "룻기");
  assert.equal(books[42].name, "요한복음");
  assert.deepEqual(Object.keys(languages), ["he", "arc", "grc"]);
  validateLexicon(catalog, verseCounts);
  assert.equal(catalog.entries.length, 18);
  const reviewedIds = new Set(["he-h3671", "he-h5275"]);
  for (const { id, language, review, occurrences } of catalog.entries) {
    assert.equal(review.status, reviewedIds.has(id) ? "reviewed" : "pending");
    assert.ok(occurrences.every(({ ref }) => language === "he"
      ? ref.book === 7
      : language === "grc" && ref.book === 42 && ref.chapter === 20 && ref.first >= 11 && ref.last <= 18));
  }
  for (let chapter = 1; chapter <= books[7].chapters; chapter++) {
    assert.ok(findByPassage({ book: 7, chapter, first: 1, last: verseCounts[7][chapter - 1] }).length);
  }
  for (let verse = 11; verse <= 18; verse++) {
    assert.ok(findByPassage({ book: 42, chapter: 20, first: verse, last: verse }).length);
  }
});

test("new Ruth entries expose exactly the attested forms and passages", () => {
  const expected = [
    ["he-h3671", "H3671", [[2, 12, "כְּנָפָיו"], [3, 9, "כְנָפֶךָ"]]],
    ["he-h5275", "H5275", [[4, 7, "נַעֲלוֹ"], [4, 8, "נַעֲלוֹ"]]],
  ];
  for (const [id, locator, forms] of expected) {
    const entry = getLexiconEntry(id);
    assert.equal(entry.review.reviewer, "Claude Code (CC)");
    assert.equal(entry.review.date, "2026-12-11");
    assert.deepEqual(entry.evidence, { sourceId: "oshb-strong", locator });
    assert.deepEqual(entry.occurrences.map(({ ref, form }) => [ref.chapter, ref.first, form]), forms);
    for (const [chapter, verse, form] of forms) {
      const passage = { book: 7, chapter, first: verse, last: verse };
      const hits = findByPassage(passage).filter(({ entry }) => entry.id === id);
      assert.deepEqual(hits.flatMap(({ occurrences }) => occurrences.map(({ form }) => form)), [form]);
      assert.deepEqual(hits[0].occurrences[0].evidence, { sourceId: "oshb-ruth", locator: `Ruth ${chapter}:${verse}` });
      assert.ok(findByOriginal(form).includes(entry));
    }
  }
  assert.match(getLexiconEntry("he-h5275").occurrences[0].meaning, /^모든 것을 무르거나 /);
  for (const [chapter, verse] of [[2, 11], [2, 13], [3, 8], [3, 10], [4, 6], [4, 9]]) {
    const hits = findByPassage({ book: 7, chapter, first: verse, last: verse });
    assert.ok(!hits.some(({ entry }) => expected.some(([id]) => id === entry.id)));
  }
});

test("original spelling lookup matches a lemma and inflections without changing display text", () => {
  const goel = getLexiconEntry("he-h1350");
  assert.equal(goel.lemma, "גָּאַל");
  assert.deepEqual(findByOriginal("גאל"), [goel]);
  assert.deepEqual(findByOriginal("גֹאֵ֖ל"), [goel]);
  assert.deepEqual(findByOriginal("γαλ", { language: "he" }), []);
  const lord = getLexiconEntry("grc-g2962");
  assert.deepEqual(findByOriginal(" ΚΥΡΙΟΣ "), [lord]);
  assert.deepEqual(findByOriginal("κύριόν".normalize("NFD")), [lord]);
  assert.deepEqual(findByOriginal("Κύριε", { language: "he" }), []);
  assert.equal(getLexiconEntry("missing"), null);
  assert.equal(getLexiconSource("__proto__"), null);
});

test("pronunciation lookup handles variants, Unicode, explicit prefixes and duplicate forms", () => {
  const rabboni = getLexiconEntry("grc-g4462");
  assert.equal(rabboni.language, "grc");
  assert.equal(rabboni.originLanguage, "arc");
  assert.deepEqual(findByOriginal("Ῥαββουνί"), [rabboni]);
  assert.deepEqual(findByPronunciation("랍 오-니".normalize("NFD")), [rabboni]);
  assert.deepEqual(findByPronunciation("라부니"), [rabboni]);
  assert.deepEqual(findByPronunciation("랍오니", { language: "arc" }), []);
  assert.deepEqual(findByPronunciation("랍오"), []);
  assert.deepEqual(findByPronunciation("랍오", { prefix: true }), [rabboni]);
  assert.deepEqual(findByPronunciation(" — ", { prefix: true }), []);
  assert.deepEqual(findByPronunciation("고엘"), [getLexiconEntry("he-h1350")]);
  assert.deepEqual(findByPronunciation("클라이에이스"), [getLexiconEntry("grc-g2799")]);
});

test("passage lookup returns matching occurrences and preserves same-verse forms", () => {
  const john16 = { book: 42, chapter: 20, first: 16, last: 16 };
  const [rabboni, teacher] = findByPassage(john16);
  assert.deepEqual(rabboni.occurrences.map(({ ref, form }) => [ref, form]), [[john16, "Ραββουνι"]]);
  assert.equal(teacher.occurrences[0].form, "Διδάσκαλε");
  assert.match(getLexiconSource(rabboni.occurrences[0].evidence.sourceId).title, /SBL Edition/);

  const john11 = { ...john16, first: 11, last: 11 };
  const crying = findByPassage(john11).find(({ entry }) => entry.id === "grc-g2799");
  assert.deepEqual(crying.occurrences.map(({ form }) => form), ["κλαίουσα", "ἔκλαιεν"]);
  assert.equal(crying.entry.occurrences.length, 4);
  const john13to15 = { ...john16, first: 13, last: 15 };
  assert.deepEqual(
    findByPassage(john13to15).find(({ entry }) => entry.id === "grc-g2962").occurrences.map(({ form }) => form),
    ["κύριόν", "Κύριε"],
  );
  assert.deepEqual(findByPassage({ ...john16, chapter: 19 }), []);
  assert.deepEqual(findByPassage({ ...john16, last: 15 }), []);
  assert.deepEqual(findByPassage({ ...john16, book: "42" }), []);
  assert.deepEqual(findByPassage(null), []);
  assert.throws(() => { rabboni.occurrences[0].ref.last = 20; }, TypeError);
});

test("validation rejects duplicate forms, invalid refs and incomplete evidence or review", () => {
  const changeEntry = (change) => (sample) => change(sample.entries[0]);
  const invalid = [
    (sample) => sample.entries.push(sample.entries[0]),
    (sample) => { sample.sources["oshb-ruth"].termsUrl = "javascript:void(0)"; },
    changeEntry((entry) => { entry.language = "en"; }),
    changeEntry((entry) => { entry.originLanguage = "he"; }),
    changeEntry((entry) => { entry.lemma = "ἅπτω"; }),
    changeEntry((entry) => { entry.pronunciation = "shuv"; }),
    changeEntry((entry) => { entry.evidence.sourceId = "oshb-ruth"; }),
    changeEntry((entry) => { entry.evidence.locator = ""; }),
    changeEntry((entry) => { entry.occurrences[0].ref.last = 999; }),
    changeEntry((entry) => { entry.occurrences[0].ref.first = 0; }),
    changeEntry((entry) => { entry.occurrences[0].evidence.sourceId = "missing"; }),
    changeEntry((entry) => entry.occurrences.push(entry.occurrences[0])),
    changeEntry((entry) => { entry.review.status = "reviewed"; }),
    changeEntry((entry) => { entry.review = { status: "reviewed", reviewer: "검토자", date: "2026-02-30", note: "형태 확인" }; }),
  ];
  for (const mutate of invalid) {
    const sample = structuredClone(catalog);
    mutate(sample);
    assert.throws(() => validateLexicon(sample, verseCounts), Error, mutate.toString());
  }
  const reviewed = structuredClone(catalog);
  reviewed.entries[0].review = { status: "reviewed", reviewer: "검토자", date: "2026-12-09", note: "형태 확인" };
  validateLexicon(reviewed, verseCounts);
});
