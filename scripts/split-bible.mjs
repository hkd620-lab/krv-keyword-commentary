import { readFile, mkdir, writeFile } from "node:fs/promises";
const bible = JSON.parse(
  await readFile(new URL("../개역한글_1961.json", import.meta.url), "utf8"),
);
await mkdir(new URL("../data/bible/", import.meta.url), { recursive: true });
for (const [i, b] of bible.entries())
  await writeFile(
    new URL(`../data/bible/${i}.json`, import.meta.url),
    JSON.stringify(b) + "\n",
  );
console.log(`Split ${bible.length} books`);

await writeFile(
  new URL("../data/books.json", import.meta.url),
  JSON.stringify(
    bible.map((b) => ({
      name: b.name,
      chapters: b.chapters.length,
      verses: b.chapters.reduce((s, ch) => s + ch.length, 0),
    })),
    null,
    2,
  ) + "\n",
);
