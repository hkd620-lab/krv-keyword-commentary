import assert from "node:assert/strict";
import { parseRefs } from "../../lib/refs.js";
import {
  visualAssets, visualCandidates, visualCategories, visualDepictions, visualLicenses,
} from "./catalog.js";
import { normalizeVisualTag } from "./index.js";

const slug = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const filename = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.jpg$/;
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;
const list = (value) => Array.isArray(value) && value.length > 0;

function requireText(record, fields, id) {
  for (const field of fields)
    assert.ok(nonempty(record?.[field]), `${id}: missing ${field}`);
}

function requireHttps(value, message) {
  const url = typeof value === "string" ? URL.parse(value) : null;
  assert.ok(url?.protocol === "https:" && !url.username && !url.password, message);
}

function requireDate(value, message) {
  const time = Date.parse(value);
  assert.ok(typeof value === "string" && Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value, message);
}

function validateEntry(entry, bible, ids) {
  requireText(entry, ["id", "title", "context"], "visual entry");
  const { id, category, depiction, ai, refs, tags } = entry;
  assert.match(id, slug);
  assert.ok(!ids.has(id), `${id}: duplicate ID`);
  ids.add(id);
  assert.ok(Object.hasOwn(visualCategories, category), `${id}: unknown category`);
  assert.ok(Object.hasOwn(visualDepictions, depiction), `${id}: unknown depiction`);
  assert.ok(["none", "generated", "assisted", "unknown"].includes(ai), `${id}: unknown AI provenance`);

  assert.ok(list(tags) && tags.every(nonempty), `${id}: missing or empty tags`);
  assert.equal(new Set(tags.map(normalizeVisualTag)).size, tags.length, `${id}: duplicate tags`);
  assert.ok(list(refs), `${id}: missing references`);
  const seen = new Set();
  for (const reference of refs) {
    const { book, chapter, first, last } = reference;
    assert.ok([book, chapter, first, last].every(Number.isSafeInteger) && bible[book],
      `${id}: invalid reference`);
    parseRefs(`${chapter}:${first}–${last}`, bible[book].chapters);
    const key = `${book}:${chapter}:${first}:${last}`;
    assert.ok(!seen.has(key), `${id}: duplicate reference`);
    seen.add(key);
  }
  requireText(entry.review, ["note"], id);
}

function validateMedia(media, id, files) {
  requireText(media, ["file", "alt", "changes"], id);
  assert.match(media.file, filename, `${id}: invalid local filename`);
  assert.ok(!files.has(media.file), `${id}: duplicate media filename`);
  files.add(media.file);
  assert.ok([media.width, media.height].every((n) => Number.isSafeInteger(n) && n > 0),
    `${id}: invalid image size`);

  requireText(media.source, ["title", "creator", "credit"], id);
  requireHttps(media.source.url, `${id}: invalid source URL`);
  const { rights } = media;
  assert.ok(rights && Object.hasOwn(visualLicenses, rights.license), `${id}: unsupported license`);
  requireDate(rights.verifiedOn, `${id}: missing or invalid rights verification date`);
  requireHttps(rights.evidenceUrl, `${id}: invalid rights evidence URL`);
}

export function validateVisualCatalog(bible, { assets = visualAssets, candidates = visualCandidates } = {}) {
  assert.ok(Array.isArray(bible), "The validation requires the Bible book array");
  assert.ok(Array.isArray(assets) && Array.isArray(candidates), "Invalid catalog lists");
  const ids = new Set();
  const files = new Set();

  for (const entry of assets) {
    validateEntry(entry, bible, ids);
    const { id, review, media } = entry;
    assert.ok(["pending", "reviewed"].includes(review.status), `${id}: invalid editorial status`);
    if (review.status === "reviewed") {
      requireText(review, ["reviewer"], id);
      requireDate(review.date, `${id}: missing or invalid editorial review date`);
    }
    assert.notEqual(entry.ai, "unknown", `${id}: AI provenance requires confirmation`);
    assert.ok(list(media), `${id}: missing media`);
    if (entry.category === "comic")
      assert.ok(media.length >= 2, `${id}: insufficient comic panels`);
    for (const item of media) validateMedia(item, id, files);
  }

  for (const entry of candidates) {
    validateEntry(entry, bible, ids);
    const { id, sources } = entry;
    assert.equal(entry.review.status, "blocked", `${id}: candidate requires a blocker`);
    assert.ok(!Object.hasOwn(entry, "media"), `${id}: candidate must not include media`);
    assert.ok(Array.isArray(sources), `${id}: missing candidate sources`);
    for (const source of sources) {
      requireText(source, ["title", "rightsNote"], id);
      requireHttps(source.url, `${id}: invalid candidate source URL`);
    }
  }
  return true;
}
