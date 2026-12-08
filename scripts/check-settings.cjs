const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/#b-7-2-k0");
  await page.locator("#favorite").click();
  await page.locator("#next").click();
  await page.waitForURL("**/#b-7-2-kw-by-chance");
  await page.getByRole("link", { name: "설정·정보", exact: true }).click();
  await page.getByRole("button", { name: "크게", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "크게", exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "크게", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.fontSize),
    "large",
  );
  assert.equal(
    await page
      .getByRole("link", { name: "룻기 2장 · 이삭 줍기", exact: true })
      .count(),
    1,
  );
  await page.getByRole("link", { name: "오늘의 학습", exact: true }).click();
  await page.getByRole("link", { name: "이어 읽기", exact: true }).click();
  await page.waitForURL("**/#b-7-2-kw-by-chance");
  await page.locator(".facts").waitFor();
  assert.equal(
    await page
      .locator(".facts li")
      .first()
      .evaluate((e) => getComputedStyle(e).fontSize),
    "22px",
  );
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.goto("http://127.0.0.1:8765/#b-7-2");
  await page.locator(".keyword").first().waitFor();
  assert.match(
    await page.locator(".keyword .number").first().textContent(),
    /✓/,
  );
  const blocked = await browser.newContext();
  await blocked.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked storage");
      },
    }),
  );
  const q = await blocked.newPage();
  await q.goto("http://127.0.0.1:8765/#settings");
  await q.getByRole("heading", { name: "읽기 설정과 정보" }).waitFor();
  await q.getByRole("button", { name: "크게", exact: true }).click();
  assert.match(await q.locator("#save-status").textContent(), /이번 방문/);
  const quota = await browser.newContext();
  await quota.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: () => null,
        setItem: () => {
          throw Error("quota");
        },
      },
    }),
  );
  const quotaPage = await quota.newPage();
  await quotaPage.goto("http://127.0.0.1:8765/#home");
  await quotaPage
    .getByRole("heading", { name: "한 장의 말씀에서, 깊어지는 이해." })
    .waitFor();
  assert.match(
    await quotaPage.locator("main").textContent(),
    /저장할 수 없어 이번 방문/,
  );
  const invalid = await browser.newContext();
  await invalid.addInitScript(() =>
    localStorage.setItem(
      "krv-reading-v1",
      JSON.stringify({ version: 1, favorites: ["7-99-0", "7-1-4"] }),
    ),
  );
  const invalidPage = await invalid.newPage();
  await invalidPage.goto("http://127.0.0.1:8765/#settings");
  await invalidPage
    .getByRole("heading", { name: "읽기 설정과 정보" })
    .waitFor();
  assert.equal(await invalidPage.locator("main li a").count(), 0);
  const reordered = await browser.newContext({ serviceWorkers: "block" });
  const legacy = JSON.stringify({
    version: 1,
    completed: ["7-2-0"],
    favorites: ["7-2-1"],
    last: { b: 7, c: 2, href: "#b-7-2-k1" },
    fontSize: "large",
  });
  await reordered.addInitScript((value) => {
    if (!localStorage.getItem("krv-reading-v1"))
      localStorage.setItem("krv-reading-v1", value);
  }, legacy);
  await reordered.route("**/data/commentary/7/2.json", async (route) => {
    const response = await route.fetch();
    const chapter = await response.json();
    chapter.keywords.reverse();
    await route.fulfill({ response, json: chapter });
  });
  const migrationPage = await reordered.newPage();
  await migrationPage.goto("http://127.0.0.1:8765/#home");
  await migrationPage.getByRole("link", { name: "이어 읽기" }).click();
  await migrationPage.waitForURL("**/#b-7-2-kw-by-chance");
  await migrationPage.getByRole("heading", { name: "마침 그 밭이었다" }).waitFor();
  assert.equal(await migrationPage.locator("#favorite").getAttribute("aria-pressed"), "true");
  assert.equal(await migrationPage.locator("html").getAttribute("data-font-size"), "large");
  await migrationPage.goto("http://127.0.0.1:8765/#b-7-2");
  const completed = migrationPage.locator('a.keyword[href="#b-7-2-kw-gleaning"] .number');
  await completed.waitFor();
  assert.equal(await completed.textContent(), "✓");
  await migrationPage.goto("http://127.0.0.1:8765/#b-7-2-k1");
  await migrationPage.getByRole("heading", { name: "마침 그 밭이었다" }).waitFor();
  await migrationPage.locator("#favorite").click();
  await migrationPage.reload();
  await migrationPage.locator("#favorite").waitFor();
  assert.equal(await migrationPage.locator("#favorite").getAttribute("aria-pressed"), "false");
  assert.equal(await migrationPage.evaluate(() => localStorage.getItem("krv-reading-v1")), legacy);
  await reordered.close();
  console.log("Legacy migration PASS: same keyword after reordering, old link, progress, favorite removal, resume and settings");
  console.log("Quota-first-home and invalid-bookmark cleanup PASS");
  assert.deepEqual(errors, []);
  console.log(
    "Settings PASS: size, completed keyword, favorites and resume survive reload; 3 widths at large size; blocked storage stays usable",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
