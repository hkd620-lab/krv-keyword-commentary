import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeState, readState, writeState } from "../lib/storage.js";
test("restore safe progress, favorites, last location and size", () => {
  let value = null;
  const storage = () => ({
    getItem: () => value,
    setItem: (_, v) => (value = v),
  });
  const state = {
    version: 1,
    last: { b: 7, c: 2, href: "#b-7-2-k1" },
    completed: ["7-1-0"],
    favorites: ["7-2-1"],
    fontSize: "large",
  };
  assert.ok(writeState(state, storage));
  assert.deepEqual(readState(storage).state, state);
});
test("corrupt, future, blocked and quota-limited storage stay usable", () => {
  assert.equal(readState(() => ({ getItem: () => "{bad" })).available, false);
  assert.equal(
    readState(() => {
      throw Error("blocked");
    }).state.fontSize,
    "medium",
  );
  assert.equal(
    writeState({}, () => ({
      setItem: () => {
        throw Error("quota");
      },
    })),
    false,
  );
  assert.equal(sanitizeState({ version: 2 }).last, null);
});
test("untrusted saved URLs and invalid indices are rejected", () => {
  const s = sanitizeState({
    version: 1,
    last: { b: 7, c: 2, href: "javascript:alert(1)" },
    completed: ["7-1-0", "7-1-0", "999-0-8"],
    favorites: ["7-2-1", "<script>"],
    fontSize: "huge",
  });
  assert.equal(s.last, null);
  assert.deepEqual(s.completed, ["7-1-0"]);
  assert.deepEqual(s.favorites, ["7-2-1"]);
  assert.equal(s.fontSize, "medium");
});
