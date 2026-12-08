export const sermonStorageKey = "krv-sermon-notes-v1";
export const sermonBackupType = "krv-sermon-notes";
export const sermonNoteLimit = 500;

export class SermonNoteLimitError extends Error {}
export const sermonSeasons = [
  "대림절", "성탄절", "주현절", "사순절", "고난주간",
  "부활절", "성령강림절", "추수감사절", "연중", "기타",
];
export const sermonNoteFields = {
  title: 120,
  date: 10,
  season: 12,
  passage: 100,
  message: 2000,
  outline: 16000,
  prayer: 8000,
};

export function createSermonNoteId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

export function encodeSermonBackup(notes) {
  return JSON.stringify({ format: sermonBackupType, version: 1, notes });
}

export function decodeSermonBackup(json) {
  const backup = JSON.parse(json);
  if (backup?.format !== sermonBackupType || backup.version !== 1 ||
      !Array.isArray(backup.notes))
    throw Error("지원하는 설교 노트 백업 파일을 선택해 주세요.");
  if (backup.notes.length > sermonNoteLimit) throw new SermonNoteLimitError();
  const ids = new Set();
  return backup.notes.map((note) => {
    if (!note || typeof note.id !== "string" || !/^[a-f\d]{32}$/.test(note.id) ||
        ids.has(note.id))
      throw Error("백업 파일의 노트 번호를 확인해 주세요.");
    ids.add(note.id);
    const result = { id: note.id };
    for (const [field, limit] of Object.entries(sermonNoteFields)) {
      const value = note[field];
      if (typeof value !== "string" || value.length > limit)
        throw Error("백업 파일에 읽을 수 없는 노트 항목이 있습니다.");
      result[field] = value;
    }
    if (!result.title.trim() || (result.date && !validDate(result.date)) ||
        (result.season && !sermonSeasons.includes(result.season)))
      throw Error("백업 파일의 제목, 설교 날짜 또는 절기를 확인해 주세요.");
    return result;
  });
}

function noteContents(note) {
  return JSON.stringify(Object.keys(sermonNoteFields).map((field) => note[field]));
}

export function mergeSermonBackups(existing, incoming, makeId = createSermonNoteId) {
  const notes = [...existing];
  const savedIds = new Set(existing.map((note) => note.id));
  const reservedIds = new Set([...savedIds, ...incoming.map((note) => note.id)]);
  const savedContents = new Set(existing.map(noteContents));
  let conflicts = 0;
  let skipped = 0;
  for (const note of incoming) {
    const contents = noteContents(note);
    if (savedContents.has(contents)) continue;
    savedContents.add(contents);
    if (notes.length >= sermonNoteLimit) {
      skipped++;
      continue;
    }
    let id = note.id;
    if (savedIds.has(id)) {
      do { id = makeId(); } while (reservedIds.has(id));
      conflicts++;
    }
    reservedIds.add(id);
    savedIds.add(id);
    notes.push(id === note.id ? note : { ...note, id });
  }
  return { notes, conflicts, skipped, added: notes.length - existing.length };
}
