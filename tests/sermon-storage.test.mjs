import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeSermonBackup, encodeSermonBackup, mergeSermonBackups,
} from "../lib/sermon-storage.js";

const draft = {
  id: "a".repeat(32),
  title: "룻기 첫 주",
  date: "2026-12-13",
  season: "대림절",
  passage: "룻기 1:3–5",
  message: "나오미와 룻의 여정",
  outline: "1. 본문 관찰\n2. 교회에 적용",
  prayer: "사랑으로 인도해 주세요.",
};

test("sermon backup preserves the date, scripture range and written text", () => {
  assert.deepEqual(decodeSermonBackup(encodeSermonBackup([draft])), [draft]);
  assert.deepEqual(decodeSermonBackup(encodeSermonBackup([])), []);
});

test("sermon backup rejects invalid dates, duplicate IDs and oversized content", () => {
  for (const notes of [
    [{ ...draft, date: "2026-02-30" }],
    [{ ...draft, prayer: "가".repeat(8001) }],
    [draft, draft],
  ]) assert.throws(() => decodeSermonBackup(encodeSermonBackup(notes)));
  assert.throws(() => decodeSermonBackup('{"format":"wrong","version":1,"notes":[]}'));
});

test("sermon restore preserves both versions without adding duplicates on retry", () => {
  const incoming = { ...draft, outline: "새 설교 개요" };
  const newId = "b".repeat(32);
  const merged = mergeSermonBackups([draft], [draft, incoming], () => newId);
  assert.deepEqual(merged, {
    notes: [draft, { ...incoming, id: newId }],
    added: 1,
    conflicts: 1,
  });
  assert.deepEqual(mergeSermonBackups(merged.notes, [incoming]), {
    notes: merged.notes,
    added: 0,
    conflicts: 0,
  });
});
