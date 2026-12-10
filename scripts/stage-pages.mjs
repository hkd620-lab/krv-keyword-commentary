import { mkdir, readFile, readdir, copyFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url);
export async function stagePages(output) {
  // Only an explicit runtime allowlist is published; no source handoff, tests or reports.
  const files = [
    "index.html",
    "app.js",
    "styles.css",
    "manifest.webmanifest",
    "sw.js",
    "sw-assets.js",
    "data/books.json",
    "data/commentary/index.json",
    "data/commentary/sources.json",
    "features/verse-research/data.js",
    "features/verse-research/index.js",
    "features/verse-research/resources.js",
    "features/bible-lexicon/index.js",
    "features/bible-lexicon/catalog.js",
    "features/bible-visuals/index.js",
    "features/bible-visuals/catalog.js",
    "features/bible-visuals/assets/barley-field.jpg",
    "features/bible-visuals/assets/bethlehem-skyline.jpg",
    "features/bible-visuals/assets/mary-magdalene-woodcut.jpg",
    "features/bible-visuals/assets/ruth-boaz-panel-1.jpg",
    "features/bible-visuals/assets/ruth-boaz-panel-2.jpg",
    "features/bible-visuals/assets/ruth-gleaning-sculpture.jpg",
    "features/verse-research/verse-research.css",
  ];
  for (const dir of ["lib", "fonts", "icons"])
    for (const file of await readdir(new URL(`${dir}/`, root)))
      if (
        dir !== "fonts" ||
        file.endsWith(".txt") ||
        file.startsWith("KrvStudy")
      )
        files.push(`${dir}/${file}`);
  for (let b = 0; b < 66; b++) files.push(`data/bible/${b}.json`);
  const index = JSON.parse(
    await readFile(new URL("data/commentary/index.json", root)),
  );
  for (const [b, cs] of Object.entries(index))
    for (const c of cs) files.push(`data/commentary/${b}/${c}.json`);
  await mkdir(output, { recursive: false });
  for (const file of files) {
    const dest = resolve(output, file);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(new URL(file, root), dest);
  }
  return files;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = resolve(process.env.PAGES_OUTPUT || "_site");
  const files = await stagePages(output);
  console.log(`Pages runtime: ${files.length} files -> ${output}`);
}
