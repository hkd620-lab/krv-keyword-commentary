import { APP_VERSION } from "./lib/version.js";
import { READING_VERSION, readState, writeState } from "./lib/storage.js";
import { keywordHref, legacyKeywordId, parseKeywordId } from "./lib/keyword-ids.js";
import { initPwa } from "./lib/pwa.js";
import { initDeveloperSupport } from "./lib/developer-support.js";
import { parseRefs } from "./lib/refs.js";
import { httpsSourceUrl } from "./lib/source-links.js";
import { mountVisualResources } from "./features/verse-research/resources.js";
import { mountPersonalStudy, personalStudyMarkup } from "./lib/personal-study.js";
import { personalStudyCloud } from "./lib/personal-study-config.js";
import { acceptStudyShare, hasStudyShare, rememberShareDestination, shareDestination } from "./lib/study-share.js";
const main = document.querySelector("main");
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const copyright =
  '<p class="copyright">성경전서 개역한글판 © 대한성서공회 1961</p>';
const cache = new Map();
async function load(path) {
  if (!cache.has(path))
    cache.set(
      path,
      fetch(new URL(path, import.meta.url))
        .then((r) => {
          if (!r.ok) throw Error("자료를 불러오지 못했습니다.");
          return r.json();
        })
        .catch((e) => {
          cache.delete(path);
          throw e;
        }),
    );
  return cache.get(path);
}
const restored = readState();
let fontSize = restored.state.fontSize;
let storageAvailable = restored.available && writeState(restored.state);
document.documentElement.dataset.fontSize = fontSize;
const favorites = new Set(restored.state.favorites);
let books,
  index,
  epoch = 0,
  last = restored.state.last;
const completed = restored.state.completed;
function persist() {
  storageAvailable = writeState({
    version: READING_VERSION,
    last,
    completed,
    favorites: [...favorites],
    fontSize,
  });
}
const color = (i) =>
  i < 5
    ? "#f2b84b"
    : i < 17
      ? "#ee8a5c"
      : i < 22
        ? "#7fd1b9"
        : i < 27
          ? "#7fa8f5"
          : i < 39
            ? "#a9bdf7"
            : i < 43
              ? "#f7d774"
              : i === 43
                ? "#f0a27a"
                : i < 57
                  ? "#8fd694"
                  : i < 65
                    ? "#f2a5c0"
                    : "#f08a8a";
const url = (b, c) => `#b-${b}${c ? `-${c}` : ""}`;
const verseUrl = (b, c, v, end = v) =>
  `${url(b, c)}-v${v}${end === v ? "" : `-${end}`}`;
const verseId = (c, v) => `verse-${c}-${v}`;
const bethlehemPhoto = { book: 39, chapter: 2, verse: 1, word: "베들레헴" };
const commentaryVerseLinks = ".related-verse, .claim-reference, .verse-research__reference";
const commentarySources = ".claim-sources, .verse-research__evidence";
const entryViews = new Map();
const chapterViews = new Map();
let currentEntry;
let disposeView;
let nextEntry = 0;
const entryPrefix = Date.now().toString(36);
history.scrollRestoration = "manual";

