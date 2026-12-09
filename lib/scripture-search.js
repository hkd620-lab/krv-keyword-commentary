import { parseRefs } from "./refs.js";
import { searchTopics } from "./search-topics.js";

// Book IDs and abbreviations follow the fixed order of the Bible catalog.
export const bookAbbreviations = (
  "창 출 레 민 신 수 삿 룻 삼상 삼하 왕상 왕하 대상 대하 스 느 에 욥 시 잠 전 아 사 렘 애 겔 단 호 욜 암 옵 욘 미 나 합 습 학 슥 말 " +
  "마 막 눅 요 행 롬 고전 고후 갈 엡 빌 골 살전 살후 딤전 딤후 딛 몬 히 약 벧전 벧후 요일 요이 요삼 유 계"
).split(" ");

export function normalizeSearch(value) {
  return value.normalize("NFC").toLowerCase().replace(/\s+/gu, "");
}

export function findSearchReference(query, books) {
  const match = /^(.+?)\s*(\d+)\s*장?(?:\s*:\s*(.*))?$/u.exec(query.normalize("NFC").trim());
  if (!match) return null;
  const [, name, chapterText, refs] = match;
  const bookName = normalizeSearch(name);
  const book = books.findIndex(({ name }, index) =>
    normalizeSearch(name) === bookName || bookAbbreviations[index] === bookName);
  if (book < 0) return null;
  const chapter = Number(chapterText);
  return {
    book, chapter,
    refs: refs === undefined ? null : chapter + ":" + refs.replace(/\s*:\s*/gu, ":"),
  };
}

export function resolveSearchReference(reference, chapters) {
  const { chapter, refs } = reference;
  if (!chapters[chapter - 1]) throw new Error("Invalid chapter");
  if (refs === null) return [{ chapter, first: null, last: null }];
  const groups = [];
  for (const item of parseRefs(refs, chapters)) {
    const previous = groups.at(-1);
    if (previous?.chapter === item.chapter && previous.last + 1 === item.verse) {
      previous.last = item.verse;
    } else {
      groups.push({ chapter: item.chapter, first: item.verse, last: item.verse, text: item.text });
    }
  }
  return groups;
}

export function findVerseText(query, book, chapters) {
  const needle = normalizeSearch(query.trim().replace(/^(?:"(.*)"|“(.*)”)$/u, (_match, plain, curly) => plain ?? curly));
  const matches = [];
  if (!needle) return matches;
  chapters.forEach((verses, chapter) => verses.forEach((text, verse) => {
    if (normalizeSearch(text).includes(needle))
      matches.push({ book, chapter: chapter + 1, first: verse + 1, last: verse + 1, text });
  }));
  return matches;
}

export function findSearchTopics(query) {
  const terms = query.normalize("NFC").toLowerCase().trim().split(/\s+/u).filter(Boolean);
  return searchTopics.filter(({ season, title, terms: aliases }) => {
    const index = normalizeSearch([season, aliases, title].join(" "));
    return terms.every((term) => index.includes(term));
  });
}
