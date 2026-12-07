/** Parse literal chapter:verse references against the selected book. */
export function parseRefs(refs, chapters, defaultChapter = null) {
  if (typeof refs !== "string" || !refs.trim() || !Array.isArray(chapters))
    throw new Error("구절 범위가 올바르지 않습니다.");
  const result = [],
    seen = new Set();
  let inherited = defaultChapter;
  for (const piece of refs.split(/[,;]/)) {
    const m = piece
      .trim()
      .match(/^(?:(\d+):)?(\d+)(?:\s*[-–]\s*(?:(\d+):)?(\d+))?$/);
    if (!m) throw new Error(`구절 표기 오류: ${piece}`);
    const c = Number(m[1] ?? inherited),
      v = Number(m[2]),
      endC = Number(m[3] ?? c),
      endV = Number(m[4] ?? v);
    if (
      ![c, v, endC, endV].every(Number.isSafeInteger) ||
      c < 1 ||
      endC < c ||
      !chapters[c - 1] ||
      !chapters[endC - 1] ||
      v < 1 ||
      endV < 1 ||
      v > chapters[c - 1].length ||
      endV > chapters[endC - 1].length ||
      (c === endC && endV < v)
    )
      throw new Error(`존재하지 않거나 역순인 구절: ${piece}`);
    for (let ch = c; ch <= endC; ch++)
      for (
        let verse = ch === c ? v : 1;
        verse <= (ch === endC ? endV : chapters[ch - 1].length);
        verse++
      ) {
        const key = `${ch}:${verse}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push({
            chapter: ch,
            verse,
            text: chapters[ch - 1][verse - 1],
          });
        }
      }
    inherited = endC;
  }
  return result;
}