function makeEntry(hash, origin = null) {
  return { key: `${entryPrefix}-${nextEntry++}`, hash, origin };
}
function entryForLocation() {
  const entry = history.state?.readingEntry;
  if (entry?.hash === location.hash) return entry;
  const replacement = makeEntry(location.hash);
  history.replaceState({ ...history.state, readingEntry: replacement }, "");
  return replacement;
}
function rememberReadingView() {
  if (!currentEntry) return;
  const text = main.querySelector("#chapter-text");
  if (!text && !main.querySelector(".facts, .verse-research__title")) return;
  const sources = [...main.querySelectorAll(commentarySources)].filter((panel) => panel.open).map(
    (panel) => panel.closest("[data-claim-id]").dataset.claimId,
  );
  const view = { top: scrollY, expanded: text?.open, sources };
  entryViews.set(currentEntry.key, view);
  if (text) chapterViews.set(text.dataset.chapter, view);
}
function showSelectedVerse() {
  const verse = main.querySelector("[data-verse-target]");
  if (!verse) return false;
  main.querySelector("#chapter-text").open = true;
  verse.focus({ preventScroll: true });
  main.querySelector("#verse-reference").scrollIntoView({ block: "start" });
  return true;
}
function navigateReading(href, { restoreChapter = false, sourceLink } = {}) {
  if (href === location.hash) {
    showSelectedVerse();
    return;
  }
  const entry = makeEntry(href, location.hash);
  if (currentEntry && sourceLink?.matches(commentaryVerseLinks)) {
    // The same verse can be linked from both the commentary and its sources.
    const links = [...main.querySelectorAll(commentaryVerseLinks)];
    entry.returnFocus = {
      entryKey: currentEntry.key,
      linkIndex: links.indexOf(sourceLink),
    };
  }
  if (restoreChapter && chapterViews.has(href))
    entryViews.set(entry.key, chapterViews.get(href));
  history.pushState({ readingEntry: entry }, "", href);
  route();
}
main.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (
    !link || event.defaultPrevented || event.button !== 0 ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
  ) return;
  event.preventDefault();
  const href = link.getAttribute("href");
  const returnToChapter = link.hasAttribute("data-reading-back");
  const origin = currentEntry?.origin;
  if (returnToChapter && (origin === href || origin?.startsWith(`${href}-v`)))
    history.back();
  else
    navigateReading(href, { restoreChapter: returnToChapter, sourceLink: link });
});
function home() {
  const resume = last ? `
    <section class="reading-resume" aria-labelledby="reading-resume-title">
      <h2 id="reading-resume-title">${esc(books[last.b].name)} ${last.c}장</h2>
      <a class="secondary" href="${last.href}">이어 읽기</a>
    </section>` : "";
  return `
    <div class="lesson">
      <h1>성경주석</h1>
      <div class="reading-actions">
        <a class="primary" href="#search">성경 통합 검색</a>
        <a class="secondary" href="#books">성경 66권 찾아보기</a>
        <a class="secondary" href="#sermons">설교 노트</a>
        <a class="secondary" href="#visuals">시각 자료 갤러리</a>
        <button class="secondary" id="open-offline" type="button">오프라인 저장</button>
      </div>
      ${resume}
      <p class="muted">${storageAvailable ? "읽은 위치는 이 기기에 저장됩니다." : "저장할 수 없어 이번 방문 동안만 읽은 위치가 유지됩니다."}</p>
    </div>`;
}
function catalog() {
  return `<a class="back" href="#home">‹ 홈</a><h1>어느 말씀을 펼칠까요?</h1><p class="muted">성경 권과 장을 선택해 본문을 읽으세요.</p><p><a class="secondary" href="#search">성경 통합 검색</a></p><input type="search" id="search" placeholder="성경 이름 검색" aria-label="성경 이름 검색"><div class="filters" role="group" aria-label="성경 분류">${[
    ["all", "전체"],
    ["old", "구약"],
    ["new", "신약"],
    ["commentary", "해설 있는 권"],
  ]
    .map(
      ([v, t]) =>
        `<button data-filter="${v}" aria-pressed="${v === "all"}">${t}</button>`,
    )
    .join(
      "",
    )}</div><p id="results" class="muted" aria-live="polite"></p><div class="books" id="book-list"></div>`;
}
function filterBooks(filter = "all", q = "") {
  const rows = books
    .map((b, i) => ({ ...b, i }))
    .filter(
      (b) =>
        (filter === "all" ||
          (filter === "old" && b.i < 39) ||
          (filter === "new" && b.i >= 39) ||
          (filter === "commentary" && index[b.i])) &&
        b.name.includes(q.trim()),
    );
  document.querySelector("#results").textContent = `${rows.length}권`;
  document.querySelector("#book-list").innerHTML =
    rows
      .map(
        (b) =>
          `<a class="book" href="${url(b.i)}" style="--cover:${color(b.i)}"><strong>${esc(b.name)}</strong><small>${b.chapters}장${index[b.i] ? " · 해설 있음" : ""}</small></a>`,
      )
      .join("") ||
    '<p class="empty">검색 결과가 없습니다. 다른 성경 이름을 입력해 주세요.</p>';
}
function bookScreen(b) {
  const bk = books[b];
  return `<a class="back" href="#books">‹ 성경 찾기</a><p class="eyebrow">${b < 39 ? "구약" : "신약"} 성경</p><h1>${esc(bk.name)}</h1><p class="muted">${bk.chapters}장 · ${bk.verses.toLocaleString()}절${index[b] ? " · 키워드 해설 제공" : ""}</p><h2>장 선택</h2><div class="chapters">${Array.from({ length: bk.chapters }, (_, i) => `<a class="chapter-tile" href="${url(b, i + 1)}" aria-label="${i + 1}장${index[b]?.includes(i + 1) ? ", 해설 있음" : ""}">${i + 1}${index[b]?.includes(i + 1) ? '<span class="dot" aria-hidden="true">●</span>' : ""}</a>`).join("")}</div>`;
}
function studyWords(text, hasPublicPhoto) {
  const wordButton = (word) => `<button class="verse-photo-word" type="button" aria-haspopup="dialog"
    aria-controls="bethlehem-photo" data-study-word>${esc(word)}</button>`;
  return text.split(/([\p{L}\p{M}\p{N}]+)/u).map((part, index) => {
    if (index % 2 === 0) return esc(part);
    if (hasPublicPhoto && part.startsWith(bethlehemPhoto.word)) {
      return wordButton(bethlehemPhoto.word) + esc(part.slice(bethlehemPhoto.word.length));
    }
    return wordButton(part);
  }).join("");
}

