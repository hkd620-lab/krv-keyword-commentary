const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const output =
  process.env.QA_OUTPUT_DIR ||
  fs.mkdtempSync(path.join(os.tmpdir(), "krv-m2-ui-"));
fs.mkdirSync(output, { recursive: true });

async function checkReadingNavigation(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    serviceWorkers: "block",
  });
  const base = "http://127.0.0.1:8765/";
  const chapter = page.locator("#chapter-text");
  const scrollPosition = () => page.evaluate(() => scrollY);
  const expectFocus = (control) =>
    control.and(page.locator(":focus")).waitFor({ timeout: 4000 });
  const expectScroll = (top) =>
    page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, top);
  const expectReading = async (top) => {
    await page.waitForURL("**/#b-7-2");
    await chapter.locator(".verse").first().waitFor();
    assert.equal(await chapter.evaluate((details) => details.open), true);
    await expectScroll(top);
  };
  await page.goto(`${base}#b-7-2`);
  await chapter.locator(".verse").first().waitFor();
  assert.equal(await chapter.evaluate((details) => details.open), true);
  await page.locator("#verse-2-14").scrollIntoViewIfNeeded();
  const chapterTop = await scrollPosition();
  assert.ok(chapterTop > 500);
  const keyword = page.locator('a.keyword[href="#b-7-2-kw-gleaning"]');
  // Activate the keyword without Playwright scrolling to its card first.
  await keyword.evaluate((link) => link.click());
  await page.locator(".facts").waitFor();
  await page.goBack();
  await expectReading(chapterTop);
  await keyword.evaluate((link) => link.click());
  await page.locator("[data-reading-back]").click();
  await expectReading(chapterTop);

  await page.goto(`${base}#b-7-3-v10`);
  const target = page.locator("[data-verse-target]");
  await target.waitFor();
  assert.equal(await target.getAttribute("id"), "verse-3-10");
  await page.waitForFunction(() => document.activeElement.id === "verse-3-10");
  assert.equal(await page.getByRole("button", { name: "읽던 곳으로 돌아가기" }).count(), 0);
  await page.getByLabel("절 번호").fill("13");
  await page.getByRole("button", { name: "절 이동", exact: true }).click();
  await page.waitForURL("**/#b-7-3-v13");
  await target.waitFor();
  assert.equal(await target.getAttribute("id"), "verse-3-13");
  await page.reload();
  await page.waitForFunction(() => document.activeElement.id === "verse-3-13");
  await page.getByRole("link", { name: "홈", exact: true }).click();
  await page.getByRole("link", { name: "이어 읽기", exact: true }).click();
  await page.waitForURL("**/#b-7-3-v13");
  await page.waitForFunction(() => document.activeElement.id === "verse-3-13");
  for (const hash of ["b-7-3-v0", "b-7-3-v19", "b-7-3-v10-9", "b-7-3-v10-19"]) {
    await page.goto(`${base}#${hash}`);
    await page.getByRole("heading", { name: "화면을 열 수 없습니다" }).waitFor();
  }

  await page.goto(`${base}#b-7-4-k1`);
  const related = page.getByRole("link", { name: "신명기 25:5–10", exact: true });
  assert.equal(await related.getAttribute("href"), "#b-4-25-v5-10");
  await related.focus();
  const commentaryTop = await scrollPosition();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/#b-4-25-v5-10");
  await page.waitForFunction(() => document.activeElement.id === "verse-25-5");
  await page.getByRole("heading", { name: "신명기 25:5–10", exact: true }).waitFor();
  await page.screenshot({ path: path.join(output, "related-passage-390.png") });
  assert.deepEqual(
    await page.locator(".verse-selected sup").allTextContents(),
    ["25:5", "25:6", "25:7", "25:8", "25:9", "25:10"],
  );
  const returnButton = page.getByRole("button", { name: "읽던 곳으로 돌아가기" });
  await page.keyboard.press("Shift+Tab");
  await expectFocus(returnButton);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/#b-7-4-k1");
  await expectFocus(related);
  await expectScroll(commentaryTop);
  await page.keyboard.press("Tab");
  const relatedSummary = page.locator("[data-claim-id]")
    .filter({ has: related })
    .locator("summary");
  await expectFocus(relatedSummary);
  await page.setViewportSize({ width: 1280, height: 900 });
  await related.click();
  await page.waitForFunction(() => document.activeElement.id === "verse-25-5");
  await page.screenshot({ path: path.join(output, "related-passage-1280.png") });
  await page.goto(`${base}#b-7-2-k0`);
  await page.locator(".facts").waitFor();
  assert.deepEqual(
    await page.locator(".facts .related-verse").evaluateAll((links) =>
      links.map((link) => [link.textContent, link.hash])),
    [["레위기 19:9–10", "#b-2-19-v9-10"], ["신명기 24:19", "#b-4-24-v19"]],
  );
  const sources = page.locator('[data-claim-id="7-2-gleaning-f2"] .claim-sources');
  await sources.locator("summary").click();
  await sources.getByText(/룻기 키워드 해설 전달본/).waitFor();
  await sources.getByText(/성경전서 개역한글판/).waitFor();
  const sourceLink = sources.getByRole("link", {
    name: "레위기 19:9–10",
    exact: true,
  });
  await sourceLink.focus();
  const sourcesTop = await scrollPosition();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/#b-2-19-v9-10");
  await target.waitFor();
  await page.goBack();
  await page.waitForURL("**/#b-7-2-k0");
  await expectFocus(sourceLink);
  await expectScroll(sourcesTop);
  await sources.getByText(/룻기 키워드 해설 전달본/).waitFor();
  await page.goForward();
  await target.waitFor();
  await page.goBack();
  await expectFocus(sourceLink);
  await page.close();
  console.log("Reading navigation PASS: chapter and commentary return, verse routes and ranges, chapter form, invalid references, link focus");
}

