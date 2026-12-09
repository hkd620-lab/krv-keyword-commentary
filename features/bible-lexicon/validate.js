import { isPassageRange, languages } from "./index.js";

const originalScripts = {
  he: /^(?=.*\p{Script=Hebrew})[\p{Script=Hebrew}\p{M}]+$/u,
  arc: /^(?=.*\p{Script=Hebrew})[\p{Script=Hebrew}\p{M}]+$/u,
  grc: /^(?=.*\p{Script=Greek})[\p{Script=Greek}\p{M}]+$/u,
};
const hangul = /^(?=.*[가-힣])[가-힣 \p{Dash_Punctuation}]+$/u;
const reviewStatuses = new Set(["pending", "reviewed", "correction-needed"]);

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttps(value) {
  return hasText(value) && URL.canParse(value) && new URL(value).protocol === "https:";
}

function validDate(value) {
  if (!hasText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function checkEvidence(evidence, sources, kind, label) {
  requireValue(
    hasText(evidence?.locator) && Object.hasOwn(sources, evidence.sourceId)
      && sources[evidence.sourceId].kind === kind,
    `${label}: ${kind} 출처와 자료 위치가 필요합니다.`,
  );
}

export function validateLexicon({ entries, sources }, verseCounts) {
  requireValue(Array.isArray(entries) && entries.length > 0, "표제어 목록이 비어 있습니다.");
  requireValue(sources && typeof sources === "object" && !Array.isArray(sources), "출처 목록이 필요합니다.");

  for (const [id, source] of Object.entries(sources)) {
    requireValue(
      source && ["text", "lexicon"].includes(source.kind)
        && [source.title, source.license, source.attribution, source.adaptation].every(hasText)
        && [source.url, source.termsUrl, source.licenseUrl].every(isHttps)
        && (source.attributionUrl === undefined || isHttps(source.attributionUrl)),
      `${id}: 출처와 이용 조건 정보가 올바르지 않습니다.`,
    );
  }

  const ids = new Set();
  for (const entry of entries) {
    const { id, language, originLanguage, lemma, pronunciation, pronunciationAliases = [],
      occurrences, review } = entry;
    requireValue(
      Object.hasOwn(languages, language) && hasText(id) && id.startsWith(`${language}-`)
        && /^[a-z]+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !ids.has(id),
      `${id}: 표제어 ID 또는 언어가 올바르지 않거나 중복되었습니다.`,
    );
    ids.add(id);
    requireValue(
      originLanguage === undefined || (Object.hasOwn(languages, originLanguage) && originLanguage !== language),
      `${id}: 어원 언어가 올바르지 않습니다.`,
    );
    requireValue(
      hasText(lemma) && originalScripts[language].test(lemma) && hasText(entry.gloss),
      `${id}: 표제어 또는 뜻이 올바르지 않습니다.`,
    );
    requireValue(
      Array.isArray(pronunciationAliases) && [pronunciation, ...pronunciationAliases].every(
        (value) => hasText(value) && hangul.test(value.normalize("NFC")),
      ),
      `${id}: 한글 유사 발음이 올바르지 않습니다.`,
    );
    checkEvidence(entry.evidence, sources, "lexicon", id);
    requireValue(reviewStatuses.has(review?.status), `${id}: 검토 상태가 올바르지 않습니다.`);
    if (review.status !== "pending") {
      requireValue(
        hasText(review.reviewer) && validDate(review.date) && hasText(review.note),
        `${id}: 검토자, 날짜, 근거가 필요합니다.`,
      );
    }

    requireValue(Array.isArray(occurrences) && occurrences.length > 0, `${id}: 본문 형태가 필요합니다.`);
    const seen = new Set();
    for (const { ref, form, pronunciation, meaning, evidence } of occurrences) {
      requireValue(
        isPassageRange(ref) && ref.last <= verseCounts[ref.book]?.[ref.chapter - 1],
        `${id}: 본문 장절이 올바르지 않습니다.`,
      );
      requireValue(
        hasText(form) && originalScripts[language].test(form) && hasText(meaning)
          && hasText(pronunciation) && hangul.test(pronunciation.normalize("NFC")),
        `${id}: 본문 형태, 발음 또는 문맥 뜻이 올바르지 않습니다.`,
      );
      const location = `${ref.book}:${ref.chapter}:${ref.first}:${ref.last}:${form.normalize("NFC")}`;
      requireValue(!seen.has(location), `${id}: 같은 장절에 본문 형태가 중복되었습니다.`);
      seen.add(location);
      checkEvidence(evidence, sources, "text", id);
    }
  }
}
