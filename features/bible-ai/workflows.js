import { parseRefs } from "../../lib/refs.js";

const inputFields = new Map([
  ["question", "question"],
  ["sermon", "season"],
  ["prayer", "theme"],
]);

function readText(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("비어 있지 않은 텍스트가 필요합니다.");
  }
  return value;
}

function readDraft(kind, draft) {
  switch (kind) {
    case "question":
      return { answer: readText(draft.answer) };
    case "sermon":
      if (!Array.isArray(draft.points) || !draft.points.length) {
        throw new TypeError("설교 개요에 대지가 필요합니다.");
      }
      return {
        title: readText(draft.title),
        introduction: readText(draft.introduction),
        points: Array.from(draft.points, ({ heading, body }) => ({
          heading: readText(heading),
          body: readText(body),
        })),
        conclusion: readText(draft.conclusion),
      };
    case "prayer":
      if (!Array.isArray(draft.paragraphs) || !draft.paragraphs.length) {
        throw new TypeError("기도문에 문단이 필요합니다.");
      }
      return {
        title: readText(draft.title),
        paragraphs: Array.from(draft.paragraphs, readText),
      };
  }
}

/**
 * books uses data/books.json and loadBook reads data/bible/{book}.json.
 * generate receives {kind, passage, input} and returns {draft, evidence}.
 * Each evidence candidate is {ref, quote?}. A quote must reproduce the full
 * range exactly, joining consecutive verses with a newline. Keep scripture
 * quotations in this field so only verified quotations are rendered as evidence.
 */
export function createBibleAiWorkflows({ books, loadBook, generate }) {
  return {
    async run({ kind, ref, input }) {
      const inputField = inputFields.get(kind);
      if (!inputField) throw new TypeError("지원하지 않는 AI 작업입니다.");
      if (!input || !Object.hasOwn(input, inputField)) {
        throw new TypeError("직접 입력한 질문, 절기 또는 주제가 필요합니다.");
      }
      const explicitInput = { [inputField]: readText(input[inputField]) };
      const loadedBooks = new Map();

      async function resolvePassage(ref) {
        const { book, chapter, first, last } = ref ?? {};
        if (![book, chapter, first, last].every(Number.isSafeInteger) ||
            book < 0 || chapter < 1 || first < 1 || last < first) return null;
        const metadata = books[book];
        if (!metadata || chapter > metadata.chapters) return null;

        if (!loadedBooks.has(book)) loadedBooks.set(book, await loadBook(book));
        const data = loadedBooks.get(book);
        if (data?.name !== metadata.name || !Array.isArray(data.chapters) ||
            !Array.isArray(data.chapters[chapter - 1])) {
          throw new Error("개역한글 본문 데이터를 확인할 수 없습니다.");
        }

        if (last > data.chapters[chapter - 1].length) return null;
        const verses = parseRefs(`${chapter}:${first}-${last}`, data.chapters);
        if (verses.some(({ text }) => typeof text !== "string")) {
          throw new Error("개역한글 본문 데이터를 확인할 수 없습니다.");
        }
        return {
          ref: { book, chapter, first, last },
          bookName: metadata.name,
          verses,
        };
      }

      const passage = await resolvePassage(ref);
      if (!passage) throw new RangeError("선택한 개역한글 구절이 존재하지 않습니다.");
      const result = await generate({
        kind,
        passage: structuredClone(passage),
        input: explicitInput,
      });
      if (!result?.draft || !Array.isArray(result.evidence)) {
        throw new TypeError("초안과 근거 항목이 필요합니다.");
      }
      const draft = readDraft(kind, result.draft);
      const evidence = [];
      const rejectedEvidence = [];
      const seen = new Set();
      for (const [index, candidate] of result.evidence.entries()) {
        const source = await resolvePassage(candidate?.ref);
        if (!source) {
          rejectedEvidence.push({ index, reason: "invalid-reference" });
          continue;
        }
        if (Object.hasOwn(candidate, "quote") &&
            candidate.quote !== source.verses.map(({ text }) => text).join("\n")) {
          rejectedEvidence.push({ index, reason: "quote-mismatch" });
          continue;
        }
        const key = Object.values(source.ref).join(":");
        if (seen.has(key)) continue;
        seen.add(key);
        evidence.push(source);
      }

      return { kind, status: "draft", passage, draft, evidence, rejectedEvidence };
    },
  };
}
