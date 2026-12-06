// Editorial UI metadata stays separate from supplied, byte-preserved commentary.
export const chapterTitles = {
  7: {
    1: "낯선 땅에서 돌아오다",
    2: "그 날개 아래",
    3: "기업 무를 자를 기다리다",
    4: "새로운 계보가 시작되다",
  },
};
const notices = [
  {
    book: 7,
    chapter: 1,
    term: "모압",
    refs: "1:1–5",
    text: "검토 안내: ‘모압’은 룻기 3장에는 등장하지 않습니다. 아래 전달 해설의 관련 표현은 수정 검토 중입니다.",
  },
  {
    book: 7,
    chapter: 4,
    term: "증인",
    refs: "4:9–12",
    text: "검토 안내: 다말의 출신은 창세기 38장에 명시되지 않습니다. 관련 해설은 견해로 구분해 읽어 주세요.",
  },
];
export function reviewNotice(book, chapter, keyword) {
  return (
    notices.find(
      (n) =>
        n.book === book &&
        n.chapter === chapter &&
        n.term === keyword.term &&
        n.refs === keyword.refs,
    )?.text ?? ""
  );
}
