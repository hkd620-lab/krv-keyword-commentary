import test from "node:test";
import assert from "node:assert/strict";
import {
  decodeSermonBackup, encodeSermonBackup, mergeSermonBackups,
  sermonNoteLimit, SermonNoteLimitError,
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
    skipped: 0,
  });
  assert.deepEqual(mergeSermonBackups(merged.notes, [incoming]), {
    notes: merged.notes,
    added: 0,
    conflicts: 0,
    skipped: 0,
  });
});

test("sermon restore does not multiply edited notes when backups travel between devices", () => {
  const edited = { ...draft, outline: "기기 B에서 수정한 개요" };
  const copyId = "b".repeat(32);
  const transferred = mergeSermonBackups([draft], [edited], () => copyId);
  const onB = mergeSermonBackups([edited], transferred.notes, () => "c".repeat(32));
  assert.equal(onB.added, 1);
  assert.deepEqual(onB.notes.map((note) => note.outline), [edited.outline, draft.outline]);
  assert.equal(mergeSermonBackups(transferred.notes, onB.notes).added, 0);
  assert.equal(mergeSermonBackups(onB.notes, transferred.notes).added, 0);
});

test("sermon restore fills only free slots and reports additional unique notes", () => {
  const full = Array.from({ length: sermonNoteLimit }, (_, index) => ({
    ...draft, id: index.toString(16).padStart(32, "0"), title: "설교 " + index,
  }));
  const extra = { ...draft, id: "e".repeat(32), title: "추가 설교" };
  const renamedDuplicate = { ...full[0], id: "f".repeat(32) };
  const incoming = [full.at(-1), extra, renamedDuplicate];
  assert.throws(() => decodeSermonBackup(encodeSermonBackup([...full, extra])), SermonNoteLimitError);
  assert.deepEqual(mergeSermonBackups(full.slice(0, -1), incoming), {
    notes: full,
    added: 1,
    conflicts: 0,
    skipped: 1,
  });
  assert.deepEqual(mergeSermonBackups(full, incoming), {
    notes: full,
    added: 0,
    conflicts: 0,
    skipped: 1,
  });
});
