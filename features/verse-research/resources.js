import { findByPassage, getLexiconSource, languages } from "../bible-lexicon/index.js";
import { findVisuals, getVisualMediaUrl, visualDepictions, visualLicenses } from "../bible-visuals/index.js";

function append(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function link(parent, label, href) {
  if (!href) return append(parent, "span", label);
  const anchor = append(parent, "a", label);
  anchor.href = href;
  return anchor;
}

function lexiconEvidence(parent, evidence) {
  const source = getLexiconSource(evidence.sourceId);
  const item = append(parent, "li");
  link(item, source.title, source.url);
  append(item, "p", evidence.locator);
  link(item, source.license, source.licenseUrl);
  append(item, "p", source.adaptation);
  link(item, source.attribution, source.attributionUrl);
  if (source.termsUrl) link(append(item, "p"), "출처 이용 조건", source.termsUrl);
}

export function mountOriginalLanguage(host, { passage }) {
  const matches = findByPassage(passage);
  append(host, "h2", "성경 원어");
  if (!matches.length) {
    append(host, "p", "이 본문에 연결된 원어 자료가 아직 없습니다.");
    return;
  }
  append(host, "p", "독립 검토 대기 중인 시범 자료입니다. 한글 유사 발음은 학습용 근사 표기입니다.");
  const list = append(host, "ul");
  for (const { entry, occurrences } of matches) {
    for (const { ref, form, pronunciation, meaning, evidence } of occurrences) {
      const item = append(list, "li");
      const language = entry.language;
      const word = append(item, "bdi", form);
      word.lang = language;
      word.dir = language === "grc" ? "ltr" : "rtl";
      const origin = entry.originLanguage ? ` · 어원 ${languages[entry.originLanguage]}` : "";
      append(item, "p", `${ref.first}절 · ${languages[language]}${origin} · ${pronunciation} · ${meaning}`);
      const details = append(item, "details");
      append(details, "summary", `${ref.first}절 ${form} 출처와 이용 조건`);
      const sources = append(details, "ul");
      lexiconEvidence(sources, evidence);
      lexiconEvidence(sources, entry.evidence);
    }
  }
}

export function mountVisualResources(host, { passage }) {
  const matches = findVisuals({ reference: passage });
  append(host, "h2", "성경 시각 자료");
  if (!matches.length) {
    append(host, "p", "이 본문에 연결된 시각 자료가 아직 없습니다.");
    return;
  }
  for (const entry of matches) {
    const section = append(host, "section");
    append(section, "h3", entry.title);
    const review = entry.review.status === "pending" ? " · 연결과 설명 검토 중" : "";
    append(section, "p", `${visualDepictions[entry.depiction]}${review}`);
    append(section, "p", entry.context);
    for (const { file, alt, width, height, source, rights, changes } of entry.media) {
      const figure = append(section, "figure");
      const image = append(figure, "img");
      Object.assign(image, { src: getVisualMediaUrl(file), alt, width, height, loading: "lazy" });
      const caption = append(figure, "figcaption");
      link(caption, source.title, source.url);
      append(caption, "p", [source.creator, source.credit].filter(Boolean).join(" · "));
      const license = visualLicenses[rights.license];
      link(caption, license.name, license.url);
      link(append(caption, "p"), "이용 조건 근거", rights.evidenceUrl);
      append(caption, "p", changes);
    }
  }
}
