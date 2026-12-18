import { mkdir, readFile, readdir, copyFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { researchAssets } from "./research-assets.mjs";
const root = new URL("../", import.meta.url);

function cloudModule(json) {
  let config;
  try { config = JSON.parse(json); }
  catch { throw new Error("Firebase 웹 설정 JSON을 확인해 주세요."); }
  const keys = ["apiKey", "appId", "authDomain", "projectId"];
  if (!keys.every((key) => typeof config?.[key] === "string" && config[key].trim()) ||
      config.authDomain !== `${config.projectId}.firebaseapp.com`) {
    throw new Error("Firebase 웹 설정의 앱 ID, 프로젝트 ID, 인증 도메인과 키를 확인해 주세요.");
  }
  const publicConfig = Object.fromEntries(keys.map((key) => [key, config[key]]));
  return `export const personalStudyCloud = ${JSON.stringify(publicConfig)};\nexport const personalStudyEmulators = null;\n`;
}

export async function stagePages(output, { firebaseConfig } = {}) {
  const syncModule = firebaseConfig === undefined ? null : cloudModule(firebaseConfig);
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
    ...researchAssets,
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
  if (syncModule) {
    const assets = resolve(output, "sw-assets.js");
    const source = await readFile(assets, "utf8");
    // Keep local-only and account-enabled builds in different app-shell caches.
    const revision = createHash("sha256").update(source).update(syncModule).digest("hex").slice(0, 16);
    await writeFile(resolve(output, "lib/personal-study-config.js"), syncModule);
    await writeFile(assets, source.replace(/^self\.KRV_REVISION="[^"]+";/m, `self.KRV_REVISION="${revision}";`));
  }
  return files;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = resolve(process.env.PAGES_OUTPUT || "_site");
  const files = await stagePages(output, { firebaseConfig: process.env.KRV_PERSONAL_STUDY_CONFIG });
  console.log(`Pages runtime: ${files.length} files -> ${output}`);
}
