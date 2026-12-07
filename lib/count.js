// Literal substring matching. Multiple occurrences in one verse count once.
export function countByChapter(chapters, term) {
  if (typeof term !== "string" || !term.trim())
    throw new Error("검색어를 입력해 주세요.");
  return chapters.map(
    (ch) => ch.filter((verse) => verse.includes(term)).length,
  );
}
export function countBook(book, term) {
  return countByChapter(book.chapters, term).reduce((sum, n) => sum + n, 0);
}
export function rankBooks(books, term) {
  return books
    .map((book, index) => ({
      index,
      name: book.name,
      n: countBook(book, term),
    }))
    .filter((b) => b.n > 0)
    .sort((a, b) => b.n - a.n || a.index - b.index);
}
