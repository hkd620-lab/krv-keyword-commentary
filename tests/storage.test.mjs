import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyKeywordId } from "../lib/keyword-ids.js";
import { sanitizeState, readState, writeState } from "../lib/storage.js";

const V1 = "krv-reading-v1";
const V2 = "krv-reading-v2";
function fixture(entries = {}) {
  const values = new Map(Object.entries(entries));
  const storage = () => ({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  });
  return { values, storage };
}
const oldState = {
  version: 1,
  last: { b: 7, c: 2, href: "#b-7-2-k1" },
  completed: ["7-1-0", "7-2-0", "7-2-0", "7-1-4"],
  favorites: ["7-2-1", "999-0-8"],
  fontSize: "large",
};

test("migrate legacy progress, favorites, resume and font size without modifying v1", () => {
  const legacy = JSON.stringify(oldState);
  const { values, storage } = fixture({ [V1]: legacy });
  const expected = {
    version: 2,
    last: { b: 7, c: 2, href: "#b-7-2-kw-by-chance" },
    completed: ["7-1-moab", "7-2-gleaning"],
    favorites: ["7-2-by-chance"],
    fontSize: "large",
  };
  assert.deepEqual(readState(storage), { state: expected, available: true });
  assert.ok(writeState(expected, storage));
  assert.equal(values.get(V1), legacy);
  assert.deepEqual(JSON.parse(values.get(V2)), expected);
  assert.deepEqual(readState(storage).state, expected);
  assert.ok(writeState({ ...expected, favorites: [] }, storage));
  assert.deepEqual(readState(storage).state.favorites, []);
  assert.equal(values.get(V1), legacy);
});

test("all 16 published legacy positions map to distinct keyword IDs", () => {
  const slots = [1, 2, 3, 4].flatMap((c) =>
    [0, 1, 2, 3].map((k) => `7-${c}-${k}`),
  );
  const migrated = sanitizeState({ version: 1, completed: slots }).completed;
  assert.equal(migrated.length, 16);
  assert.equal(new Set(migrated).size, 16);
  for (const [position, id] of migrated.entries()) {
    assert.equal(id, legacyKeywordId(7, Math.floor(position / 4) + 1, position % 4));
  }
  assert.equal(legacyKeywordId(7, 2, 4), null);
});

test("chapter and verse-range resume locations survive the storage upgrade", () => {
  for (const href of ["#b-7-2", "#b-7-2-v7", "#b-7-2-v7-10"]) {
    const last = { b: 7, c: 2, href };
    assert.deepEqual(sanitizeState({ version: 1, last }).last, last);
  }
  const last = { b: 7, c: 2, href: "#b-7-2-k4" };
  assert.equal(sanitizeState({ version: 1, last }).last.href, "#b-7-2");
});

test("corrupt, newer, blocked and quota-limited storage stay recoverable", () => {
  assert.equal(readState(fixture({ [V2]: "{bad" }).storage).available, false);
  const legacy = JSON.stringify(oldState);
  const corrupt = fixture({ [V1]: legacy, [V2]: "{bad" });
  assert.deepEqual(readState(corrupt.storage).state, sanitizeState(oldState));
  const future = fixture({ [V2]: '{"version":3}' });
  assert.equal(readState(future.storage).available, false);
  assert.equal(writeState(sanitizeState(oldState), future.storage), false);
  assert.equal(future.values.get(V2), '{"version":3}');
  assert.equal(readState(() => { throw Error("blocked"); }).available, false);
  const quota = fixture({ [V1]: legacy });
  assert.equal(writeState(sanitizeState(oldState), () => ({
    ...quota.storage(),
    setItem() { throw Error("quota"); },
  })), false);
  assert.equal(quota.values.get(V1), legacy);
  assert.equal(quota.values.has(V2), false);
});

test("reject untrusted resume URLs and malformed v2 IDs", () => {
  const s = sanitizeState({
    version: 2,
    last: { b: 7, c: 2, href: "javascript:alert(1)" },
    completed: ["7-1-moab", "7-1-moab", "7-1-0", "999-0-x"],
    favorites: ["7-2-gleaning", "<script>"],
    fontSize: "huge",
  });
  assert.equal(s.last, null);
  assert.deepEqual(s.completed, ["7-1-moab"]);
  assert.deepEqual(s.favorites, ["7-2-gleaning"]);
  assert.equal(s.fontSize, "medium");
});
