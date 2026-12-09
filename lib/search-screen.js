import {
  findSearchReference, findSearchTopics, findVerseText, resolveSearchReference,
} from "./scripture-search.js";

const pageSize = 20;
const credit = "성경전서 개역한글판 © 대한성서공회 1961";

function insert(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

export function showSearch(root, { books, query, bookFilter, loadBook, chapterHref, verseHref, navigate }) {
  root.innerHTML = `
    <a class="back" href="#books">‹ 성경 66권 둘러보기</a>
    <h1>성경 통합 검색</h1>
    <form class="scripture-search-form" id="scripture-search-form">
      <label for="scripture-query">장절, 본문 문장, 절기 또는 주제</label>
      <div class="scripture-search-input">
        <input id="scripture-query" type="search" maxlength="160" required
          placeholder="롬8:28, 가라사대, 부활절 위로">
        <button class="primary" type="submit">검색</button>
      </div>
      <label for="scripture-book">본문 검색 범위</label>
      <select id="scripture-book"><option value="">전체 66권</option></select>
    </form>
    <section id="scripture-topics" aria-labelledby="scripture-topics-title" hidden>
      <h2 id="scripture-topics-title">절기·주제 색인</h2>
      <p class="muted">본문에 연결한 색인 · 검토 대기</p>
      <ul class="scripture-search-results" id="scripture-topic-list"></ul>
    </section>
    <section id="scripture-results" aria-labelledby="scripture-results-title" hidden>
      <h2 id="scripture-results-title">개역한글 본문</h2>
      <p id="scripture-result-status" role="status"></p>
      <ol class="scripture-search-results" id="scripture-result-list"></ol>
      <button class="secondary" id="scripture-show-more" type="button" hidden>본문 더 보기</button>
      <p class="copyright" id="scripture-result-credit" hidden>${credit}</p>
    </section>`;

  const select = (selector) => root.querySelector(selector);
  const input = select("#scripture-query");
  const scope = select("#scripture-book");
  const topicsSection = select("#scripture-topics");
  const topicList = select("#scripture-topic-list");
  const resultSection = select("#scripture-results");
  const resultList = select("#scripture-result-list");
  const resultCredit = select("#scripture-result-credit");
  const status = select("#scripture-result-status");
  const more = select("#scripture-show-more");
  let request = 0;

  books.forEach(({ name }, i) => scope.add(new Option(name, i)));
  scope.value = books[bookFilter] ? bookFilter : "";
  input.value = query.slice(0, input.maxLength);

  function appendVerseLink(parent, book, { chapter, first, last }) {
    const name = books[book].name;
    const label = first === null ? `${name} ${chapter}장`
      : `${name} ${chapter}:${first}${last === first ? "" : "–" + last}`;
    const link = insert(parent, "a", label, "scripture-result-link");
    link.href = first === null ? chapterHref(book, chapter) : verseHref(book, chapter, first, last);
    return link;
  }

  function renderTopics(keyword) {
    const matches = findSearchTopics(keyword);
    topicList.replaceChildren();
    topicsSection.hidden = !matches.length;
    for (const { season, title, references } of matches) {
      const item = insert(topicList, "li");
      if (season) insert(item, "small", season, "muted");
      insert(item, "h3", title);
      const links = insert(item, "ul", "", "scripture-topic-links");
      for (const label of references) {
        const reference = findSearchReference(label, books);
        const parts = /^\d+:(\d+)(?:–(\d+))?$/u.exec(reference.refs);
        const first = Number(parts[1]);
        const last = Number(parts[2] ?? first);
        appendVerseLink(insert(links, "li"), reference.book, { chapter: reference.chapter, first, last });
      }
    }
  }

  function showMatches(matches, message) {
    status.textContent = message;
    resultCredit.hidden = !matches.some(({ text }) => text);
    let rendered = 0;
    function appendPage() {
      const firstAdded = resultList.children.length;
      for (const match of matches.slice(rendered, rendered + pageSize)) {
        const item = insert(resultList, "li");
        appendVerseLink(item, match.book, match);
        if (match.text) insert(item, "p", match.text);
      }
      rendered = resultList.children.length;
      more.hidden = rendered >= matches.length;
      if (firstAdded > 0) resultList.children[firstAdded]?.querySelector("a").focus();
    }
    more.onclick = appendPage;
    appendPage();
  }

  async function runSearch() {
    const token = ++request;
    const current = () => root.isConnected && token === request;
    const keyword = input.value.trim();
    const reference = findSearchReference(keyword, books);
    if (reference) topicsSection.hidden = true;
    else renderTopics(keyword);
    resultSection.hidden = !keyword;
    resultCredit.hidden = true;
    status.textContent = "";
    resultList.replaceChildren();
    more.hidden = true;
    if (!keyword) return;

    status.textContent = "성경 본문을 찾고 있습니다…";
    if (reference) {
      if (!Number.isSafeInteger(reference.chapter) || reference.chapter < 1 ||
          reference.chapter > books[reference.book].chapters) {
        status.textContent = "장절을 확인해 주세요. 해당 성경 권에서 이 장을 찾을 수 없습니다.";
        return;
      }
      let bible;
      try {
        bible = await loadBook(reference.book);
      } catch {
        if (current()) status.textContent = "이 권의 본문을 열지 못했습니다. 연결이나 오프라인 저장을 확인해 주세요.";
        return;
      }
      if (!current()) return;
      try {
        const groups = resolveSearchReference(reference, bible.chapters);
        showMatches(groups.map((group) => ({ ...group, book: reference.book })),
          groups.length === 1 ? "장절을 찾았습니다." : "나누어진 장절을 아래에서 열 수 있습니다.");
      } catch {
        status.textContent = "장절을 확인해 주세요. 존재하는 절과 올바른 범위를 입력해 주세요.";
      }
      return;
    }

    const selectedBooks = scope.value === "" ? books.map((_book, i) => i) : [Number(scope.value)];
    const matches = [];
    let unavailable = 0;
    for (let offset = 0; offset < selectedBooks.length; offset += 8) {
      const batch = selectedBooks.slice(offset, offset + 8);
      const results = await Promise.allSettled(batch.map(async (book) =>
        findVerseText(keyword, book, (await loadBook(book)).chapters)));
      if (!current()) return;
      for (const result of results) {
        if (result.status === "fulfilled") {
          for (const match of result.value) matches.push(match);
        } else {
          unavailable++;
        }
      }
    }
    const count = matches.length ? `본문 ${matches.length.toLocaleString("ko-KR")}절을 찾았습니다.`
      : "일치하는 본문이 없습니다.";
    const coverage = unavailable
      ? ` ${selectedBooks.length - unavailable}권만 검색했습니다. 나머지는 연결이나 오프라인 저장을 확인해 주세요.`
      : "";
    showMatches(matches, count + coverage);
  }

  select("#scripture-search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const phrase = input.value.trim();
    if (!phrase) {
      input.value = "";
      input.reportValidity();
      return;
    }
    const params = new URLSearchParams({ q: phrase });
    if (scope.value !== "") params.set("book", scope.value);
    const href = "#search?" + params;
    if (location.hash === href) runSearch();
    else navigate(href);
  });
  runSearch();
}