function verseMarkup(b, chapters, refs, term = "", defaultChapter = null, target = null, study = false) {
  const out = [];
  for (const { chapter, verse, text } of parseRefs(
    refs,
    chapters,
    defaultChapter,
  )) {
    const selected = target && verse >= target.first && verse <= target.last;
    const first = selected && verse === target.first;
    const context = first
      ? `<h2 id="verse-reference">${esc(books[b].name)} ${chapter}:${verse}${target.last === verse ? "" : `–${target.last}`}</h2>
         <div class="sermon-actions">
           <a class="secondary" href="#research-${b}-${chapter}-${target.first}-${target.last}">본문 연구</a>
           ${sermonPassageLink(b, chapter, target)}
         </div>`
      : "";
    const back = first && target.canReturn
      ? '<button type="button" class="secondary verse-return" data-verse-back>읽던 곳으로 돌아가기</button>'
      : "";
    const label = `${chapter}:${verse}`;
    const linkedNumber = `<a href="${verseUrl(b, chapter, verse)}" aria-label="${chapter}장 ${verse}절로 이동">${label}</a>`;
    let words = esc(text);
    if (term) {
      words = words.split(esc(term)).join(`<mark>${esc(term)}</mark>`);
    } else if (study) {
      words = studyWords(text, b === bethlehemPhoto.book && chapter === bethlehemPhoto.chapter && verse === bethlehemPhoto.verse);
    }
    const studyButton = study
      ? `<button type="button" class="verse-study-button" aria-label="${verse}절 내 자료" aria-haspopup="dialog"
          aria-controls="bethlehem-photo" data-study-verse>내 자료</button>` : "";
    out.push(
      `${context}${back}<p class="verse${selected ? " verse-selected" : ""}"${term ? "" : ` id="${verseId(chapter, verse)}"`}${study ? ` data-study-position="${verse}"` : ""}${first ? ' tabindex="-1" aria-describedby="verse-reference" data-verse-target' : ""}><sup>${linkedNumber}</sup>${words}${studyButton}</p>`,
    );
  }
  return out.join("");
}
function linkedReferences(text) {
  // Match only complete book names from the catalog and keep adjacent Korean particles.
  const names = books.map(({ name }) => name).sort((a, b) => b.length - a.length);
  const alternatives = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}])((${alternatives.join("|")})\\s+(\\d+):(\\d+)(?:\\s*[-–]\\s*(\\d+))?)(?![\\d:–-])`,
    "gu",
  );
  let end = 0;
  let rendered = "";
  for (const match of text.matchAll(pattern)) {
    const [whole, prefix, label, name, chapter, first, last = first] = match;
    const b = books.findIndex((book) => book.name === name);
    if (+chapter < 1 || +chapter > books[b].chapters || +first < 1 || +last < +first) continue;
    rendered += esc(text.slice(end, match.index) + prefix);
    rendered += `<a class="related-verse" href="${verseUrl(b, +chapter, +first, +last)}">${esc(label)}</a>`;
    end = match.index + whole.length;
  }
  return rendered + esc(text.slice(end));
}
const claimTypes = {
  observation: "본문 관찰",
  background: "역사·문화 배경",
  interpretation: "해석",
  application: "적용",
};
const claimStatuses = {
  draft: "초안",
  pending: "검토 대기",
  reviewed: "검토 완료",
  disputed: "견해 차이",
  "correction-needed": "수정 검토 중",
};
function claimMarkup(claim, sources) {
  const { review } = claim;
  const refs = claim.refs.map(({ book, chapter, first, last }) => {
    const label = `${books[book].name} ${chapter}:${first}${last === first ? "" : `–${last}`}`;
    return `<a class="claim-reference" href="${verseUrl(book, chapter, first, last)}">${esc(label)}</a>`;
  }).join(" · ");
  const citations = claim.sources.map((id) => {
    const { title, citation, kind, url, termsUrl } = sources[id];
    const label = kind === "handoff" ? "문장 출처" : "참고 자료";
    const sourceHref = httpsSourceUrl(url);
    const termsHref = httpsSourceUrl(termsUrl);
    const source = sourceHref
      ? `<a href="${esc(sourceHref)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`
      : esc(title);
    const terms = termsHref
      ? ` · <a href="${esc(termsHref)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(title)} 이용 조건">이용 조건</a>`
      : "";
    return `<p>${label} · ${source} · ${esc(citation)}${terms}</p>`;
  }).join("");
  const reviewer = review.reviewer
    ? `<p>검토 기록 · ${esc(review.reviewer)} · ${esc(review.date)}</p>`
    : "";
  return `<li data-claim-id="${esc(claim.id)}"><div>
    <p class="claim-label">${esc(claimTypes[claim.type])} · ${esc(claimStatuses[review.status])}</p>
    <p class="claim-text">${linkedReferences(claim.text)}</p>
    ${review.note ? `<p class="notice claim-note">검토 안내 · ${esc(review.note)}</p>` : ""}
    <details class="claim-sources"><summary>출처와 확인 구절</summary>
      ${refs ? `<p>확인 구절 · ${refs}</p>` : ""}
      ${citations || "<p>등록된 출처 없음</p>"}
      ${reviewer}
    </details>
  </div></li>`;
}
function chapterVerseForm(total) {
  return `<form class="verse-form" id="verse-form"><label for="verse-number">절 번호</label><input id="verse-number" name="verse" type="number" inputmode="numeric" min="1" max="${total}" step="1" required><label for="verse-end">끝 절 (선택)</label><input id="verse-end" name="end" type="number" inputmode="numeric" min="1" max="${total}" step="1"><button type="submit" class="secondary">절 이동</button></form>`;
}
function sermonPassageLink(book, chapter, target) {
  const range = target
    ? ":" + target.first + (target.last === target.first ? "" : "–" + target.last)
    : "";
  const label = `${books[book].name} ${chapter}${range || "장"}`;
  return `<a class="secondary" href="#sermons?passage=${encodeURIComponent(label)}">이 본문으로 설교 노트</a>`;
}
function chapterScreen(b, c, bible, d, target, expanded) {
  const name = esc(books[b].name);
  const verses = bible.chapters[c - 1].length;
  const commentary = d ? `
    <section aria-labelledby="chapter-commentary">
      <h2 id="chapter-commentary" tabindex="-1">이 장의 주석</h2>
      <div class="keyword-list">${d.keywords.map((keyword) => `
        <a class="keyword" href="${keywordHref(keyword.id)}">
          <span><h3>${esc(keyword.title)}</h3><small class="muted">${name} ${esc(keyword.refs)}</small></span>
          <span aria-hidden="true">›</span>
        </a>`).join("")}</div>
    </section>` : "";
  return `
    <div class="lesson">
      <a class="back" href="${url(b)}">‹ ${name} 장 선택</a>
      <h1>${name} ${c}장</h1>
      <div class="chips" aria-label="장 이동">${Array.from({ length: books[b].chapters }, (_, i) =>
        `<a href="${url(b, i + 1)}" ${i + 1 === c ? 'aria-current="page"' : ""}>${i + 1}장</a>`).join("")}</div>
      ${d ? '<button id="show-chapter-commentary" class="secondary" type="button">이 장의 주석 보기</button>' : ""}
      <details id="chapter-text" data-chapter="${url(b, c)}" ${expanded ? "open" : ""}>
        <summary>본문 읽기 · ${verses}절</summary>
        ${chapterVerseForm(verses)}
        <p class="muted">단어를 누르거나 절 끝의 ‘내 자료’에서 그림과 답변을 저장할 수 있습니다.</p>
        <p class="study-incoming" id="study-incoming"${hasStudyShare() ? "" : " hidden"}>공유한 자료를 저장할 절이나 단어를 눌러 주세요.</p>
        ${target ? "" : `<div class="sermon-actions">${sermonPassageLink(b, c, null)}</div>`}
        <section class="paper" aria-label="개역한글 본문">
          ${verseMarkup(b, bible.chapters, `${c}:1–${verses}`, "", null, target, true)}
          ${copyright}
        </section>
      </details>
      <dialog id="bethlehem-photo" class="verse-photo-dialog" aria-labelledby="bethlehem-photo-title">
        <div class="verse-photo-heading">
          <div><p id="study-reference"></p><h2 id="bethlehem-photo-title"></h2></div>
          <form method="dialog"><button class="secondary" autofocus>닫기</button></form>
        </div>
        <div class="verse-photo-content">
          <div id="bethlehem-photo-content"></div>
          ${personalStudyMarkup}
        </div>
      </dialog>
      ${commentary}
    </div>`;
}
function keywordScreen(b, c, keyword, bible, d, sources) {
  const name = esc(books[b].name);
  return `
    <article class="lesson">
      <a class="back" data-reading-back href="${url(b, c)}">‹ ${name} ${c}장</a>
      <h1>${esc(keyword.title)}</h1>
      <button class="secondary" id="favorite" aria-pressed="${favorites.has(keyword.id)}">즐겨찾기</button>
      <p class="muted">${name} ${esc(keyword.refs)}${d.origin === "ai-draft" ? " · AI 초안" : ""}</p>
      <ol class="facts">${keyword.claims.map((claim) => claimMarkup(claim, sources)).join("")}</ol>
      <section class="paper">
        <h2>본문에서 확인하기</h2>
        ${verseMarkup(b, bible.chapters, keyword.refs, keyword.term, c)}
        ${copyright}
      </section>
    </article>`;
}
async function favoriteTitles() {
  const titles = new Map();
  for (const id of favorites) {
    const {book: b, chapter: c} = parseKeywordId(id);
    if (!books[b] || c > books[b].chapters || !index[b]?.includes(c)) {
      favorites.delete(id);
      continue;
    }
    try {
      const d = await load(`data/commentary/${b}/${c}.json`);
      const keyword = d.keywords.find((word) => word.id === id);
      if (keyword) titles.set(id, keyword.title);
      else favorites.delete(id);
    } catch {
      /* Keep bookmarks if a temporary network error prevents validation. */
    }
  }
  return titles;
}
function settingsScreen(titles) {
  return `<section class="lesson"><a class="back" href="#home">‹ 홈</a><h1>읽기 설정과 정보</h1><h2>글자 크기</h2><div class="filters" role="group" aria-label="글자 크기">${[
    ["small", "작게"],
    ["medium", "보통"],
    ["large", "크게"],
  ]
    .map(
      ([size, label]) =>
        `<button data-size="${size}" aria-pressed="${fontSize === size}">${label}</button>`,
    )
    .join(
      "",
    )}</div><p id="save-status" role="status">${storageAvailable ? "설정과 학습 기록을 이 기기에 저장합니다." : "이 브라우저에서는 저장할 수 없습니다. 이번 방문 동안만 유지됩니다."}</p><h2>즐겨찾기</h2>${
    favorites.size
      ? `<ul>${[...favorites]
          .map((id) => {
            const {book: b, chapter: c} = parseKeywordId(id);
            return `<li><a class="back" href="${keywordHref(id)}">${esc(books[b].name)} ${c}장 · ${esc(titles.get(id) || "키워드")}</a></li>`;
          })
          .join("")}</ul>`
      : '<p class="muted">키워드 해설에서 즐겨찾기를 눌러 모아 보세요.</p>'
  }<h2>이 앱에 관하여</h2><p>본문 66권 · 키워드 해설 현재 룻기 4장 제공</p><p>버전 ${esc(APP_VERSION)}</p><p>성경전서 개역한글판 © 대한성서공회 1961</p><p>전자본문 출처: <a href="https://github.com/thiagobodruk/bible/blob/master/json/ko_krv.json" target="_blank" rel="noopener noreferrer">thiagobodruk/bible ko_krv.json</a>. 1961년 인쇄본과 전 구절을 대조한 자료가 아닙니다. 본문 문자열은 원본을 보존합니다.</p><p>본문과 해설을 구분해 읽어 주세요. 해석에 견해 차이가 있을 수 있습니다. 룻기 전달 해설 중 검토 중인 표현은 해당 키워드에 안내합니다.</p><p>이어 읽기, 즐겨찾기, 설교 노트는 이 브라우저에 저장됩니다. 브라우저 데이터를 지우면 이 기록도 사라집니다.</p>${personalStudyCloud ? "<p>‘내 AI 자료’는 이 브라우저에 저장하거나 Google 계정에 연결해 기기 간 동기화할 수 있습니다.</p>" : ""}<p>설치와 오프라인 저장 상태는 아래 ‘설치·오프라인 저장’에서 확인하세요.</p></section>`;
}
document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: "start" });
});
async function route() {
  rememberReadingView();
  disposeView?.();
  disposeView = undefined;
  const returnFocus = currentEntry?.returnFocus;
  const ticket = ++epoch;
  const entry = entryForLocation();
  currentEntry = entry;
  const savedView = entryViews.get(entry.key);
  main.innerHTML = '<p role="status">말씀을 펼치고 있습니다…</p>';
  try {
    [books, index] = await Promise.all([
      load("data/books.json"),
      load("data/commentary/index.json"),
    ]);
    const raw = entry.hash.slice(1);
    const h = !raw || raw === "start" || raw === "main" ? "home" : raw;
    if (last && (!books[last.b] || last.c > books[last.b].chapters))
      last = null;
    let html,
      readingOpened = false,
      verseTarget = null,
      setup = () => {};
    const shareRoute = /^shared-(image|answer|gemini)-(.+)$/.exec(h);
    if (shareRoute) {
      const [, kind, id] = shareRoute;
      const answer = kind !== "image";
      const received = await acceptStudyShare(kind, id);
      if (ticket !== epoch) return;
      if (received) {
        const target = shareDestination();
        if (target && books[target.book]?.chapters >= target.chapter) {
          const bible = await load(`data/bible/${target.book}.json`);
          if (ticket !== epoch) return;
          if (bible.chapters[target.chapter - 1]?.[target.verse - 1] !== undefined) {
            const next = makeEntry(verseUrl(target.book, target.chapter, target.verse));
            next.sharedPosition = target;
            history.replaceState({ ...history.state, readingEntry: next }, "", next.hash);
            return route();
          }
        }
        html = `<section class="lesson">
          <h1>공유한 ${answer ? "답변" : "그림"}</h1>
          <p>저장할 단어나 절 끝의 ‘내 자료’를 눌러 주세요.</p>
          <a class="primary" href="#books">저장 위치 찾기</a>
        </section>`;
      } else {
        html = `<section class="lesson">
          <h1>${answer ? "답변을" : "그림을"} 받을 수 없습니다</h1>
          <p>${answer
            ? "AI 앱에서 답변 글을 선택해 공유해 주세요. 최대 16,000자까지 저장할 수 있습니다."
            : "20MB 이하의 JPG, PNG, WebP 그림 한 장을 다시 공유해 주세요."}</p>
          <a class="secondary" href="#home">홈으로 돌아가기</a>
        </section>`;
      }
    } else if (h === "home") {
      html = home();
      setup = () => {
        main.querySelector("#open-offline").onclick = () => {
          document.querySelector("#offline-controls").open = true;
          const download = document.querySelector("#download-bible");
          download.scrollIntoView({ block: "center" });
          if (!download.disabled) download.focus({ preventScroll: true });
        };
      };
    }
    else if (h === "search" || h.startsWith("search?")) {
      const { showSearch } = await import("./lib/search-screen.js");
      if (ticket !== epoch) return;
      const params = new URLSearchParams(h.slice("search".length));
      html = '<section id="scripture-search" class="lesson"></section>';
      setup = () => showSearch(main.querySelector("#scripture-search"), {
        books, query: params.get("q") ?? "", bookFilter: params.get("book") ?? "",
        loadBook: (book) => load(`data/bible/${book}.json`),
        chapterHref: url, verseHref: verseUrl, navigate: navigateReading,
      });
    } else if (h === "visuals") {
      const { mountVisualGallery } = await import("./features/bible-visuals/gallery.js");
      if (ticket !== epoch) return;
      html = '<section class="verse-research visual-gallery"></section>';
      setup = () => mountVisualGallery(main.querySelector(".visual-gallery"), books);
    } else if (h.startsWith("research-")) {
      const parts = /^research-(\d+)-(\d+)-(\d+)-(\d+)$/.exec(h);
      if (!parts) throw Error("연구할 장절을 확인해 주세요.");
      const [book, chapter, first, last] = parts.slice(1).map(Number);
      const [{ mountVerseResearch }, { mountOriginalLanguage, mountVisualResources }] =
        await Promise.all([
          import("./features/verse-research/index.js"),
          import("./features/verse-research/resources.js"),
        ]);
      if (ticket !== epoch) return;
      html = '<section id="verse-research-root"></section>';
      setup = () => {
        const root = main.querySelector("#verse-research-root");
        const research = mountVerseResearch(root, {
          passage: { book, chapter, first, last }, loadJson: load,
          slots: { originalLanguage: mountOriginalLanguage, resources: mountVisualResources },
        });
        disposeView = () => research.destroy();
        return research.ready;
      };
    } else if (h === "sermons" || h.startsWith("sermons?")) {
      const { showSermonNotebook } = await import("./lib/sermon-notebook.js");
      if (ticket !== epoch) return;
      const reference = new URLSearchParams(h.slice("sermons".length)).get("passage") ?? "";
      html = '<section id="sermon-notebook" class="lesson"></section>';
      setup = () => showSermonNotebook(main.querySelector("#sermon-notebook"), {
        books, reference, loadBook: (book) => load(`data/bible/${book}.json`),
      });
    } else if (h === "settings") {
      const titles = await favoriteTitles();
      if (ticket !== epoch) return;
      html = settingsScreen(titles);
      setup = () =>
        document.querySelectorAll("[data-size]").forEach(
          (button) =>
            (button.onclick = () => {
              fontSize = button.dataset.size;
              document.documentElement.dataset.fontSize = fontSize;
              persist();
              document
                .querySelectorAll("[data-size]")
                .forEach((b) => b.setAttribute("aria-pressed", b === button));
              document.querySelector("#save-status").textContent =
                storageAvailable
                  ? "글자 크기를 저장했습니다."
                  : "저장할 수 없어 이번 방문 동안만 적용합니다.";
            }),
        );
    } else if (h === "books") {
      html = catalog();
      setup = () => {
        let f = "all";
        const s = document.querySelector("#search");
        s.addEventListener("input", () => filterBooks(f, s.value));
        document.querySelectorAll("[data-filter]").forEach(
          (btn) =>
            (btn.onclick = () => {
              f = btn.dataset.filter;
              document
                .querySelectorAll("[data-filter]")
                .forEach((x) => x.setAttribute("aria-pressed", x === btn));
              filterBooks(f, s.value);
            }),
        );
        filterBooks();
      };
    } else {
      const m = h.match(/^b-(\d+)(?:-(\d+)(?:-k(\d+)|-(done)|-v(\d+)(?:-(\d+))?|-kw-([a-z][a-z0-9-]*))?)?$/);
      if (!m) throw Error("찾을 수 없는 화면입니다.");
      const b = +m[1],
        c = m[2] ? +m[2] : 0,
        hasKeyword = m[3] !== undefined || m[7] !== undefined;
      if (
        !books[b] ||
        (m[2] && (c < 1 || c > books[b].chapters)) ||
        ((hasKeyword || m[4] || m[5]) && !c)
      )
        throw Error("존재하지 않는 권 또는 장입니다.");
      if (!c) html = bookScreen(b);
      else {
        const [bible, d] = await Promise.all([
          load(`data/bible/${b}.json`),
          index[b]?.includes(c) ? load(`data/commentary/${b}/${c}.json`) : null,
        ]);
        if (ticket !== epoch) return;
        let selectedKeyword;
        readingOpened = true;
        if (hasKeyword) {
          const id = m[7] ? `${b}-${c}-${m[7]}` : legacyKeywordId(b, c, +m[3]);
          const k = d?.keywords.findIndex((word) => word.id === id) ?? -1;
          if (k < 0) throw Error("이 키워드는 아직 준비되지 않았습니다.");
          selectedKeyword = d.keywords[k];
          const sources = await load("data/commentary/sources.json");
          if (ticket !== epoch) return;
          html = keywordScreen(b, c, selectedKeyword, bible, d, sources);
          setup = () => {
            const favorite = document.querySelector("#favorite");
            favorite.onclick = () => {
              if (favorites.has(id)) favorites.delete(id);
              else favorites.add(id);
              persist();
              favorite.setAttribute("aria-pressed", favorites.has(id));
            };
          };
        } else {
          const total = bible.chapters[c - 1].length;
          if (m[5]) {
            const first = Number(m[5]);
            const last = Number(m[6] ?? m[5]);
            if (first < 1 || last < first || last > total)
              throw Error("존재하지 않거나 순서가 올바르지 않은 절입니다.");
            verseTarget = { first, last, canReturn: Boolean(entry.origin) };
          }
          const expanded = savedView?.expanded ?? true;
          html = chapterScreen(b, c, bible, d, verseTarget, expanded);
          setup = () => {
            const verseForm = main.querySelector("#verse-form");
            const endInput = verseForm.elements.end;
            endInput.oninput = () => endInput.setCustomValidity("");
            verseForm.elements.verse.oninput = () => endInput.setCustomValidity("");
            verseForm.onsubmit = (event) => {
              event.preventDefault();
              const first = verseForm.elements.verse.valueAsNumber;
              const last = endInput.value ? endInput.valueAsNumber : first;
              if (last < first) {
                endInput.setCustomValidity("끝 절을 시작 절과 같거나 뒤에 지정해 주세요.");
                endInput.reportValidity();
                return;
              }
              if (Number.isSafeInteger(first) && Number.isSafeInteger(last) && first >= 1 && last <= total)
                navigateReading(verseUrl(b, c, first, last));
            };
            const commentaryButton = main.querySelector("#show-chapter-commentary");
            if (commentaryButton) commentaryButton.onclick = () => main.querySelector("#chapter-commentary").focus();
            const back = main.querySelector("[data-verse-back]");
            if (back) back.onclick = () => history.back();
            const dialog = main.querySelector("#bethlehem-photo");
            const content = dialog.querySelector("#bethlehem-photo-content");
            const personalStudy = mountPersonalStudy(dialog);
            disposeView = personalStudy.dispose;
            const chapterText = main.querySelector("#chapter-text");
            const openStudy = (button) => {
              const isWord = button.hasAttribute("data-study-word");
              const verse = Number(button.closest("[data-study-position]").dataset.studyPosition);
              const word = isWord ? button.textContent : "";
              const reference = `${books[b].name} ${c}:${verse}`;
              dialog.querySelector("#study-reference").textContent = isWord ? reference : "개역한글";
              dialog.querySelector("#bethlehem-photo-title").textContent = word || reference;
              content.replaceChildren();
              if (b === bethlehemPhoto.book && c === bethlehemPhoto.chapter &&
                  verse === bethlehemPhoto.verse && word === bethlehemPhoto.word) {
                mountVisualResources(content, {
                  passage: { book: b, chapter: c, first: verse, last: verse }, compact: true,
                });
              }
              const position = { book: b, chapter: c, verse, word };
              rememberShareDestination(position);
              personalStudy.open({ ...position, reference, text: bible.chapters[c - 1][verse - 1] });
              dialog.showModal();
            };
            chapterText.addEventListener("click", (event) => {
              const button = event.target.closest("[data-study-word], [data-study-verse]");
              if (!button || dialog.open) return;
              if (button.hasAttribute("data-study-word") && event.detail > 0 &&
                  document.getSelection()?.isCollapsed === false) return;
              openStudy(button);
            });
            dialog.addEventListener("close", () => {
              main.querySelector("#study-incoming")?.toggleAttribute("hidden", !hasStudyShare());
            });
            if (hasStudyShare() && entry.sharedPosition) {
              const { verse, word } = entry.sharedPosition;
              const line = chapterText.querySelector(`[data-study-position="${verse}"]`);
              const button = word
                ? [...(line?.querySelectorAll("[data-study-word]") ?? [])].find((node) => node.textContent === word)
                : line?.querySelector("[data-study-verse]");
              if (button) openStudy(button);
            }
          };
        }
        if (ticket === epoch)
          last = {
            b,
            c,
            href: verseTarget
              ? verseUrl(b, c, verseTarget.first, verseTarget.last)
              : selectedKeyword ? keywordHref(selectedKeyword.id) : url(b, c),
          };
      }
    }
    if (ticket !== epoch) return;
    main.innerHTML = html;
    await setup();
    if (ticket !== epoch || entry.hash !== location.hash) return;
    if (savedView?.sources.length) {
      const openSources = new Set(savedView.sources);
      for (const panel of main.querySelectorAll(commentarySources))
        panel.open = openSources.has(panel.closest("[data-claim-id]").dataset.claimId);
    }
    persist();
    if (readingOpened) dispatchEvent(new Event("bible-reading-opened"));
    document.title = `${main.querySelector("h1")?.textContent ?? "학습"} | 개역한글 키워드 주석`;
    document.querySelectorAll(".bottom a").forEach((a) => {
      const active =
        a.hash === "#home"
          ? h === "home"
          : a.hash === "#books"
            ? h === "books" || h.startsWith("b-") || h.startsWith("research-")
            : a.hash === "#search"
              ? h === "search" || h.startsWith("search?")
              : h === "settings";
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (savedView || verseTarget) await document.fonts.ready;
    if (ticket !== epoch || entry.hash !== location.hash || main.querySelector("dialog[open]")) return;
    if (savedView) {
      const sourceLink = returnFocus?.entryKey === entry.key
        ? main.querySelectorAll(commentaryVerseLinks)[returnFocus.linkIndex]
        : null;
      (sourceLink ?? main).focus({ preventScroll: true });
      scrollTo(0, savedView.top);
    } else if (!showSelectedVerse()) {
      (main.querySelector(".verse-research__title") ?? main).focus({ preventScroll: true });
      scrollTo(0, 0);
    }
  } catch (error) {
    if (ticket !== epoch) return;
    main.innerHTML = `<h1>화면을 열 수 없습니다</h1><p>${esc(error.message)}</p><a class="primary" href="#books">성경 찾기로 이동</a><button class="secondary" id="retry">다시 시도</button>`;
    document.querySelector("#retry").onclick = route;
    main.focus({ preventScroll: true });
    scrollTo(0, 0);
  }
}
addEventListener("hashchange", route);
route();

initPwa();
initDeveloperSupport();
