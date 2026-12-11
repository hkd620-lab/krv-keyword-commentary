import { formatPassage, loadVerseResearch, readingHref } from "./data.js";
import { httpsSourceUrl } from "../../lib/source-links.js";

const claimTypes = {
  observation: "본문 관찰",
  background: "역사·문화 배경",
  interpretation: "해석",
  application: "적용",
};

const reviewStatuses = {
  draft: "초안",
  pending: "검토 대기",
  reviewed: "검토 완료",
  disputed: "견해 차이",
  "correction-needed": "수정 검토 중",
};

export { loadVerseResearch, readingHref };

export function mountVerseResearch(root, {
  passage,
  loadJson,
  readingLink = readingHref,
  relatedLink = readingLink,
  onRelatedPassage,
  slots = {},
  focus = false,
} = {}) {
  const doc = root.ownerDocument;
  const panel = doc.createElement("article");
  panel.className = "verse-research";
  root.replaceChildren(panel);
  let request;
  let destroyed = false;

  function element(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = `verse-research__${className}`;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function relatedReference(ref, books) {
    const link = element("a", "link", formatPassage(ref, books));
    link.classList.add("verse-research__reference");
    link.href = relatedLink(ref);
    if (onRelatedPassage) {
      link.addEventListener("click", (event) => {
        if (
          event.defaultPrevented || event.button !== 0 ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        ) return;
        event.preventDefault();
        onRelatedPassage({ ...ref });
      });
    }
    return link;
  }

  function sourceLink(text, url) {
    const link = element("a", "link", text);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function claimItem(claim, { books, sources }) {
    const { review } = claim;
    const item = element("li", "claim");
    item.dataset.claimId = claim.id;
    item.append(
      element("p", "claim-label", `${claimTypes[claim.type]} · ${reviewStatuses[review.status]}`),
      element("p", "claim-text", claim.text),
    );
    if (review.note) item.append(element("p", "note", `검토 안내 · ${review.note}`));

    const details = element("details", "evidence");
    details.append(element("summary", "", "출처와 관련 구절"));
    if (claim.sources.length) {
      const citations = element("ul", "citations");
      for (const id of claim.sources) {
        const { kind, title, citation, url, termsUrl } = sources[id];
        const label = kind === "handoff" ? "문장 출처" : "참고 자료";
        const line = element("li", "", `${label} · `);
        const sourceHref = httpsSourceUrl(url);
        const termsHref = httpsSourceUrl(termsUrl);
        line.append(sourceHref ? sourceLink(title, sourceHref) : title, ` · ${citation}`);
        if (termsHref) {
          const terms = sourceLink("이용 조건", termsHref);
          terms.setAttribute("aria-label", `${title} 이용 조건`);
          line.append(" · ", terms);
        }
        citations.append(line);
      }
      details.append(citations);
    } else {
      details.append(element("p", "note", "등록된 출처가 없습니다."));
    }
    if (claim.refs.length) {
      const refs = element("ul", "references");
      refs.setAttribute("aria-label", "관련 구절");
      for (const ref of claim.refs) {
        const entry = element("li");
        entry.append(relatedReference(ref, books));
        refs.append(entry);
      }
      details.append(refs);
    }
    if (review.reviewer)
      details.append(element("p", "note", `${review.reviewer} · ${review.date}`));
    item.append(details);
    return item;
  }

  function commentarySection(model, selection) {
    const section = element("section", "commentary");
    section.append(element("h2", "", "키워드 주석"));
    if (model.commentaryError) {
      const message = element("p", "note", "주석을 불러오지 못했습니다.");
      message.setAttribute("role", "status");
      const retry = element("button", "retry", "다시 불러오기");
      retry.type = "button";
      retry.addEventListener("click", () => open(selection, { focus: true }));
      section.append(message, retry);
    } else if (!model.keywords.length) {
      section.append(element("p", "note", "이 구절에 연결된 키워드 주석이 아직 없습니다."));
    } else {
      for (const keyword of model.keywords) {
        const group = element("section", "keyword");
        group.dataset.keywordId = keyword.id;
        const claims = element("ul", "claims");
        claims.append(...keyword.claims.map((claim) => claimItem(claim, model)));
        group.append(element("h3", "", keyword.title), claims);
        section.append(group);
      }
    }
    return section;
  }

  function render(model) {
    const { passage, books, verses } = model;
    const heading = element("h1", "title", formatPassage(passage, books));
    heading.tabIndex = -1;
    const reading = element("a", "link", "장 본문에서 보기");
    reading.href = readingLink(passage);
    const intro = element("div", "intro");
    intro.append(element("p", "label", "본문 연구"), heading, reading);

    const paper = element("section", "paper");
    const verseList = element("ol", "verses");
    verseList.start = passage.first;
    for (const { verse, text } of verses) {
      const entry = element("li", "verse", text);
      entry.dataset.verse = verse;
      verseList.append(entry);
    }
    paper.append(
      element("h2", "", "개역한글 본문"),
      verseList,
      element("p", "copyright", "성경전서 개역한글판 © 대한성서공회 1961"),
    );
    const content = element("div", "content");
    content.append(paper, commentarySection(model, passage));
    panel.replaceChildren(intro, content);
    return heading;
  }

  async function open(selection, { focus: moveFocus = false } = {}) {
    if (destroyed) return null;
    request?.abort();
    const controller = new AbortController();
    request = controller;
    const { signal } = controller;
    const loading = element("p", "note", "본문 연구를 불러오는 중입니다.");
    loading.setAttribute("role", "status");
    panel.replaceChildren(loading);

    let model;
    try {
      model = await loadVerseResearch(selection, { loadJson, signal });
    } catch (error) {
      if (signal.aborted) return null;
      const message = error instanceof RangeError
        ? error.message
        : "본문 연구를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
      const notice = element("p", "note", message);
      notice.setAttribute("role", "alert");
      panel.replaceChildren(notice);
      return null;
    }
    if (signal.aborted) return null;

    const heading = render(model);
    if (moveFocus) heading.focus();
    const context = {
      passage: model.passage,
      bookName: model.books[model.passage.book].name,
      verses: model.verses.map((verse) => ({ ...verse })),
      signal,
    };
    for (const name of ["originalLanguage", "ai", "resources"]) {
      const mount = slots[name];
      if (!mount || signal.aborted) continue;
      const host = element("div", "slot");
      host.dataset.researchSlot = name;
      panel.append(host);
      mount(host, context);
    }
    return model;
  }

  const ready = open(passage, { focus });
  return {
    ready,
    open,
    destroy() {
      destroyed = true;
      request?.abort();
      panel.remove();
    },
  };
}
