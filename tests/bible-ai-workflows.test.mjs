import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createBibleAiWorkflows } from "../features/bible-ai/workflows.js";

async function readJson(path) {
  return JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));
}

const books = await readJson("data/books.json");
const ruth = await readJson("data/bible/7.json");
const genesis = await readJson("data/bible/0.json");
const loadBook = (book) => readJson(`data/bible/${book}.json`);
const ruthRange = { book: 7, chapter: 1, first: 1, last: 2 };
const creation = { book: 0, chapter: 1, first: 1, last: 1 };
const question = {
  kind: "question",
  ref: ruthRange,
  input: { question: "이 장의 배경은 무엇인가요?" },
};

test("AI 요청에는 선택한 원문과 해당 작업의 직접 입력만 포함한다", async () => {
  const workflows = createBibleAiWorkflows({ books, loadBook, generate(request) {
    assert.deepEqual(request, {
      kind: "question",
      input: { question: question.input.question },
      passage: {
        ref: ruthRange,
        bookName: "룻기",
        verses: [
          { chapter: 1, verse: 1, text: ruth.chapters[0][0] },
          { chapter: 1, verse: 2, text: ruth.chapters[0][1] },
        ],
      },
    });
    request.passage.verses[0].text = "변조된 본문";
    return { draft: { answer: "사사 시대의 흉년이 이야기의 배경입니다." }, evidence: [] };
  } });
  const result = await workflows.run({
    ...question,
    ref: { ...ruthRange, note: "선택 구절에 첨부된 메모" },
    input: { ...question.input, notes: ["저장된 목회 메모"], manuscript: "저장된 원고", season: "대림절" },
    manuscript: "상위 필드의 원고",
  });
  assert.equal(result.passage.verses[0].text, ruth.chapters[0][0]);
  assert.equal(result.status, "draft");
  assert.deepEqual(result.evidence, []);
});

test("가짜 구절과 변형된 인용을 제외하고 개역한글 원문으로 근거를 반환한다", async () => {
  const loaded = [];
  const workflows = createBibleAiWorkflows({ books, async loadBook(book) {
    loaded.push(book);
    return loadBook(book);
  }, generate() {
    return {
      draft: { answer: "본문에 흉년과 모압 이주가 나옵니다.", html: "추가 데이터" },
      evidence: [
        { ref: { ...ruthRange, book: 66 } },
        { ref: { ...ruthRange, chapter: 5 } },
        { ref: { ...ruthRange, last: 23 } },
        { ref: { ...ruthRange, first: 2, last: 1 } },
        { ref: { ...ruthRange, first: "1" } },
        { ref: ruthRange, quote: ruth.chapters[0][0] },
        { ref: creation, quote: `${genesis.chapters[0][0]} ` },
        { ref: creation, quote: null },
        { ref: ruthRange, quote: ruth.chapters[0].slice(0, 2).join("\n"), note: "추가 데이터" },
        { ref: creation },
        { ref: ruthRange },
        null,
      ],
    };
  } });
  const result = await workflows.run(question);
  assert.deepEqual(loaded, [7, 0]);
  assert.deepEqual(result.draft, { answer: "본문에 흉년과 모압 이주가 나옵니다." });
  assert.deepEqual(result.evidence, [result.passage, {
    ref: creation,
    bookName: "창세기",
    verses: [{ chapter: 1, verse: 1, text: genesis.chapters[0][0] }],
  }]);
  assert.deepEqual(result.rejectedEvidence, [
    { index: 0, reason: "invalid-reference" },
    { index: 1, reason: "invalid-reference" },
    { index: 2, reason: "invalid-reference" },
    { index: 3, reason: "invalid-reference" },
    { index: 4, reason: "invalid-reference" },
    { index: 5, reason: "quote-mismatch" },
    { index: 6, reason: "quote-mismatch" },
    { index: 7, reason: "quote-mismatch" },
    { index: 11, reason: "invalid-reference" },
  ]);
});

test("모든 후보가 탈락하면 검증된 근거를 비워 둔다", async () => {
  const workflows = createBibleAiWorkflows({ books, loadBook, generate: () => ({
    draft: { answer: "답변 초안" },
    evidence: [{ ref: ruthRange, quote: "실제 본문에 없는 인용" }],
  }) });
  const result = await workflows.run(question);
  assert.deepEqual(result.evidence, []);
  assert.deepEqual(result.rejectedEvidence, [{ index: 0, reason: "quote-mismatch" }]);
});

test("절기별 설교 개요와 주제별 기도문은 독립적으로 편집할 수 있다", async () => {
  const sermonDraft = {
    title: "대림절 설교",
    introduction: "기다림의 시간을 소개합니다.",
    points: [{ heading: "기다림", body: "소망을 품고 기다립니다." }],
    conclusion: "한 주 동안 기다림을 실천합니다.",
  };
  const prayerDraft = {
    title: "감사의 기도",
    paragraphs: ["오늘을 주셔서 감사합니다.", "감사를 나누게 하소서."],
  };
  const workflows = createBibleAiWorkflows({ books, loadBook, generate({ kind, input }) {
    if (kind === "sermon") {
      assert.deepEqual(input, { season: "대림절" });
      return { draft: sermonDraft, evidence: [] };
    }
    assert.equal(kind, "prayer");
    assert.deepEqual(input, { theme: "감사" });
    return { draft: prayerDraft, evidence: [] };
  } });
  const sermon = await workflows.run({ kind: "sermon", ref: ruthRange, input: { season: "대림절" } });
  const prayer = await workflows.run({ kind: "prayer", ref: ruthRange, input: { theme: "감사" } });
  assert.deepEqual(sermon.draft, sermonDraft);
  assert.deepEqual(prayer.draft, prayerDraft);
  assert.equal(sermon.status, "draft");
  assert.equal(prayer.status, "draft");
  sermon.draft.points[0].heading = "편집한 대지";
  prayer.draft.paragraphs.push("아멘.");
  assert.equal(sermonDraft.points[0].heading, "기다림");
  assert.equal(prayerDraft.paragraphs.length, 2);
});

test("입력과 장절을 검사한 뒤 생성기에 전달한다", async () => {
  const workflows = createBibleAiWorkflows({ books, loadBook, generate: () => assert.fail("생성기 호출") });
  await assert.rejects(workflows.run({ ...question, kind: "other" }), TypeError);
  await assert.rejects(workflows.run({ ...question, input: { question: "  " } }), TypeError);
  await assert.rejects(workflows.run({ ...question, input: { manuscript: "저장된 원고" } }), TypeError);
  await assert.rejects(workflows.run({ ...question, ref: { ...ruthRange, first: 0 } }), RangeError);
  await assert.rejects(workflows.run({ ...question, ref: { ...ruthRange, last: 23 } }), RangeError);
});

test("초안 구조 오류와 근거용 본문 로드 오류를 호출자에게 전달한다", async () => {
  const workflows = createBibleAiWorkflows({ books, loadBook, generate: () => ({
    draft: { title: "절기 설교", introduction: "도입", points: [], conclusion: "맺음" },
    evidence: [],
  }) });
  await assert.rejects(workflows.run({ kind: "sermon", ref: ruthRange, input: { season: "부활절" } }), TypeError);

  const unavailable = new Error("본문 로드 실패");
  const unableToVerify = createBibleAiWorkflows({ books, loadBook(book) {
    if (book === 0) throw unavailable;
    return loadBook(book);
  }, generate: () => ({ draft: { answer: "답변 초안" }, evidence: [{ ref: creation }] }) });
  await assert.rejects(unableToVerify.run(question), unavailable);
});
