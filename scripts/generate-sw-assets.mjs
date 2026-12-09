import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = new URL("../", import.meta.url);
const assets = [
  "index.html",
  "app.js",
  "styles.css",
  "manifest.webmanifest",
  "data/books.json",
  "data/commentary/index.json",
  "data/commentary/sources.json",
  "features/verse-research/data.js",
  "features/verse-research/index.js",
  "features/verse-research/verse-research.css",
];
for (const directory of ["lib", "fonts", "icons"])
  for (const f of await readdir(new URL(`${directory}/`, root)))
    if (
      !f.endsWith(".txt") &&
      (directory !== "fonts" || f.startsWith("KrvStudy"))
    )
      assets.push(`${directory}/${f}`);
const index = JSON.parse(
  await readFile(new URL("data/commentary/index.json", root)),
);
for (const [book, chapters] of Object.entries(index))
  for (const c of chapters) assets.push(`data/commentary/${book}/${c}.json`);
assets.sort();
const hash = createHash("sha256");
for (const f of [...assets, "sw.js"]) {
  hash.update(f);
  hash.update(await readFile(new URL(f, root)));
}
await writeFile(
  new URL("sw-assets.js", root),
  `self.KRV_REVISION=${JSON.stringify(hash.digest("hex").slice(0, 16))};\nself.KRV_BIBLE_REVISION=${JSON.stringify(
    createHash("sha256")
      .update(await readFile(new URL("개역한글_1961.json", root)))
      .digest("hex")
      .slice(0, 16),
  )};\nself.KRV_ASSETS=${JSON.stringify(assets, null, 2)};\n`,
);
console.log(`PWA shell: ${assets.length} assets`);
