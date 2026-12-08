import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRefs } from "../lib/refs.js";
import { countByChapter, countBook, rankBooks } from "../lib/count.js";
const chapters = [["모압 모압", "룻", "가"], ["나", "모압", "다"], ["끝"]];
const positions = (r) =>
  parseRefs(r, chapters).map((x) => `${x.chapter}:${x.verse}`);
test("refs: hyphen, en dash, multi chapter, inherited chapter and deduplication", () => {
  assert.deepEqual(positions("1:1–2, 2:2-3"), ["1:1", "1:2", "2:2", "2:3"]);
  assert.deepEqual(positions("1:3–2:2; 3:1"), ["1:3", "2:1", "2:2", "3:1"]);
  assert.deepEqual(positions("1:1-2, 2, 3"), ["1:1", "1:2", "1:3"]);
  assert.equal(parseRefs("2", chapters, 2)[0].text, "모압");
});
test("refs rejects malformed, zero, missing, reversed, unsafe ranges", () => {
  for (const s of [
    "",
    "1:0",
    "0:1",
    "1:4",
    "4:1",
    "1:3-1",
    "2:1-1:2",
    "1:1-999999:1",
    "1:1,",
    "1:1 x",
    "1.2:1",
    "999999999999999999:1",
  ])
    assert.throws(() => parseRefs(s, chapters), s);
});
test("counts verses once, retains zero chapters, literal text and stable tie order", () => {
  assert.deepEqual(countByChapter(chapters, "모압"), [1, 1, 0]);
  assert.equal(countBook({ chapters }, "모압"), 2);
  assert.deepEqual(countByChapter([[".*", "other"]], ".*"), [1]);
  assert.deepEqual(
    rankBooks(
      [
        { name: "A", chapters },
        { name: "B", chapters },
        { name: "C", chapters: [["x"]] },
      ],
      "모압",
    ).map((b) => b.name),
    ["A", "B"],
  );
  assert.throws(() => countByChapter(chapters, ""));
});

test("commentary omitted chapter has identical validator and renderer positions", async () => {
  const { validateCommentary } =
    await import("../scripts/validate-commentary.mjs");
  const { readFile } = await import("node:fs/promises");
  const bible = JSON.parse(
    await readFile(new URL("../개역한글_1961.json", import.meta.url)),
  );
  const d = JSON.parse(
    await readFile(new URL("../data/commentary/7/2.json", import.meta.url)),
  );
  const sources = JSON.parse(
    await readFile(new URL("../data/commentary/sources.json", import.meta.url)),
  );
  d.keywords[3].refs = "19–20";
  assert.ok(validateCommentary(d, bible, sources));
  assert.deepEqual(
    parseRefs(d.keywords[3].refs, bible[7].chapters, d.chapter).map(
      (x) => x.chapter,
    ),
    [2, 2],
  );
  for (const term of ["룻", "1234567", " 모압"]) {
    const bad = structuredClone(d);
    bad.keywords[0].term = term;
    assert.throws(() => validateCommentary(bad, bible, sources));
  }
});
