const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const dir = require("node:fs").mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "krv-pwa-"),
  );
  let context = await chromium.launchPersistentContext(dir, {
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  let page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/#home");
  await page
    .getByRole("heading", { name: "성경주석" })
    .waitFor();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const manifest = await page.evaluate(
    async () => await (await fetch("manifest.webmanifest")).json(),
  );
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  const install = await cdp.send("Page.getInstallabilityErrors");
  assert.deepEqual(install.installabilityErrors, []);
  console.log("Chrome installability PASS");
  await context.close();
  const browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  context = await browser.newContext();
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/#home");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.goto("http://127.0.0.1:8765/#b-7-1");
  await page.locator(".keyword").first().waitFor();
  await context.setOffline(true);
  await page.reload();
  await page.locator(".keyword").first().waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector("#connection-status").textContent === "오프라인",
    null,
    { timeout: 15000 },
  );
  await page.goto("http://127.0.0.1:8765/#b-65-22");
  await page.getByRole("heading", { name: "화면을 열 수 없습니다" }).waitFor();
  await context.setOffline(false);
  await page.goto("http://127.0.0.1:8765/#home");
  await page.setViewportSize({ width: 390, height: 720 });
  await page.locator("#offline-controls summary").click();
  await page.waitForFunction(() => {
    const save = document.querySelector("#download-bible").getBoundingClientRect();
    return save.bottom <= document.querySelector(".bottom").getBoundingClientRect().top;
  });
  await page.locator("#download-bible").click();
  await page
    .getByText("전체 본문 66권 저장 완료 · 오프라인에서 읽을 수 있습니다.", {
      exact: true,
    })
    .waitFor({ timeout: 60000 });
  await context.setOffline(true);
  await page.reload();
  await page.locator("h1").waitFor();
  assert.equal(
    await page.evaluate(async () => {
      let n = 0;
      for (let i = 0; i < 66; i++) {
        const r = await fetch(`data/bible/${i}.json`);
        if (r.ok && (await r.json()).chapters.length) n++;
      }
      return n;
    }),
    66,
  );
  await page.goto("http://127.0.0.1:8765/#b-65-22");
  await page
    .getByRole("heading", { name: "요한계시록 22장", exact: true })
    .waitFor();
  await page.goto("http://127.0.0.1:8765/#b-7-2-k3");
  await page.locator(".facts").waitFor();
  assert.equal(await page.locator(".copyright").count(), 1);
  const sources = page.locator('[data-claim-id="7-2-redeemer-f2"] .claim-sources');
  await sources.locator("summary").click();
  await sources.getByText(/룻기 키워드 해설 전달본/).waitFor();
  await sources.getByText(/성경전서 개역한글판/).waitFor();
  assert.ok(
    await page.evaluate(() => document.fonts.check('16px "KRV Study Serif"')),
  );
  await sources.getByRole("link", { name: "레위기 25:25", exact: true }).click();
  await page.waitForURL("**/#b-2-25-v25");
  await page.waitForFunction(() => document.activeElement.id === "verse-25-25");
  await page.getByRole("button", { name: "읽던 곳으로 돌아가기" }).click();
  await page.waitForURL("**/#b-7-2-k3");
  await page.locator(".facts").waitFor();
  await page.goto("http://127.0.0.1:8765/#b-4-25-v5-10");
  await page.reload();
  await page.waitForFunction(() => document.activeElement.id === "verse-25-5");
  assert.equal(await page.locator(".verse-selected").count(), 6);
  await page.getByRole("link", { name: "본문 연구", exact: true }).click();
  await page.getByRole("heading", { name: "신명기 25:5–10", exact: true }).waitFor();
  assert.equal(await page.locator(".verse-research__verse[data-verse]").count(), 6);
  await page.getByRole("link", { name: "장 본문에서 보기", exact: true }).click();
  await page.getByRole("link", { name: "이 본문으로 설교 노트", exact: true }).click();
  await page.getByLabel("설교 제목").fill("오프라인 설교 노트");
  await page.getByLabel("기도문", { exact: true }).fill("지혜를 더해 주세요.");
  await page.getByRole("button", { name: "노트 저장", exact: true }).click();
  await page.getByText("설교 노트를 저장했습니다.").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /오프라인 설교 노트/ }).click();
  await page.getByRole("button", { name: "강단 보기", exact: true }).click();
  await page.getByRole("heading", { name: "오프라인 설교 노트" }).waitFor();
  await page.getByText("지혜를 더해 주세요.", { exact: true }).waitFor();
  await page.locator("#sermon-pulpit-passage small").getByText(/개역한글판/).waitFor();
  await page.goto("http://127.0.0.1:8765/#research-7-2-2-3");
  await page.getByRole("heading", { name: "이삭 줍는 룻", exact: true }).waitFor();
  const original = page.locator('[data-research-slot="originalLanguage"]');
  const visuals = page.locator('[data-research-slot="resources"]');
  await original.locator('bdi[lang="he"][dir="rtl"]').first().waitFor();
  const sourceSummary = original.locator("summary").first();
  await sourceSummary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await sourceSummary.evaluate((summary) => summary.parentElement.open), true);
  await original.getByRole("link", { name: "출처 이용 조건" }).first().waitFor();
  const image = visuals.getByRole("img").first();
  await image.scrollIntoViewIfNeeded();
  await image.evaluate((element) => element.decode());
  assert.ok(await image.getAttribute("alt"));
  await visuals.getByRole("link", { name: /CC0/ }).first().waitFor();

  await page.goto("http://127.0.0.1:8765/#research-42-20-16-16");
  await original.locator('bdi[lang="grc"][dir="ltr"]').first().waitFor();
  await original.getByText(/아람어/).first().waitFor();
  await page.reload();
  await original.locator('bdi[lang="grc"][dir="ltr"]').first().waitFor();
  await page.goto("http://127.0.0.1:8765/#research-4-25-5-10");
  await original.getByText("이 본문에 연결된 원어 자료가 아직 없습니다.").waitFor();
  await visuals.getByText("이 본문에 연결된 시각 자료가 아직 없습니다.").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PWA PASS: installability, offline recovery, 66 books, commentary, related links and verse-range reload, local fonts, zero JS errors",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
