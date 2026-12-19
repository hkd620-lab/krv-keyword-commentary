import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { stagePages } from "../scripts/stage-pages.mjs";
test("Pages runtime allowlist preserves Bible bytes and excludes private/source material", async () => {
  const parent = await mkdtemp(join(tmpdir(), "krv-pages-test-")),
    output = join(parent, "site");
  const files = await stagePages(output);
  assert.equal(
    files.filter((f) => /^data\/bible\/\d+\.json$/.test(f)).length,
    66,
  );
  assert.ok(
    !files.some((f) =>
      /handoff|\.git|\.env|tests\/|docs\/|개역한글_1961/.test(f),
    ),
  );
  assert.ok(files.includes("fonts/IBMPlexSansKR-OFL.txt"));
  assert.ok(files.includes("fonts/KrvStudySans-Regular.woff2"));
  assert.ok(!files.includes("fonts/IBMPlexSansKR-Regular.woff2"));
  assert.ok(files.includes("data/commentary/sources.json"));
  assert.ok(files.includes("data/commentary/42/20.json"));
  assert.ok(files.includes("features/verse-research/index.js"));
  assert.ok(files.includes("features/verse-research/data.js"));
  assert.ok(files.includes("features/verse-research/resources.js"));
  assert.ok(files.includes("features/verse-research/verse-research.css"));
  for (const feature of ["bible-lexicon", "bible-visuals"]) {
    assert.ok(files.includes(`features/${feature}/index.js`));
    assert.ok(files.includes(`features/${feature}/catalog.js`));
  }
  const visualMedia = files.filter((file) => file.startsWith("features/bible-visuals/assets/"));
  assert.equal(visualMedia.length, 8);
  assert.ok(visualMedia.includes("features/bible-visuals/assets/ruth-threshing-floor.jpg"));
  assert.ok(visualMedia.includes("features/bible-visuals/assets/mary-magdalene-tomb-tissot.jpg"));
  assert.ok(!files.some((file) => /^features\/[^/]+\/(?:README|validate|example)\./.test(file)));
  for (let b = 0; b < 66; b++)
    assert.deepEqual(
      await readFile(join(output, `data/bible/${b}.json`)),
      await readFile(new URL(`../data/bible/${b}.json`, import.meta.url)),
    );
  await assert.rejects(stagePages(output));
  await assert.rejects(stat(join(output, "handoff")));
});

test("Pages supplies the public Firebase web config and updates the app cache version", async () => {
  const parent = await mkdtemp(join(tmpdir(), "krv-sync-pages-test-"));
  const output = join(parent, "site");
  await assert.rejects(stagePages(output, { firebaseConfig: '{"apiKey":"fixture"}' }), /Firebase 웹 설정/);
  const web = {
    apiKey: "fixture-key",
    appId: "1:12345:web:fixture",
    authDomain: "demo-krv.firebaseapp.com",
    projectId: "demo-krv",
  };
  const endpoint = "https://krv-gemini-share-reader.example.run.app/api/gemini-share";
  await assert.rejects(stagePages(output, { geminiEndpoint: endpoint }), /Firebase Google/);
  await assert.rejects(stagePages(output, { geminiEndpoint: "https://example.com/api/gemini-share" }), /HTTPS 주소/);
  await stagePages(output, {
    firebaseConfig: JSON.stringify({ ...web, extraField: "excluded" }),
    geminiEndpoint: endpoint,
  });
  const config = await import(pathToFileURL(join(output, "lib/personal-study-config.js")));
  assert.deepEqual(config.personalStudyCloud, web);
  assert.equal(config.personalStudyEmulators, null);
  const reader = await import(pathToFileURL(join(output, "lib/gemini-share-config.js")));
  assert.equal(reader.geminiShareEndpoint, endpoint);
  const [original, staged] = await Promise.all([
    readFile(new URL("../sw-assets.js", import.meta.url), "utf8"),
    readFile(join(output, "sw-assets.js"), "utf8"),
  ]);
  const revisionLine = /^self\.KRV_REVISION="[^"]+";/m;
  assert.notEqual(staged.match(revisionLine)[0], original.match(revisionLine)[0]);
  assert.equal(staged.replace(revisionLine, ""), original.replace(revisionLine, ""));
});