async function checkScriptureSearch(browser) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, serviceWorkers: "block" });
  const base = "http://127.0.0.1:8765/";
  await page.goto(base);
  await page.getByRole("link", { name: "성경 통합 검색", exact: true }).click();
  const query = page.getByRole("searchbox", { name: "장절, 본문 문장, 절기 또는 주제" });
  const search = page.getByRole("button", { name: "검색", exact: true });
  const results = page.locator("#scripture-result-list");
  await query.fill("롬8:28");
  await search.click();
  await results.getByRole("link", { name: "로마서 8:28", exact: true }).click();
  await page.waitForURL("**/#b-44-8-v28");
  await page.goBack();
  await results.getByRole("link", { name: "로마서 8:28", exact: true }).waitFor();
  assert.equal(await query.inputValue(), "롬8:28");

  await query.fill("룻기 1:22–2:3");
  await search.click();
  await results.getByRole("link", { name: "룻기 2:1–3", exact: true }).waitFor();
  assert.equal(await results.getByRole("link").count(), 2);
  await query.fill("룻 1:25");
  await search.click();
  await page.getByText(/^장절을 확인해 주세요/).waitFor();
  assert.equal(await results.getByRole("link").count(), 0);

  await page.getByLabel("본문 검색 범위").selectOption({ label: "창세기" });
  await query.fill("하나님이가라사대");
  await search.click();
  const verse = JSON.parse(fs.readFileSync("data/bible/0.json")).chapters[0][2];
  await results.getByRole("link", { name: "창세기 1:3", exact: true }).waitFor();
  assert.equal(await results.locator("li").first().locator("p").textContent(), verse);

  await page.getByLabel("본문 검색 범위").selectOption({ label: "전체 66권" });
  await query.fill("부활절 위로");
  await search.click();
  await page.getByRole("link", { name: "요한복음 20:11–18", exact: true }).click();
  await page.waitForURL("**/#b-42-20-v11-18");
  await page.goBack();
  await page.getByRole("link", { name: "요한복음 20:11–18", exact: true }).waitFor();
  assert.equal(await query.inputValue(), "부활절 위로");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();

  const limited = await browser.newPage({ serviceWorkers: "block" });
  await limited.route("**/data/bible/*.json", (route) => route.request().url().endsWith("/0.json")
    ? route.continue() : route.abort());
  await limited.goto(base + "#search?q=" + encodeURIComponent("하나님이 가라사대"));
  await limited.getByText(/1권만 검색했습니다/).waitFor();
  await limited.getByRole("link", { name: "창세기 1:3", exact: true }).waitFor();
  await limited.close();
  console.log("Scripture search PASS: references, text, topic index, history, mobile width and partial offline results");
}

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
    .getByRole("heading", { name: "성경주석" })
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
  for (const [hash, id, text] of [
    ["b-7-1-kw-moab", "7-1-moab-f3", /1·2·4장에 나오며 3장에는 나오지 않는다/],
    ["b-7-4-kw-witnesses", "7-4-witnesses-f3", /다말의 출신은 밝히지 않는다/],
  ]) {
    await page.goto("http://127.0.0.1:8765/#" + hash);
    const claim = page.locator(`[data-claim-id="${id}"]`);
    await claim.getByText(text).waitFor();
    await claim.getByText("본문 관찰 · 검토 대기").waitFor();
    await claim.locator("summary").click();
    await claim.getByText(/성경전서 개역한글판/).waitFor();
    assert.equal(await claim.getByText(/룻기 키워드 해설 전달본/).count(), 0);
  }
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.locator(".facts").waitFor();
  assert.equal(await page.getByRole("progressbar").count(), 0);
  assert.equal(await page.getByRole("button", { name: /다음 키워드|등장 절 수|학습 마치기/ }).count(), 0);
  await page.getByRole("link", { name: "홈", exact: true }).click();
  await page.getByRole("link", { name: "이어 읽기", exact: true }).click();
  await page.waitForURL("**/#b-7-1-kw-moab");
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
  // CC regression checks: skip link never changes the current hash.
  await page.goto("http://127.0.0.1:8765/#b-7-1-k0");
  await page.locator(".facts").waitFor();
  await page.locator(".skip").focus();
  await page.keyboard.press("Enter");
  assert.equal(new URL(page.url()).hash, "#b-7-1-k0");
  assert.equal(await page.evaluate(() => document.activeElement.id), "main");
  assert.equal(await page.locator(".facts").count(), 1);
  await page.goto("http://127.0.0.1:8765/#start");
  await page
    .getByRole("heading", { name: "성경주석" })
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
  await page.getByRole("link", { name: "홈", exact: true }).click();
  const resume = page.getByRole("link", { name: "이어 읽기", exact: true });
  await resume.waitFor();
  assert.equal(await resume.getAttribute("href"), "#b-0-3");
  assert.equal(await page.getByRole("link", { name: "룻기 여정" }).count(), 0);

  await page.goto("http://127.0.0.1:8765/#b-7-1-done");
  const chapter = page.locator("#chapter-text");
  await chapter.locator(".verse").first().waitFor();
  assert.equal(await chapter.locator(".verse").count(), 22);
  const notes = page.getByRole("heading", { name: "이 장의 주석", exact: true });
  await page.getByRole("button", { name: "이 장의 주석 보기", exact: true }).click();
  assert.equal(await notes.evaluate((heading) => document.activeElement === heading), true);
  assert.equal(await page.locator(".keyword-list a").count(), 4);
  assert.ok(await chapter.evaluate((details) =>
    Boolean(details.compareDocumentPosition(document.querySelector("#chapter-commentary")) &
      Node.DOCUMENT_POSITION_FOLLOWING)));
  await page.locator('a.keyword[href="#b-7-1-kw-moab"]').click();
  await page.getByRole("heading", { name: "모압으로 떠난 가족" }).waitFor();
  await page.goto("http://127.0.0.1:8765/#books");
  await page.getByRole("group", { name: "성경 분류" }).waitFor();
  console.log(
    "Regression PASS: keyboard skip, home bookmarks, legacy completion URL, scripture-first chapter and accessible commentary jump",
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
  await checkReadingNavigation(browser);
  await checkScriptureSearch(browser);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 3 widths, 16 keywords, copyright, lazy loading, resume, search/filter, invalid routes, zero JS errors",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
