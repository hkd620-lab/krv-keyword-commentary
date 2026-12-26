import { findByPassage, getLexiconSource, languages } from "../bible-lexicon/index.js";
import {
  findVisuals, getVisualMediaUrl, visualDepictions, visualLicenses,
} from "../bible-visuals/index.js";

const reviewLabels = {
  pending: "편집 검토 대기",
  reviewed: "편집 검토 완료",
  "correction-needed": "수정 검토 중",
};

export function mountOriginalLanguage(host, { passage }) {
  const doc = host.ownerDocument;
  host.append(node(doc, "h2", "원어"));
  const matches = findByPassage(passage);
  if (!matches.length) {
    host.append(node(doc, "p", "이 구절에 연결된 원어 자료가 아직 없습니다.", "note"));
    return;
  }

  for (const { entry, occurrences } of matches) {
    const word = node(doc, "details", null, "resource");
    const summary = node(doc, "summary");
    summary.append(
      originalWord(doc, entry.lemma, entry.language),
      " ",
      node(doc, "span", `${entry.pronunciation} · ${entry.gloss}`),
    );
    const language = entry.originLanguage
      ? `${languages[entry.language]} · ${languages[entry.originLanguage]}에서 온 말`
      : languages[entry.language];
    word.append(summary, node(doc, "p", language, "note"), reviewNote(doc, entry.review));

    const forms = node(doc, "ul", null, "forms");
    for (const { ref, form, pronunciation, meaning } of occurrences) {
      const verses = ref.first === ref.last ? ref.first : `${ref.first}–${ref.last}`;
      const line = node(doc, "li", `${ref.chapter}:${verses} `);
      line.append(
        originalWord(doc, form, entry.language),
        ` (${pronunciation})`,
        node(doc, "p", meaning),
      );
      forms.append(line);
    }
    word.append(forms, lexiconSources(doc, [entry.evidence, ...occurrences.map(({ evidence }) => evidence)]));
    host.append(word);
  }
}

export function mountVisualResources(host, { passage, compact = false }) {
  const doc = host.ownerDocument;
  if (!compact) {
    const gallery = node(doc, "a", "시각 자료 갤러리", "link");
    gallery.href = "#visuals";
    host.append(node(doc, "h2", "시각 자료"), gallery);
  }
  const visuals = findVisuals({ reference: passage });
  if (!visuals.length) {
    host.append(node(doc, "p", "이 구절에 연결된 시각 자료가 아직 없습니다.", "note"));
    return;
  }

  for (const visual of visuals) host.append(renderVisual(doc, visual, { compact }));
}

export function renderVisual(doc, { title, depiction, context, review, media }, { headingTag = "h3", compact = false } = {}) {
  const work = node(doc, "section", null, "resource");
  const figures = node(doc, "div", null, "figures");
  for (const { file, width, height, alt, source, rights, changes } of media) {
    const figure = node(doc, "figure");
    const image = node(doc, "img");
    image.src = getVisualMediaUrl(file);
    image.alt = alt;
    image.width = width;
    image.height = height;
    image.loading = "lazy";
    const caption = node(doc, "figcaption");
    const license = visualLicenses[rights.license];
    caption.append(
      externalLink(doc, source.title, source.url),
      node(doc, "p", `${source.creator} · ${source.credit}`),
      externalLink(doc, license.name, license.url),
      " · ",
      externalLink(doc, "이용 근거", rights.evidenceUrl),
      node(doc, "p", changes),
    );
    if (compact) {
      const details = node(doc, "details");
      details.append(node(doc, "summary", "사진 출처와 이용 조건"), ...caption.childNodes);
      caption.append(details);
    }
    figure.append(image, caption);
    figures.append(figure);
  }
  work.append(node(doc, headingTag, title));
  if (!compact) work.append(
    node(doc, "p", visualDepictions[depiction], "note"),
    node(doc, "p", context),
    reviewNote(doc, review),
  );
  work.append(figures);
  return work;
}

function lexiconSources(doc, evidence) {
  const locations = new Map();
  for (const { sourceId, locator } of evidence) {
    if (!locations.has(sourceId)) locations.set(sourceId, new Set());
    locations.get(sourceId).add(locator);
  }
  const list = node(doc, "ul", null, "resource-sources");
  list.setAttribute("aria-label", "원어 출처");
  for (const [sourceId, locators] of locations) {
    const source = getLexiconSource(sourceId);
    const label = source.kind === "lexicon" ? "사전" : "원문";
    const item = node(doc, "li", `${label} `);
    item.append(
      externalLink(doc, source.title, source.url),
      ` · ${[...locators].join(", ")}`,
      node(doc, "p", source.attribution),
      externalLink(doc, source.license, source.licenseUrl),
      " · ",
      externalLink(doc, "출처의 이용 조건", source.termsUrl),
      node(doc, "p", source.adaptation),
    );
    if (source.attributionUrl) item.append(externalLink(doc, "프로젝트 페이지", source.attributionUrl));
    list.append(item);
  }
  return list;
}

function reviewNote(doc, { status, note }) {
  const label = reviewLabels[status];
  return node(doc, "p", note ? `${label} · ${note}` : label, "note");
}

function originalWord(doc, text, language) {
  const word = node(doc, "bdi", text, "original");
  word.lang = language;
  return word;
}

function externalLink(doc, text, href) {
  const link = node(doc, "a", text, "link");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function node(doc, tag, text, className) {
  const element = doc.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = `verse-research__${className}`;
  return element;
}
