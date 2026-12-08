import { APP_VERSION } from "./lib/version.js";
import { READING_VERSION, readState, writeState } from "./lib/storage.js";
import { keywordHref, legacyKeywordId, parseKeywordId } from "./lib/keyword-ids.js";
import { initPwa } from "./lib/pwa.js";
import { parseRefs } from "./lib/refs.js";
import { countByChapter, countBook } from "./lib/count.js";
import { chapterTitles } from "./lib/learning-meta.js";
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
const completed = new Set(restored.state.completed);
function persist() {
  storageAvailable = writeState({
    version: READING_VERSION,
    last,
    completed: [...completed],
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
const entryViews = new Map();
const chapterViews = new Map();
let renderedEntry;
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
  if (!renderedEntry) return;
  const text = main.querySelector("#chapter-text");
  if (!text && !main.querySelector(".facts")) return;
  const sources = [...main.querySelectorAll(".claim-sources[open]")].map(
    (panel) => panel.closest("[data-claim-id]").dataset.claimId,
  );
  const view = { top: scrollY, expanded: text?.open, sources };
  entryViews.set(renderedEntry.key, view);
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
function navigateReading(href, restoreChapter = false) {
  if (href === location.hash) {
    if (renderedEntry) showSelectedVerse();
    return;
  }
  const entry = makeEntry(href, location.hash);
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
  const origin = renderedEntry?.origin;
  if (returnToChapter && (origin === href || origin?.startsWith(`${href}-v`)))
    history.back();
  else navigateReading(href, returnToChapter);
});
const countDone = (b, c) =>
  [...completed].filter((x) => x.startsWith(`${b}-${c}-`)).length;
const progress = (n, total, label = "살펴본 키워드") =>
  `<div class="progress" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}"><span style="width:${(n / total) * 100}%"></span></div>`;
function path() {
  return `<ol class="path">${[1, 2, 3, 4]
    .map((c) => {
      const n = countDone(7, c);
      return `<li class="${n === 4 ? "done" : (last?.b === 7 ? last.c : 1) === c ? "current" : ""}"><span class="node" aria-hidden="true">${n === 4 ? "✓" : c}</span><a href="${url(7, c)}"><span><strong>룻기 ${c}장</strong><small>${chapterTitles[7][c]}</small></span><span class="pill">${n}/4</span></a></li>`;
    })
    .join("")}</ol>`;
}
function home() {
  const b = last?.b ?? 7,
    c = last?.c ?? 1,
    n = countDone(b, c),
    href = last?.href ?? url(7, 1);
  return `<div class="home-grid"><section><div class="intro"><p class="eyebrow">오늘의 말씀 공부</p><h1>한 장의 말씀에서,<br>깊어지는 이해.</h1><p class="muted">짧은 키워드를 따라 본문과 배경을 살펴보세요.</p></div><div class="today"><div class="book-art" aria-hidden="true">${esc(books[b].name)}</div><small class="eyebrow">${last ? "이어서 살펴보기" : "첫 번째 여정"}</small><h2>${esc(books[b].name)} ${c}장</h2><p>${b === 7 ? chapterTitles[7][c] : "말씀을 한 절씩 읽어 보세요."}</p>${index[b]?.includes(c) ? progress(n, 4) + `<small class="muted">키워드 ${n} / 4개 살펴봄</small>` : ""}<a class="primary wide" href="${href}">${last ? "이어 읽기" : "룻기 학습 시작"}</a></div><div class="section quiet"><h3>내 속도로 읽어요</h3><p class="muted">한 번에 키워드 하나만 읽어도 좋습니다. 원하는 권과 장을 자유롭게 펼쳐 보세요.</p><div class="sermon-actions"><a class="secondary" href="#books">성경 66권 찾아보기</a><a class="secondary" href="#sermons">설교 노트</a></div></div></section><section><div class="section-head"><h2>룻기, 네 장의 여정</h2><span class="pill">해설 16개</span></div><p class="muted">돌아옴에서 새로운 시작까지</p>${path()}<div class="quiet"><small class="muted">${storageAvailable ? "읽은 위치와 키워드는 이 기기에 저장됩니다." : "저장할 수 없어 이번 방문 동안만 기록이 유지됩니다."}<br>성경 본문과 해설은 구분해서 읽어 주세요.</small></div></section></div>`;
}
function catalog() {
  return `<a class="back" href="#home">‹ 오늘의 학습</a><h1>어느 말씀을 펼칠까요?</h1><p class="muted">66권의 본문을 읽고, 룻기에서 키워드 해설을 만나세요.</p><input type="search" id="search" placeholder="성경 이름 검색" aria-label="성경 이름 검색"><div class="filters" role="group" aria-label="성경 분류">${[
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
  return `<a class="back" href="#books">‹ 성경 찾기</a><p class="eyebrow">${b < 39 ? "구약" : "신약"} 성경</p><h1>${esc(bk.name)}</h1><p class="muted">${bk.chapters}장 · ${bk.verses.toLocaleString()}절${index[b] ? " · 키워드 해설 제공" : ""}</p>${b === 7 ? path() : ""}<h2>장 선택</h2><div class="chapters">${Array.from({ length: bk.chapters }, (_, i) => `<a class="chapter-tile" href="${url(b, i + 1)}" aria-label="${i + 1}장${index[b]?.includes(i + 1) ? ", 해설 있음" : ""}">${i + 1}${index[b]?.includes(i + 1) ? '<span class="dot" aria-hidden="true">●</span>' : ""}</a>`).join("")}</div>`;
}
function verseMarkup(b, chapters, refs, term = "", defaultChapter = null, target = null) {
  const out = [];
  for (const { chapter, verse, text } of parseRefs(
    refs,
    chapters,
    defaultChapter,
  )) {
    const selected = target && verse >= target.first && verse <= target.last;
    const first = selected && verse === target.first;
    const context = first
      ? `<h2 id="verse-reference">${esc(books[b].name)} ${chapter}:${verse}${target.last === verse ? "" : `–${target.last}`}</h2><div class="sermon-actions">${sermonPassageLink(b, chapter, target)}</div>`
      : "";
    const back = first && target.canReturn
      ? '<button type="button" class="secondary verse-return" data-verse-back>읽던 곳으로 돌아가기</button>'
      : "";
    const label = `${chapter}:${verse}`;
    const linkedNumber = `<a href="${verseUrl(b, chapter, verse)}" aria-label="${chapter}장 ${verse}절로 이동">${label}</a>`;
    out.push(
      `${context}${back}<p class="verse${selected ? " verse-selected" : ""}"${term ? "" : ` id="${verseId(chapter, verse)}"`}${first ? ' tabindex="-1" aria-describedby="verse-reference" data-verse-target' : ""}><sup>${linkedNumber}</sup>${
        term ? esc(text).split(esc(term)).join(`<mark>${esc(term)}</mark>`) : esc(text)
      }</p>`,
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
    const { title, citation, kind } = sources[id];
    const label = kind === "handoff" ? "문장 출처" : "참고 자료";
    return `<p>${label} · ${esc(title)} · ${esc(citation)}</p>`;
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
  return `<div class="lesson"><a class="back" href="${url(b)}">‹ ${esc(books[b].name)} 장 선택</a><h1>${esc(books[b].name)} ${c}장</h1><div class="chips" aria-label="장 이동">${Array.from({ length: books[b].chapters }, (_, i) => `<a href="${url(b, i + 1)}" ${i + 1 === c ? 'aria-current="page"' : ""}>${i + 1}장</a>`).join("")}</div>${d ? `<div class="section-head"><h2>오늘 살펴볼 키워드</h2><span class="pill">${countDone(b, c)}/${d.keywords.length}</span></div><div class="keyword-list">${d.keywords.map((k, i) => `<a class="keyword" href="${keywordHref(k.id)}"><span class="number">${completed.has(k.id) ? "✓" : i + 1}</span><span><h3>${esc(k.title)}</h3><p>${esc(k.claims[0].text)}</p><small class="muted">${esc(k.refs)}</small></span><span aria-hidden="true">›</span></a>`).join("")}</div>` : '<p class="notice">이 장의 키워드 해설은 아직 준비 중입니다. 본문을 먼저 읽어 보세요.</p>'}<details id="chapter-text" data-chapter="${url(b, c)}" ${expanded ? "open" : ""}><summary>본문 읽기 · ${bible.chapters[c - 1].length}절</summary>${chapterVerseForm(bible.chapters[c - 1].length)}${target ? "" : `<div class="sermon-actions">${sermonPassageLink(b, c, null)}</div>`}<section class="paper" aria-label="개역한글 본문">${verseMarkup(b, bible.chapters, `${c}:1–${bible.chapters[c - 1].length}`, "", null, target)}${copyright}</section></details></div>`;
}
function keywordScreen(b, c, k, bible, d, sources) {
  const x = d.keywords[k],
    per = countByChapter(bible.chapters, x.term),
    max = Math.max(...per, 1);
  return `<article class="lesson"><a class="back" data-reading-back href="${url(b, c)}">‹ ${esc(books[b].name)} ${c}장 키워드</a><div class="section-head"><p class="eyebrow">키워드 ${k + 1} / ${d.keywords.length}</p><span class="pill">${d.origin === "ai-draft" ? "AI 초안" : "키워드 해설"}</span></div>${progress(k + 1, d.keywords.length, "현재 키워드 위치")}<h1>${esc(x.title)}</h1><button class="secondary" id="favorite" aria-pressed="${favorites.has(x.id)}">즐겨찾기</button><p class="muted">${esc(books[b].name)} ${esc(x.refs)} · 검색어 ‘${esc(x.term)}’</p><ol class="facts">${x.claims.map((claim) => claimMarkup(claim, sources)).join("")}</ol><section class="paper"><h2>본문에서 확인하기</h2>${verseMarkup(b, bible.chapters, x.refs, x.term, c)}${copyright}</section><section><h2>이 권에서의 등장</h2><p class="muted">‘${esc(x.term)}’이 나오는 절 ${per.reduce((a, n) => a + n, 0)}개 · 같은 절은 한 번 계산</p><div class="bars" role="img" aria-label="${per.map((n, i) => `${i + 1}장 ${n}절`).join(", ")}">${per.map((n, i) => `<div class="bar ${i + 1 === c ? "active" : ""}"><span>${n}</span><i style="height:${(n / max) * 78}px"></i><label>${i + 1}장</label></div>`).join("")}</div><button class="secondary" id="global-count">성경 전체 등장 절 수 보기</button><div id="global-result" aria-live="polite"></div></section><div class="lesson-actions">${k ? `<a class="secondary" href="${keywordHref(d.keywords[k - 1].id)}">이전 키워드</a>` : ""}<button class="primary" id="next">${k + 1 === d.keywords.length ? "이 장 학습 마치기" : "읽었어요 · 다음 키워드"}</button></div></article>`;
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
  return `<section class="lesson"><a class="back" href="#home">‹ 오늘의 학습</a><h1>읽기 설정과 정보</h1><h2>글자 크기</h2><div class="filters" role="group" aria-label="글자 크기">${[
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
  }<h2>이 앱에 관하여</h2><p>본문 66권 · 키워드 해설 현재 룻기 4장 제공</p><p>버전 ${esc(APP_VERSION)} · 읽기 전용 학습 앱</p><p>성경전서 개역한글판 © 대한성서공회 1961</p><p>전자본문 출처: <a href="https://github.com/thiagobodruk/bible/blob/master/json/ko_krv.json" target="_blank" rel="noopener noreferrer">thiagobodruk/bible ko_krv.json</a>. 1961년 인쇄본과 전 구절을 대조한 자료가 아닙니다. 본문 문자열은 원본을 보존합니다.</p><p>본문과 해설을 구분해 읽어 주세요. 해석에 견해 차이가 있을 수 있습니다. 룻기 전달 해설 중 검토 중인 표현은 해당 키워드에 안내합니다.</p><p>학습 기록은 이 브라우저에만 저장됩니다. 계정 동기화와 서버 전송은 하지 않습니다. 브라우저 데이터를 지우면 학습 기록도 사라집니다.</p><p>설치와 오프라인 저장 상태는 아래 ‘설치·오프라인 저장’에서 확인하세요.</p></section>`;
}
function completionScreen(b, c, d) {
  const remaining = d.keywords.findIndex(
    ({ id }) => !completed.has(id),
  );
  const next =
    remaining >= 0
      ? { b, c, href: keywordHref(d.keywords[remaining].id) }
      : c < books[b].chapters
        ? { b, c: c + 1, href: url(b, c + 1) }
        : { b, c, href: url(b, c) };
  last = next;
  return `<div class="lesson"><p class="eyebrow">이번 장 살펴보기</p><h1>${esc(books[b].name)} ${c}장 학습 정리</h1><p class="muted">${d.keywords.map((x) => esc(x.title)).join(" · ")}</p><p>저장된 학습 키워드 ${countDone(b, c)} / ${d.keywords.length}개</p><div class="lesson-actions"><a class="secondary" href="${url(b, c)}">다시 보기</a><a class="primary" href="${next.href}">${remaining >= 0 ? "남은 키워드 읽기" : c < books[b].chapters ? "다음 장 읽기" : "이 장 다시 보기"}</a></div></div>`;
}
document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: "start" });
});
async function route() {
  rememberReadingView();
  renderedEntry = null;
  const ticket = ++epoch;
  const entry = entryForLocation();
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
      verseTarget = null,
      setup = () => {};
    if (h === "home") html = home();
    else if (h === "sermons" || h.startsWith("sermons?")) {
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
        if (m[4]) {
          if (!d) throw Error("이 장의 학습 해설은 아직 준비되지 않았습니다.");
          html = completionScreen(b, c, d);
        } else if (hasKeyword) {
          const id = m[7] ? `${b}-${c}-${m[7]}` : legacyKeywordId(b, c, +m[3]);
          const k = d?.keywords.findIndex((word) => word.id === id) ?? -1;
          if (k < 0) throw Error("이 키워드는 아직 준비되지 않았습니다.");
          selectedKeyword = d.keywords[k];
          const sources = await load("data/commentary/sources.json");
          if (ticket !== epoch) return;
          html = keywordScreen(b, c, k, bible, d, sources);
          setup = () => {
            const favorite = document.querySelector("#favorite");
            favorite.onclick = () => {
              if (favorites.has(id)) favorites.delete(id);
              else favorites.add(id);
              persist();
              favorite.setAttribute("aria-pressed", favorites.has(id));
            };
            document.querySelector("#next").onclick = () => {
              completed.add(id);
              persist();
              if (k + 1 < d.keywords.length) location.hash = keywordHref(d.keywords[k + 1].id);
              else location.hash = `${url(b, c)}-done`;
            };
            document.querySelector("#global-count").onclick = async (e) => {
              const button = e.currentTarget;
              button.disabled = true;
              button.textContent = "전체 본문을 불러오는 중…";
              try {
                const totals = [];
                for (let i = 0; i < books.length; i++) {
                  const bk = await load(`data/bible/${i}.json`);
                  totals.push({
                    name: books[i].name,
                    n: countBook(bk, selectedKeyword.term),
                  });
                }
                if (ticket !== epoch) return;
                document.querySelector("#global-result").innerHTML =
                  `<p>전체 ${totals.reduce((s, x) => s + x.n, 0).toLocaleString()}절</p><ol class="ranking">${totals
                    .filter((x) => x.n)
                    .sort((a, b) => b.n - a.n)
                    .slice(0, 5)
                    .map(
                      (x) =>
                        `<li><span>${esc(x.name)}</span><i style="width:${(x.n / Math.max(...totals.map((t) => t.n), 1)) * 100}%"></i><strong>${x.n}절</strong></li>`,
                    )
                    .join("")}</ol>`;
                button.textContent = "전체 등장 절 수 확인 완료";
              } catch {
                button.disabled = false;
                button.textContent = "다시 시도";
              }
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
          const expanded = savedView?.expanded ?? (Boolean(verseTarget) || !d);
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
            const back = main.querySelector("[data-verse-back]");
            if (back) back.onclick = () => history.back();
          };
        }
        if (ticket === epoch && !m[4])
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
    renderedEntry = entry;
    setup();
    if (savedView?.sources.length) {
      const openSources = new Set(savedView.sources);
      for (const panel of main.querySelectorAll(".claim-sources"))
        panel.open = openSources.has(panel.closest("[data-claim-id]").dataset.claimId);
    }
    persist();
    if (h.endsWith("-done")) dispatchEvent(new Event("learning-complete"));
    document.title = `${main.querySelector("h1")?.textContent ?? "학습"} | 개역한글 키워드 주석`;
    document.querySelectorAll(".bottom a").forEach((a) => {
      const active =
        a.hash === "#home"
          ? h === "home"
          : a.hash === "#books"
            ? h === "books"
            : a.hash === "#settings"
              ? h === "settings"
              : h.startsWith("b-7");
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (savedView || verseTarget) await document.fonts.ready;
    if (ticket !== epoch || entry.hash !== location.hash) return;
    if (savedView) {
      main.focus({ preventScroll: true });
      scrollTo(0, savedView.top);
    } else if (!showSelectedVerse()) {
      main.focus({ preventScroll: true });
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
