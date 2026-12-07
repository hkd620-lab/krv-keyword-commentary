// Optional typography never blocks the first usable learning screen.
const fontStyles = document.createElement("link");
fontStyles.rel = "stylesheet";
fontStyles.href =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;700&family=Gowun+Batang:wght@400;700&display=optional";
fontStyles.media = "print";
fontStyles.addEventListener("load", () => {
  fontStyles.media = "all";
});
document.head.append(fontStyles);
import { chapterTitles, reviewNotice } from "./lib/learning-meta.js";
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
let books,
  index,
  epoch = 0,
  last = null;
const completed = new Set();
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
const url = (b, c, k) =>
  `#b-${b}${c ? `-${c}` : ""}${k !== undefined ? `-k${k}` : ""}`;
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
  return `<div class="home-grid"><section><div class="intro"><p class="eyebrow">오늘의 말씀 공부</p><h1>한 장의 말씀에서,<br>깊어지는 이해.</h1><p class="muted">짧은 키워드를 따라 본문과 배경을 살펴보세요.</p></div><div class="today"><div class="book-art" aria-hidden="true">${esc(books[b].name)}</div><small class="eyebrow">${last ? "이어서 살펴보기" : "첫 번째 여정"}</small><h2>${esc(books[b].name)} ${c}장</h2><p>${b === 7 ? chapterTitles[7][c] : "말씀을 한 절씩 읽어 보세요."}</p>${index[b]?.includes(c) ? progress(n, 4) + `<small class="muted">키워드 ${n} / 4개 살펴봄</small>` : ""}<a class="primary wide" href="${href}">${last ? "이어 읽기" : "룻기 학습 시작"}</a></div><div class="section quiet"><h3>내 속도로 읽어요</h3><p class="muted">한 번에 키워드 하나만 읽어도 좋습니다. 원하는 권과 장을 자유롭게 펼쳐 보세요.</p><a class="secondary" href="#books">성경 66권 찾아보기</a></div></section><section><div class="section-head"><h2>룻기, 네 장의 여정</h2><span class="pill">해설 16개</span></div><p class="muted">돌아옴에서 새로운 시작까지</p>${path()}<div class="quiet"><small class="muted">진행 표시는 이번 방문 동안 유지됩니다.<br>성경 본문과 해설은 구분해서 읽어 주세요.</small></div></section></div>`;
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
function verseMarkup(chapters, refs, term = "") {
  const out = [];
  for (const part of refs.split(",")) {
    const m = part.trim().match(/^(\d+):(\d+)(?:[–-](\d+))?$/);
    if (!m) continue;
    for (let v = +m[2]; v <= +(m[3] ?? m[2]); v++) {
      const s = chapters[+m[1] - 1]?.[v - 1];
      if (s !== undefined)
        out.push(
          `<p class="verse"><sup>${m[1]}:${v}</sup>${
            term
              ? esc(s)
                  .split(esc(term))
                  .join(`<mark>${esc(term)}</mark>`)
              : esc(s)
          }</p>`,
        );
    }
  }
  return out.join("");
}
function chapterScreen(b, c, bible, d) {
  return `<div class="lesson"><a class="back" href="${url(b)}">‹ ${esc(books[b].name)} 장 선택</a><h1>${esc(books[b].name)} ${c}장</h1><div class="chips" aria-label="장 이동">${Array.from({ length: books[b].chapters }, (_, i) => `<a href="${url(b, i + 1)}" ${i + 1 === c ? 'aria-current="page"' : ""}>${i + 1}장</a>`).join("")}</div>${d ? `<div class="section-head"><h2>오늘 살펴볼 키워드</h2><span class="pill">${countDone(b, c)}/${d.keywords.length}</span></div><div class="keyword-list">${d.keywords.map((k, i) => `<a class="keyword" href="${url(b, c, i)}"><span class="number">${completed.has(`${b}-${c}-${i}`) ? "✓" : i + 1}</span><span><h3>${esc(k.title)}</h3><p>${esc(k.facts[0])}</p><small class="muted">${esc(k.refs)}</small></span><span aria-hidden="true">›</span></a>`).join("")}</div>` : '<p class="notice">이 장의 키워드 해설은 아직 준비 중입니다. 본문을 먼저 읽어 보세요.</p>'}<details ${d ? "" : "open"}><summary>본문 읽기 · ${bible.chapters[c - 1].length}절</summary><section class="paper" aria-label="개역한글 본문">${verseMarkup(bible.chapters, `${c}:1–${bible.chapters[c - 1].length}`)}${copyright}</section></details></div>`;
}
function keywordScreen(b, c, k, bible, d) {
  const x = d.keywords[k],
    per = bible.chapters.map(
      (ch) => ch.filter((v) => v.includes(x.term)).length,
    ),
    max = Math.max(...per, 1);
  return `<article class="lesson"><a class="back" href="${url(b, c)}">‹ ${esc(books[b].name)} ${c}장 키워드</a><div class="section-head"><p class="eyebrow">키워드 ${k + 1} / ${d.keywords.length}</p><span class="pill">${d.source === "ai-draft" ? "AI 초안" : "키워드 해설"}</span></div>${progress(k + 1, d.keywords.length, "현재 키워드 위치")}<h1>${esc(x.title)}</h1><p class="muted">${esc(books[b].name)} ${esc(x.refs)} · 검색어 ‘${esc(x.term)}’</p>${reviewNotice(b, c, x) ? `<p class="notice">${esc(reviewNotice(b, c, x))}</p>` : ""}<ol class="facts">${x.facts.map((f) => `<li><span>${esc(f)}</span></li>`).join("")}</ol><section class="paper"><h2>본문에서 확인하기</h2>${verseMarkup(bible.chapters, x.refs, x.term)}${copyright}</section><section><h2>이 권에서의 등장</h2><p class="muted">‘${esc(x.term)}’이 나오는 절 ${per.reduce((a, n) => a + n, 0)}개 · 같은 절은 한 번 계산</p><div class="bars" role="img" aria-label="${per.map((n, i) => `${i + 1}장 ${n}절`).join(", ")}">${per.map((n, i) => `<div class="bar ${i + 1 === c ? "active" : ""}"><span>${n}</span><i style="height:${(n / max) * 78}px"></i><label>${i + 1}장</label></div>`).join("")}</div><button class="secondary" id="global-count">성경 전체 등장 절 수 보기</button><div id="global-result" aria-live="polite"></div></section><div class="lesson-actions">${k ? `<a class="secondary" href="${url(b, c, k - 1)}">이전 키워드</a>` : ""}<button class="primary" id="next">${k + 1 === d.keywords.length ? "이 장 학습 마치기" : "읽었어요 · 다음 키워드"}</button></div></article>`;
}
function completionScreen(b, c, d) {
  const remaining = d.keywords.findIndex(
    (_, k) => !completed.has(`${b}-${c}-${k}`),
  );
  const next =
    remaining >= 0
      ? { b, c, href: url(b, c, remaining) }
      : c < books[b].chapters
        ? { b, c: c + 1, href: url(b, c + 1) }
        : { b, c, href: url(b, c) };
  last = next;
  return `<div class="lesson"><p class="eyebrow">이번 장 살펴보기</p><h1>${esc(books[b].name)} ${c}장 학습 정리</h1><p class="muted">${d.keywords.map((x) => esc(x.title)).join(" · ")}</p><p>이번 방문에서 살펴본 키워드 ${countDone(b, c)} / ${d.keywords.length}개</p><div class="lesson-actions"><a class="secondary" href="${url(b, c)}">다시 보기</a><a class="primary" href="${next.href}">${remaining >= 0 ? "남은 키워드 읽기" : c < books[b].chapters ? "다음 장 읽기" : "룻기 다시 보기"}</a></div></div>`;
}
document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: "start" });
});
async function route() {
  const ticket = ++epoch;
  main.innerHTML = '<p role="status">말씀을 펼치고 있습니다…</p>';
  try {
    [books, index] = await Promise.all([
      load("data/books.json"),
      load("data/commentary/index.json"),
    ]);
    const raw = location.hash.slice(1);
    const h = !raw || raw === "start" || raw === "main" ? "home" : raw;
    let html,
      setup = () => {};
    if (h === "home") html = home();
    else if (h === "books") {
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
      const m = h.match(/^b-(\d+)(?:-(\d+))?(?:-k(\d+)|-(done))?$/);
      if (!m) throw Error("찾을 수 없는 화면입니다.");
      const b = +m[1],
        c = m[2] ? +m[2] : 0,
        k = m[3] !== undefined ? +m[3] : null;
      if (
        !books[b] ||
        (m[2] && (c < 1 || c > books[b].chapters)) ||
        ((k !== null || m[4]) && !c)
      )
        throw Error("존재하지 않는 권 또는 장입니다.");
      if (!c) html = bookScreen(b);
      else {
        const [bible, d] = await Promise.all([
          load(`data/bible/${b}.json`),
          index[b]?.includes(c) ? load(`data/commentary/${b}/${c}.json`) : null,
        ]);
        if (m[4]) {
          if (!d) throw Error("이 장의 학습 해설은 아직 준비되지 않았습니다.");
          html = completionScreen(b, c, d);
        } else if (k !== null) {
          if (!d?.keywords[k])
            throw Error("이 키워드는 아직 준비되지 않았습니다.");
          html = keywordScreen(b, c, k, bible, d);
          setup = () => {
            document.querySelector("#next").onclick = () => {
              completed.add(`${b}-${c}-${k}`);
              if (k + 1 < d.keywords.length) location.hash = url(b, c, k + 1);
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
                    n: bk.chapters.reduce(
                      (s, ch) =>
                        s +
                        ch.filter((v) => v.includes(d.keywords[k].term)).length,
                      0,
                    ),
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
        } else html = chapterScreen(b, c, bible, d);
        if (ticket === epoch && !m[4]) last = { b, c, href: `#${h}` };
      }
    }
    if (ticket !== epoch) return;
    main.innerHTML = html;
    setup();
    document.title = `${main.querySelector("h1")?.textContent ?? "학습"} | 개역한글 키워드 주석`;
    document.querySelectorAll(".bottom a").forEach((a) => {
      const active =
        a.hash === "#home"
          ? h === "home"
          : a.hash === "#books"
            ? h === "books"
            : h.startsWith("b-7");
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    main.focus({ preventScroll: true });
    scrollTo(0, 0);
  } catch (error) {
    if (ticket !== epoch) return;
    main.innerHTML = `<h1>화면을 열 수 없습니다</h1><p>${esc(error.message)}</p><a class="primary" href="#books">성경 찾기로 이동</a><button class="secondary" id="retry">다시 시도</button>`;
    document.querySelector("#retry").onclick = route;
  }
}
addEventListener("hashchange", route);
route();
