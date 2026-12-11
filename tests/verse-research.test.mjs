import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadVerseResearch, readingHref } from "../features/verse-research/index.js";

async function localJson(path) {
  return JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));
}

const ruthPlacement = [
  [
    ["moab", [[1, 5]]], ["return", [[6, 15], [22, 22]]],
    ["my-god", [[16, 18]]], ["mara", [[19, 21]]],
  ],
  [
    ["gleaning", [[2, 3], [7, 7], [15, 17]]], ["by-chance", [[3, 4]]],
    ["wings", [[10, 13]]], ["redeemer", [[19, 20]]],
  ],
  [
    ["threshing-floor", [[1, 7]]], ["garment", [[8, 9]]],
    ["worthy-woman", [[10, 11]]], ["nearer-relative", [[12, 13], [15, 18]]],
  ],
  [
    ["city-gate", [[1, 6]]], ["sandal", [[7, 8]]],
    ["witnesses", [[9, 12]]], ["obed", [[13, 22]]],
  ],
];

test("룻기 전 85절에서 주석 16개의 정확한 배치와 해설 원본을 유지한다", async () => {
  const bible = await localJson("data/bible/7.json");
  const sources = await localJson("data/commentary/sources.json");
  const loadedIds = new Set();
  for (const [index, expected] of ruthPlacement.entries()) {
    const chapter = index + 1;
    const original = await localJson(`data/commentary/7/${chapter}.json`);
    for (const [offset, text] of bible.chapters[index].entries()) {
      const first = offset + 1;
      const model = await loadVerseResearch({ book: 7, chapter, first }, { loadJson: localJson });
      const ids = expected
        .filter(([, ranges]) => ranges.some(([start, end]) => start <= first && first <= end))
        .map(([slug]) => `7-${chapter}-${slug}`);
      assert.deepEqual(model.passage, { book: 7, chapter, first, last: first });
      assert.deepEqual(model.verses, [{ chapter, verse: first, text }]);
      assert.deepEqual(model.keywords.map(({ id }) => id), ids, `룻기 ${chapter}:${first}`);
      assert.deepEqual(model.keywords, original.keywords.filter(({ id }) => ids.includes(id)));
      assert.equal(model.commentaryError, false);
      if (ids.length) assert.deepEqual(model.sources, sources);
      for (const id of ids) loadedIds.add(id);
    }
  }
  assert.equal(loadedIds.size, 16);
});

test("절 범위는 겹치는 키워드를 한 번씩 표시하며 범위 양끝을 포함한다", async () => {
  const passage = { book: 7, chapter: 2, first: 3, last: 13 };
  const model = await loadVerseResearch(passage, { loadJson: localJson });
  assert.deepEqual(model.keywords.map(({ id }) => id), ["7-2-gleaning", "7-2-by-chance", "7-2-wings"]);
  assert.deepEqual(model.verses.map(({ verse }) => verse), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
});

test("요한복음 20:11–18은 본문 8절과 출처가 등록된 주석 3개를 함께 제공한다", async () => {
  const loads = [];
  const passage = { book: 42, chapter: 20, first: 11, last: 18 };
  const model = await loadVerseResearch(passage, {
    loadJson(path) {
      loads.push(path);
      return localJson(path);
    },
  });
  const bible = await localJson("data/bible/42.json");
  assert.equal(model.books[42].name, "요한복음");
  assert.deepEqual(model.verses.map(({ verse, text }) => [verse, text]),
    bible.chapters[19].slice(10, 18).map((text, i) => [i + 11, text]));
  assert.equal(readingHref(model.passage), "#b-42-20-v11-18");
  assert.deepEqual(model.keywords.map(({ id }) => id),
    ["42-20-empty-tomb", "42-20-rabboni", "42-20-report-to-disciples"]);
  const claims = model.keywords.flatMap(({ claims }) => claims);
  assert.equal(claims.length, 6);
  for (const claim of claims) {
    assert.deepEqual(claim.sources, ["krv-1961", "sblgnt-john"]);
    assert.deepEqual(claim.review, { status: "reviewed", reviewer: "Claude Code (CC)", date: "2026-12-11" });
  }
  assert.match(claims.find(({ id }) => id === "42-20-empty-tomb-f2").text, /사람들이 내 주를/);
  assert.equal((await localJson("data/commentary/42/20.json")).origin, "ai-reviewed");
  assert.match(model.sources["krv-1961"].termsUrl, /^https:\/\/www\.bskorea\.or\.kr\//);
  assert.match(model.sources["sblgnt-john"].citation, /CC BY 4\.0/);
  assert.match(model.sources["sblgnt-john"].termsUrl, /^https:\/\/github\.com\/Faithlife\/SBLGNT\//);
  assert.equal(model.commentaryError, false);
  assert.deepEqual(loads, [
    "data/books.json", "data/bible/42.json", "data/commentary/index.json",
    "data/commentary/42/20.json", "data/commentary/sources.json",
  ]);
});

test("요한복음 20장 각 절에는 해당 장면의 주석만 연결한다", async () => {
  for (let verse = 1; verse <= 31; verse++) {
    const model = await loadVerseResearch({ book: 42, chapter: 20, first: verse }, { loadJson: localJson });
    const expected = verse < 11 || verse > 18 ? []
      : [verse <= 13 ? "42-20-empty-tomb" : verse <= 17 ? "42-20-rabboni" : "42-20-report-to-disciples"];
    assert.deepEqual(model.keywords.map(({ id }) => id), expected, `요한복음 20:${verse}`);
    assert.equal(model.commentaryError, false);
  }
});

test("정경 양끝과 절이 100개를 넘는 장도 로드한다", async () => {
  for (const passage of [
    { book: 0, chapter: 1, first: 1 },
    { book: 18, chapter: 119, first: 175, last: 176 },
    { book: 65, chapter: 22, first: 21 },
  ]) {
    const model = await loadVerseResearch(passage, { loadJson: localJson });
    assert.equal(model.verses[0].verse, passage.first);
    assert.equal(model.verses.at(-1).verse, passage.last ?? passage.first);
    assert.deepEqual(model.keywords, []);
  }
});

test("잘못된 권, 장, 절과 역순 또는 정수가 아닌 범위를 거절한다", async () => {
  for (const passage of [
    { book: -1, chapter: 1, first: 1 },
    { book: 66, chapter: 1, first: 1 },
    { book: 7, chapter: 0, first: 1 },
    { book: 7, chapter: 5, first: 1 },
    { book: 7, chapter: 1, first: 0 },
    { book: 7, chapter: 1, first: 21, last: 20 },
    { book: 7, chapter: 1, first: 21, last: 23 },
    { book: 7, chapter: 1, first: "1" },
    { book: 7, chapter: 1, first: 1, last: 1.5 },
  ]) {
    await assert.rejects(loadVerseResearch(passage, { loadJson: localJson }), RangeError);
  }
});

test("주석 출처 로드에 실패하면 본문을 유지하고 오류 상태를 반환한다", async () => {
  const passage = { book: 7, chapter: 1, first: 17, last: 17 };
  const model = await loadVerseResearch(passage, {
    loadJson(path) {
      if (path === "data/commentary/sources.json") throw Error("Unavailable");
      return localJson(path);
    },
  });
  assert.deepEqual(model.passage, passage);
  assert.equal(model.verses.length, 1);
  assert.deepEqual(model.keywords, []);
  assert.equal(model.commentaryError, true);
});
