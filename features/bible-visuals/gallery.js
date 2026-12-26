import { findVisuals, visualCategories } from "./index.js";
import { renderVisual } from "../verse-research/resources.js";

export function mountVisualGallery(host, books) {
  const doc = host.ownerDocument;
  host.innerHTML = `
    <a class="verse-research__link" href="#home">홈</a>
    <h1 class="verse-research__title" tabindex="-1">시각 자료 갤러리</h1>
    <label for="visual-category">자료 유형</label>
    <select id="visual-category"><option value="">전체</option></select>
    <p role="status"></p>
    <div class="visual-gallery__results"></div>
  `;
  const category = host.querySelector("select");
  const status = host.querySelector('[role="status"]');
  const results = host.querySelector(".visual-gallery__results");
  for (const key of new Set(findVisuals().map((entry) => entry.category))) {
    const option = doc.createElement("option");
    option.value = key;
    option.textContent = visualCategories[key];
    category.append(option);
  }

  function render() {
    const matches = findVisuals({ category: category.value || undefined });
    status.textContent = `자료 ${matches.length}건`;
    results.replaceChildren(...matches.map((entry) => {
      const card = renderVisual(doc, entry, { headingTag: "h2" });
      const passages = doc.createElement("ul");
      passages.setAttribute("aria-label", "연결 본문");
      for (const { book, chapter, first, last } of entry.refs) {
        const item = doc.createElement("li");
        const link = doc.createElement("a");
        link.className = "verse-research__link";
        link.href = `#research-${book}-${chapter}-${first}-${last}`;
        link.textContent = `${books[book].name} ${chapter}:${first}${first === last ? "" : `–${last}`}`;
        item.append(link);
        passages.append(item);
      }
      card.insertBefore(passages, card.querySelector(".verse-research__figures"));
      return card;
    }));
  }
  category.addEventListener("change", render);
  render();
}
