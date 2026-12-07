const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const output =
  process.env.QA_OUTPUT_DIR ||
  fs.mkdtempSync(path.join(os.tmpdir(), "krv-m2-ui-"));
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("http://127.0.0.1:8765");
  await page
    .getByRole("heading", { name: "한 장의 말씀에서, 깊어지는 이해." })
    .waitFor()
    .catch(async (error) => {
      console.error(
        "Startup diagnostics",
        JSON.stringify({
          url: page.url(),
          headings: await page.locator("h1").allTextContents(),
          body: (await page.locator("body").innerText()).slice(0, 1200),
          errors,
          requests,
        }),
      );
      throw error;
    });
  assert.equal(requests.filter((x) => /data\/bible\//.test(x)).length, 0);
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [hash, label] of [
      ["home", "home"],
      ["b-7-1", "chapter"],
      ["b-7-1-k0", "keyword"],
    ]) {
      await page.goto("http://127.0.0.1:8765/#" + hash);
      await page.locator("h1").waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${hash} overflow ${width}`,
      );
      await page.screenshot({
        path: path.join(output, `${label}-${width}.png`),
        fullPage: false,
      });
    }
  }
  for (let c = 1; c <= 4; c++)
    for (let k = 0; k < 4; k++) {
      await page.goto(`http://127.0.0.1:8765/#b-7-${c}-k${k}`);
      await page.locator(".facts").waitFor();
      assert.equal(await page.locator(".facts li").count(), 3);
      assert.ok((await page.locator(".verse").count()) > 0);
      assert.equal(await page.locator(".copyright").count(), 1);
    }
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.getByRole("button", { name: "읽었어요 · 다음 키워드" }).click();
  await page.waitForURL("**/#b-7-1-k1");
  await page.getByRole("link", { name: "오늘의 학습", exact: true }).click();
  await page.getByRole("link", { name: "이어 읽기", exact: true }).click();
  await page.waitForURL("**/#b-7-1-k1");
  await page.goto("http://127.0.0.1:8765/#books");
  await page.getByRole("searchbox").fill("룻");
  assert.equal(await page.locator(".book").count(), 1);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "해설 있는 권", exact: true }).click();
  assert.equal(await page.locator(".book").count(), 1);
  for (const hash of ["b-999", "b-7-0", "b-7-5", "b-7-1-k9", "bad"]) {
    await page.goto("http://127.0.0.1:8765/#" + hash);
    await page
      .getByRole("heading", { name: "화면을 열 수 없습니다" })
      .waitFor();
  }
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.getByRole("button", { name: "성경 전체 등장 절 수 보기" }).click();
  await page.getByText("전체 등장 절 수 확인 완료", { exact: true }).waitFor();
  assert.ok((await page.locator("#global-result li").count()) === 5);
  // CC regression checks: skip link never changes the current hash.
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.locator(".facts").waitFor();
  await page.locator(".skip").focus();
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).hash, "#b-7-1-k0");
  assert.equal(await page.evaluate(() => document.activeElement.id), "main");
  assert.equal(await page.locator(".facts").count(), 1);
  assert.equal(
    await page
      .getByRole("progressbar", { name: "현재 키워드 위치" })
      .getAttribute("aria-valuenow"),
    "1",
  );
  await page.goto("http://127.0.0.1:8765/#start");
  await page
    .getByRole("heading", { name: "한 장의 말씀에서, 깊어지는 이해." })
    .waitFor()
    .catch(async (error) => {
      console.error(
        "Startup diagnostics",
        JSON.stringify({
          url: page.url(),
          headings: await page.locator("h1").allTextContents(),
          body: (await page.locator("body").innerText()).slice(0, 1200),
          errors,
          requests,
        }),
      );
      throw error;
    });
  await page.goto("http://127.0.0.1:8765/#b-0-3");
  await page
    .getByRole("heading", { name: "창세기 3장", exact: true })
    .waitFor();
  await page.getByRole("link", { name: "오늘의 학습", exact: true }).click();
  await page.locator(".path .current a").waitFor();
  assert.match(
    await page.locator(".path .current a").textContent(),
    /룻기 1장/,
  );
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.locator(".facts").waitFor();
  for (let k = 0; k < 4; k++) {
    await page.locator(".facts").waitFor();
    await page.locator("#next").click();
  }
  await page.waitForURL("**/#b-7-1-done");
  await page.getByRole("heading", { name: "룻기 1장 학습 정리" }).waitFor();
  assert.match(await page.title(), /학습 정리/);
  await page.getByRole("link", { name: "오늘의 학습", exact: true }).click();
  await page.getByRole("link", { name: "이어 읽기", exact: true }).click();
  await page.waitForURL("**/#b-7-2");
  await page.goto("http://127.0.0.1:8765/#books");
  await page.getByRole("group", { name: "성경 분류" }).waitFor();
  console.log(
    "Regression PASS: keyboard skip, start bookmark, Ruth current chapter isolation, completion route/title/resume, progress semantics, filter group",
  );
  console.log("Screenshots:", output);
  const omitted = await browser.newPage({ serviceWorkers: "block" });
  await omitted.route("**/data/commentary/7/2.json", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.keywords[3].refs = "19–20";
    await route.fulfill({ response, json: data });
  });
  await omitted.goto("http://127.0.0.1:8765/#b-7-2-k3");
  await omitted.locator(".facts").waitFor();
  assert.equal(await omitted.locator(".verse").count(), 2);
  assert.equal(
    await omitted.locator(".verse sup").first().textContent(),
    "2:19",
  );
  console.log("Omitted chapter renderer PASS");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 3 widths, 16 keywords, copyright, lazy loading, next/resume, search/filter, invalid routes, global counts, zero JS errors",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
