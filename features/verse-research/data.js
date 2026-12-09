import { parseRefs } from "../../lib/refs.js";

async function fetchJson(path, { signal } = {}) {
  const response = await fetch(new URL(path, new URL("../../", import.meta.url)), { signal });
  if (!response.ok) throw Error(`자료를 불러오지 못했습니다. (${response.status})`);
  return response.json();
}

export function formatPassage(passage, books) {
  const { book, chapter, first, last } = passage;
  const verses = first === last ? first : `${first}–${last}`;
  return `${books[book].name} ${chapter}:${verses}`;
}

export function readingHref({ book, chapter, first, last = first }) {
  const range = first === last ? first : `${first}-${last}`;
  return `#b-${book}-${chapter}-v${range}`;
}

export async function loadVerseResearch(selection, { loadJson = fetchJson, signal } = {}) {
  const { book, chapter, first, last = first } = selection ?? {};
  if (
    ![book, chapter, first, last].every(Number.isSafeInteger) ||
    book < 0 || chapter < 1 || first < 1 || last < first
  ) throw new RangeError("성경 권과 장, 절 범위를 확인해 주세요.");

  const passage = Object.freeze({ book, chapter, first, last });
  const load = (path) => {
    signal?.throwIfAborted();
    return loadJson(path, { signal });
  };
  const books = await load("data/books.json");
  if (!books[book] || chapter > books[book].chapters)
    throw new RangeError("존재하는 성경 권과 장을 선택해 주세요.");

  const bible = await load(`data/bible/${book}.json`);
  if (last > bible.chapters[chapter - 1].length)
    throw new RangeError("이 장에 있는 절 범위를 선택해 주세요.");

  const verses = parseRefs(`${chapter}:${first}–${last}`, bible.chapters);
  const model = { passage, books, verses, keywords: [], sources: {}, commentaryError: false };
  try {
    const index = await load("data/commentary/index.json");
    if (index[book]?.includes(chapter)) {
      const commentary = await load(`data/commentary/${book}/${chapter}.json`);
      const keywords = commentary.keywords.filter((keyword) =>
        parseRefs(keyword.refs, bible.chapters, chapter).some((verse) =>
          verse.chapter === chapter && verse.verse >= first && verse.verse <= last
        )
      );
      const sources = keywords.length ? await load("data/commentary/sources.json") : {};
      Object.assign(model, { keywords, sources });
    }
  } catch (error) {
    if (signal?.aborted) throw error;
    model.commentaryError = true;
  }
  return model;
}
