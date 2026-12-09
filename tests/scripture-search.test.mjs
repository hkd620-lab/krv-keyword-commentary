import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bookAbbreviations, findSearchReference, findSearchTopics, findVerseText, resolveSearchReference,
} from "../lib/scripture-search.js";
import { searchTopics } from "../lib/search-topics.js";

const read = (relative) => JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8"));
const books = read("../data/books.json");
const bible = (book) => read(`../data/bible/${book}.json`).chapters;

test("search recognizes full names and unique abbreviations for all 66 books", () => {
  assert.equal(bookAbbreviations.length, books.length);
  assert.equal(new Set(bookAbbreviations).size, books.length);
  books.forEach(({ name }, index) => {
    for (const query of [`${name} 1:1`, `${bookAbbreviations[index]}1:1`]) {
      const ref = findSearchReference(query, books);
      assert.equal(ref.book, index, query);
      const [result] = resolveSearchReference(ref, bible(index));
      assert.equal(result.first, 1);
    }
  });
});

test("search resolves ranges, chapters and separate groups and validates verse limits", () => {
  const chapters = bible(7);
  const resolve = (q) => resolveSearchReference(findSearchReference(q, books), chapters)
    .map(({ chapter, first, last }) => [chapter, first, last]);
  assert.deepEqual(resolve("룻 1장"), [[1, null, null]]);
  assert.deepEqual(resolve("룻기 1:22–2:3"), [[1, 22, 22], [2, 1, 3]]);
  assert.deepEqual(resolve("룻기 1:1, 3"), [[1, 1, 1], [1, 3, 3]]);
  for (const query of ["룻 1:", "룻 1:0", "룻 0:1", "룻 1:22–25", "룻 2:5–3"])
    assert.throws(() => resolve(query), query);
  assert.equal(findSearchReference("부활절 위로", books), null);
});

test("text matches exact wording across spacing variants and preserves verse text", () => {
  const chapters = bible(0);
  for (const query of ["하나님이 가라사대", "하나님이가라사대", '"하나님이 가라사대"']) {
    const [match] = findVerseText(query, 0, chapters);
    assert.deepEqual(match, { book: 0, chapter: 1, first: 3, last: 3, text: chapters[0][2] });
  }
  assert.equal(findVerseText("  ", 0, chapters).length, 0);
});

test("season and theme index returns relevant references and all linked passages exist", () => {
  for (const query of ["부활절 위로", "부활절위로", "위로 부활절"]) {
    assert.deepEqual(findSearchTopics(query).map(({ references }) => references),
      [["요한복음 20:11–18"]]);
  }
  for (const { references } of searchTopics) {
    for (const label of references) {
      const ref = findSearchReference(label, books);
      assert.match(ref.refs, /^\d+:\d+(?:–\d+)?$/);
      assert.ok(resolveSearchReference(ref, bible(ref.book)).length, label);
    }
  }
});
