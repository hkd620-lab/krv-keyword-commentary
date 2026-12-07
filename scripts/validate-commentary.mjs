import { parseRefs } from "../lib/refs.js";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
export function validateCommentary(d, bible) {
  assert.ok(d && typeof d === "object");
  assert.ok(Number.isInteger(d.book) && bible[d.book]);
  const chapters = bible[d.book].chapters;
  assert.ok(Number.isInteger(d.chapter) && chapters[d.chapter - 1]);
  assert.ok(["human-reviewed", "ai-draft", "ai-reviewed"].includes(d.source));
  assert.ok(
    Array.isArray(d.keywords) &&
      d.keywords.length >= 3 &&
      d.keywords.length <= 5,
  );
  for (const k of d.keywords) {
    assert.ok(typeof k.title === "string" && k.title.trim());
    assert.ok(
      typeof k.term === "string" &&
        k.term === k.term.trim() &&
        Array.from(k.term).length >= 2 &&
        Array.from(k.term).length <= 6,
    );
    assert.ok(
      chapters[d.chapter - 1].some((v) => v.includes(k.term)),
      `Term absent: ${k.term}`,
    );
    assert.ok(
      Array.isArray(k.facts) &&
        k.facts.length >= 2 &&
        k.facts.length <= 4 &&
        k.facts.every((f) => typeof f === "string" && f.trim()),
    );
    assert.ok(typeof k.refs === "string" && k.refs.trim());
    parseRefs(k.refs, chapters, d.chapter);
  }
  return true;
}
export async function validateAll() {
  const root = new URL("../", import.meta.url);
  const bible = JSON.parse(
    await readFile(new URL("개역한글_1961.json", root), "utf8"),
  );
  const index = JSON.parse(
    await readFile(new URL("data/commentary/index.json", root), "utf8"),
  );
  let n = 0;
  for (const [book, chapters] of Object.entries(index))
    for (const chapter of chapters) {
      const d = JSON.parse(
        await readFile(
          new URL(`data/commentary/${book}/${chapter}.json`, root),
          "utf8",
        ),
      );
      assert.equal(d.book, Number(book));
      assert.equal(d.chapter, chapter);
      validateCommentary(d, bible);
      n += d.keywords.length;
    }
  const actual = [];
  for (const b of await readdir(new URL("data/commentary/", root), {
    withFileTypes: true,
  }))
    if (b.isDirectory())
      for (const f of await readdir(
        new URL(`data/commentary/${b.name}/`, root),
      ))
        actual.push(`${b.name}/${f}`);
  const expected = Object.entries(index).flatMap(([b, cs]) =>
    cs.map((c) => `${b}/${c}.json`),
  );
  assert.deepEqual(actual.sort(), expected.sort());
  console.log(`Validated ${expected.length} chapters, ${n} keywords`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await validateAll();
