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
    .getByRole("heading", { name: "한 장의 말씀에서, 깊어지는 이해." })
    .waitFor();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener("controllerchange", r, {
          once: true,
        }),
      );
  });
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
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener("controllerchange", r, {
          once: true,
        }),
      );
  });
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
  await page.locator("#offline-controls summary").click();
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
  assert.ok(
    await page.evaluate(() => document.fonts.check('16px "KRV Study Serif"')),
  );
  await page.getByRole("link", { name: "레위기 25:25", exact: true }).click();
  await page.waitForURL("**/#b-2-25-v25");
  await page.waitForFunction(() => document.activeElement.id === "verse-25-25");
  await page.getByRole("button", { name: "읽던 곳으로 돌아가기" }).click();
  await page.waitForURL("**/#b-7-2-k3");
  await page.locator(".facts").waitFor();
  await page.goto("http://127.0.0.1:8765/#b-4-25-v5-10");
  await page.reload();
  await page.waitForFunction(() => document.activeElement.id === "verse-25-5");
  assert.equal(await page.locator(".verse-selected").count(), 6);
  assert.deepEqual(errors, []);
  console.log(
    "PWA PASS: installability, offline recovery, 66 books, commentary, related links and verse-range reload, local fonts, zero JS errors",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
