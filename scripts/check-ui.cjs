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

async function checkResearchReturn(browser) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, serviceWorkers: "block" });
  await page.goto("http://127.0.0.1:8765/#research-7-1-19-21");
  const links = page.getByRole("link", { name: "룻기 1:20–21", exact: true, includeHidden: true });
  const link = links.nth(1);
  await link.waitFor({ state: "attached" });
  const panels = page.locator(".verse-research__evidence");
  await panels.nth(0).locator("summary").click();
  const source = link.locator("xpath=ancestor::details");
  if (!(await source.evaluate((panel) => panel.open))) await source.locator("summary").click();
  await page.evaluate(() => document.fonts.ready);
  await link.focus();
  const top = await page.evaluate(() => scrollY);
  const opened = () => page.locator(".verse-research__evidence[open]").evaluateAll(
    (details) => details.map((panel) => panel.closest("[data-claim-id]").dataset.claimId));
  const expected = await opened();
  assert.ok(top > 0 && expected.length);
  for (const back of [() => page.goBack(), () => page.getByRole("button", { name: "읽던 곳으로 돌아가기" }).click()]) {
    await page.keyboard.press("Enter");
    await page.waitForURL("**/#b-7-1-v20-21");
    await page.locator("[data-verse-target]").waitFor();
    await back();
    await link.and(page.locator(":focus")).waitFor();
    await page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, top);
    assert.deepEqual(await opened(), expected);
  }
  await page.close();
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
  await page.getByRole("link", { name: "이 본문으로 설교 노트", exact: true }).click();
  const sermonPassage = page.getByLabel("설교 본문");
  await sermonPassage.waitFor();
  assert.equal(await sermonPassage.inputValue(), "요한복음 20:11–18");
  await page.goBack();
  await page.waitForURL("**/#b-42-20-v11-18");
  await page.getByRole("link", { name: "본문 연구", exact: true }).click();
  await page.waitForURL("**/#research-42-20-11-18");
  const researchHeading = page.getByRole("heading", { name: "요한복음 20:11–18", exact: true });
  await researchHeading.and(page.locator(":focus")).waitFor();
  assert.equal(await page.locator(".verse-research__verse[data-verse]").count(), 8);
  assert.deepEqual(await page.locator(".verse-research__keyword h3").allTextContents(), [
    "무덤 밖에서 우는 마리아", "이름을 부르시는 예수", "제자들에게 전한 소식",
  ]);
  const johnEvidence = page.locator('[data-claim-id="42-20-rabboni-f1"] .verse-research__evidence');
  await johnEvidence.locator("summary").click();
  await johnEvidence.getByRole("link", { name: /SBL Edition · 요한복음 20:11–18$/, exact: false }).waitFor();
  await johnEvidence.getByRole("link", { name: "성경전서 개역한글판 이용 조건", exact: true }).waitFor();
  await page.goBack();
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

async function downloadSermonBackup(page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "백업 파일 받기" }).click(),
  ]);
  return download.path();
}

async function checkPersonalStudy(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await page.goto("http://127.0.0.1:8765/#b-39-2-v2");
  const verse = page.locator("#verse-2-2");
  const wordButton = verse.getByRole("button", { name: "별을", exact: true });
  const verseButton = verse.getByRole("button", { name: "2절 내 자료", exact: true });
  const wordDialog = page.getByRole("dialog", { name: "별을", exact: true });
  const verseDialog = page.getByRole("dialog", { name: "마태복음 2:2", exact: true });
  const wordAnswer = "별이라는 단어의 연구 답변";
  const verseAnswer = "이 절 전체의 연구 답변";
  for (const [button, dialog, value] of [
    [wordButton, wordDialog, wordAnswer], [verseButton, verseDialog, verseAnswer],
  ]) {
    await button.click();
    await dialog.getByRole("button", { name: "답변 붙여넣기" }).click();
    await dialog.getByLabel("내 AI 답변").fill(value);
    await dialog.getByRole("button", { name: "답변 저장" }).click();
    await dialog.getByText(value, { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "닫기" }).click();
  }
  await page.reload();
  for (const [button, dialog, value] of [
    [wordButton, wordDialog, wordAnswer], [verseButton, verseDialog, verseAnswer],
  ]) {
    await button.click();
    await dialog.getByText(value, { exact: true }).waitFor();
    assert.deepEqual(await dialog.locator(".study-saved-card p").allTextContents(), [value]);
    await dialog.getByRole("button", { name: "닫기" }).click();
  }
  await page.close();
  console.log("Personal study PASS: word and whole-verse answers stay separate after reload");
}

async function checkSermonNotebook(browser) {
  const base = "http://127.0.0.1:8765/";
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 }, serviceWorkers: "block",
  });
  const page = await context.newPage();
  await page.goto(base + "#b-7-1");
  await page.locator("#chapter-text[open]").waitFor();
  await page.getByLabel("절 번호", { exact: true }).fill("3");
  await page.getByLabel("끝 절 (선택)", { exact: true }).fill("2");
  await page.getByRole("button", { name: "절 이동", exact: true }).click();
  assert.ok(await page.locator("#verse-end").evaluate((input) => !input.validity.valid));
  await page.getByLabel("끝 절 (선택)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "절 이동", exact: true }).click();
  await page.waitForURL("**/#b-7-1-v3-5");
  await page.getByRole("link", { name: "이 본문으로 설교 노트", exact: true }).click();
  await page.getByRole("heading", { name: "설교 노트", exact: true }).waitFor();
  assert.equal(await page.getByLabel("설교 본문").inputValue(), "룻기 1:3–5");
  await page.getByLabel("설교 개요와 적용").fill("제목을 정하기 전에 쓴 개요");
  await page.reload();
  await page.getByText(/^임시 원고를 복원했습니다/).waitFor();
  assert.equal(await page.getByLabel("설교 개요와 적용").inputValue(), "제목을 정하기 전에 쓴 개요");
  assert.equal(await page.getByLabel("설교 본문").inputValue(), "룻기 1:3–5");
  await page.getByLabel("설교 제목").fill("룻기 첫 주");
  await page.getByLabel("설교 날짜").fill("2026-12-13");
  await page.getByLabel("절기", { exact: true }).selectOption("대림절");
  await page.getByLabel("중심 메시지").fill("나오미와 룻의 여정을 읽습니다.");
  await page.getByLabel("설교 개요와 적용").fill("1. 본문 관찰\n2. 교회에 적용");
  await page.getByLabel("기도문", { exact: true }).fill("사랑으로 인도해 주세요.");
  await page.getByRole("button", { name: "노트 저장", exact: true }).click();
  await page.getByText("설교 노트를 저장했습니다.").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(output, "sermon-notebook-360.png"), fullPage: true });
  await page.reload();
  await page.getByLabel("날짜·절기·본문으로 찾기").fill("2026-12-13");
  await page.getByRole("button", { name: /룻기 첫 주/ }).click();
  assert.equal(await page.getByLabel("기도문", { exact: true }).inputValue(), "사랑으로 인도해 주세요.");
  const revisedOutline = "1. 본문 관찰\n2. 교회에 적용\n3. 돌아온 원고로 준비";
  await page.getByLabel("설교 개요와 적용").fill(revisedOutline);
  await page.getByText("이 기기에 임시 저장했습니다.", { exact: true }).waitFor();
  await page.getByRole("link", { name: "본문 열기", exact: true }).click();
  await page.waitForURL("**/#b-7-1-v3-5");
  await page.goBack();
  await page.getByText(/^임시 원고를 복원했습니다/).waitFor();
  assert.equal(await page.getByLabel("설교 제목").inputValue(), "룻기 첫 주");
  assert.equal(await page.getByLabel("설교 개요와 적용").inputValue(), revisedOutline);
  await page.goForward();
  await page.waitForURL("**/#b-7-1-v3-5");
  await page.goBack();
  await page.reload();
  await page.getByText(/^임시 원고를 복원했습니다/).waitFor();
  assert.equal(await page.getByLabel("설교 개요와 적용").inputValue(), revisedOutline);
  const reopened = await context.newPage();
  await reopened.goto(base + "#sermons");
  await reopened.getByRole("button", { name: /^임시 원고 · 룻기 첫 주/ }).click();
  assert.equal(await reopened.getByLabel("설교 개요와 적용").inputValue(), revisedOutline);
  await reopened.close();
  await page.getByRole("button", { name: "강단 보기", exact: true }).click();
  const pulpit = page.locator("#sermon-pulpit");
  await pulpit.getByRole("heading", { name: "룻기 첫 주", exact: true }).waitFor();
  const expected = JSON.parse(fs.readFileSync("data/bible/7.json")).chapters[0].slice(2, 5);
  await pulpit.getByText("성경전서 개역한글판 © 대한성서공회 1961", { exact: true }).waitFor();
  assert.equal(await pulpit.locator("#sermon-pulpit-passage p").textContent(), expected.join("\n"));
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".bottom").isVisible(), false);
  assert.equal(await pulpit.locator(".sermon-pulpit-paper").isVisible(), true);
  await page.emulateMedia({ media: "screen" });
  await pulpit.getByRole("button", { name: "노트로 돌아가기" }).click();
  await page.getByRole("button", { name: "노트 저장", exact: true }).click();
  await page.getByText("설교 노트를 저장했습니다.").waitFor();
  assert.equal(await page.getByRole("button", { name: /^임시 원고 ·/ }).count(), 0);
  await page.getByText("백업과 복원", { exact: true }).click();
  const backup = await downloadSermonBackup(page);
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await phone.goto(base + "#sermons");
  await phone.getByText("백업과 복원", { exact: true }).click();
  await phone.getByLabel("백업 파일 가져오기").setInputFiles(backup);
  await phone.getByText("백업에서 노트 1개를 추가했습니다.").waitFor();
  await phone.getByRole("button", { name: /룻기 첫 주/ }).click();
  assert.equal(await phone.getByLabel("설교 본문").inputValue(), "룻기 1:3–5");
  assert.equal(await phone.getByLabel("절기", { exact: true }).inputValue(), "대림절");
  assert.equal(await phone.getByLabel("설교 개요와 적용").inputValue(), revisedOutline);
  await phone.getByLabel("백업 파일 가져오기").setInputFiles(backup);
  await phone.getByText("백업에서 노트 0개를 추가했습니다.").waitFor();
  await phone.getByLabel("설교 개요와 적용").fill("다른 기기에서 고친 개요");
  await phone.getByRole("button", { name: "노트 저장", exact: true }).click();
  await phone.getByText("설교 노트를 저장했습니다.").waitFor();
  const updatedBackup = await downloadSermonBackup(phone);
  const imported = page.getByLabel("백업 파일 가져오기");
  await imported.setInputFiles(updatedBackup);
  await page.getByText(/백업에서 노트 1개를 추가했습니다.*수정본 1개/).waitFor();
  const combinedBackup = await downloadSermonBackup(page);
  await phone.getByLabel("백업 파일 가져오기").setInputFiles(combinedBackup);
  await phone.getByText(/^백업에서 노트 1개를 추가했습니다/).waitFor();
  assert.equal(await phone.locator("[data-sermon-id]").count(), 2);

  // Delete only the selected saved note and keep its unsaved edits recoverable.
  const deleteNote = phone.getByRole("button", { name: "노트 삭제", exact: true });
  phone.once("dialog", (dialog) => dialog.dismiss());
  await deleteNote.click();
  assert.equal(await phone.locator("[data-sermon-id]").count(), 2);
  await phone.getByLabel("기도문", { exact: true }).fill("삭제하기 전에 쓴 기도");
  phone.once("dialog", (dialog) => dialog.accept());
  await deleteNote.click();
  await phone.getByText("저장된 노트를 삭제했습니다.").waitFor();
  await phone.reload();
  assert.equal(await phone.locator("[data-sermon-id]").count(), 1);
  await phone.getByRole("button", { name: /^임시 원고 · 룻기 첫 주/ }).click();
  assert.equal(await phone.getByLabel("기도문", { exact: true }).inputValue(), "삭제하기 전에 쓴 기도");
  await phone.close();
  await context.close();

  const limited = await browser.newPage({ serviceWorkers: "block" });
  await limited.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith("krv-sermon-draft-v1:"))
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await limited.goto(base + "#sermons");
  await limited.getByLabel("기도문", { exact: true }).fill("저장 공간이 부족할 때 쓴 기도");
  await limited.getByText(/^이 탭에 임시 저장했습니다/).waitFor();
  await limited.reload();
  await limited.getByText(/^임시 원고를 복원했습니다/).waitFor();
  assert.equal(await limited.getByLabel("기도문", { exact: true }).inputValue(), "저장 공간이 부족할 때 쓴 기도");
  await limited.close();
  console.log("Sermon notebook PASS: draft restored after back, forward, reload, new tab and storage fallback, plus print and backup");
}

async function checkSermonNoteLimit(browser) {
  const page = await browser.newPage({ serviceWorkers: "block" });
  await page.goto("http://127.0.0.1:8765/#sermons");
  const notes = Array.from({ length: 500 }, (_, i) => ({
    id: i.toString(16).padStart(32, "0"),
    title: "한도 검사용 설교 " + String(i).padStart(3, "0"),
    date: "", season: "", passage: "", message: "", outline: "", prayer: "",
  }));
  const backup = (notes) => JSON.stringify({ format: "krv-sermon-notes", version: 1, notes });
  await page.evaluate((json) => localStorage.setItem("krv-sermon-notes-v1", json), backup(notes));
  await page.reload();
  await page.getByLabel("설교 제목").fill("저장 한도에서 쓴 원고");
  await page.getByRole("button", { name: "노트 저장", exact: true }).click();
  await page.getByText(/^노트는 최대 500개까지 저장할 수 있습니다/).waitFor();
  await page.reload();
  await page.getByText(/^임시 원고를 복원했습니다/).waitFor();
  assert.equal(await page.getByLabel("설교 제목").inputValue(), "저장 한도에서 쓴 원고");
  assert.equal(await page.locator("[data-sermon-id]").count(), 500);

  await page.getByRole("button", { name: "한도 검사용 설교 000", exact: false }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "노트 삭제", exact: true }).click();
  await page.getByText("저장된 노트를 삭제했습니다.").waitFor();
  const extraNotes = [
    { ...notes[1], id: "a".repeat(32) },
    { ...notes[1], title: "가져올 노트", id: "b".repeat(32) },
    { ...notes[1], title: "한도를 넘는 노트", id: "c".repeat(32) },
  ];
  const file = { name: "partial-backup.json", mimeType: "application/json", buffer: Buffer.from(backup(extraNotes)) };
  await page.getByText("백업과 복원", { exact: true }).click();
  await page.getByLabel("백업 파일 가져오기").setInputFiles(file);
  await page.getByText(/백업에서 노트 1개를 추가했습니다.*500개에 도달해 1개를 가져오지 못했습니다/).waitFor();
  assert.equal(await page.locator("[data-sermon-id]").count(), 500);
  assert.equal(await page.getByRole("button", { name: /^가져올 노트/ }).count(), 1);
  assert.equal(await page.getByRole("button", { name: /^한도를 넘는 노트/ }).count(), 0);
  await page.getByLabel("백업 파일 가져오기").setInputFiles(file);
  await page.getByText(/백업에서 노트 0개를 추가했습니다.*500개에 도달해 1개를 가져오지 못했습니다/).waitFor();
  await page.close();
  console.log("Sermon note limit PASS: draft preserved on 501st save and partial backup import is repeatable");
}

async function checkSermonPrint(browser) {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const base = "http://127.0.0.1:8765/#sermons";
  await page.goto(base);
  const chapters = JSON.parse(fs.readFileSync("data/bible/7.json")).chapters;
  const passage = page.getByLabel("설교 본문");
  const pulpit = page.locator("#sermon-pulpit");
  const print = pulpit.getByRole("button", { name: "인쇄", exact: true });
  const preview = page.getByRole("button", { name: "강단 보기", exact: true });
  const back = pulpit.getByRole("button", { name: "노트로 돌아가기" });
  for (const [reference, verses] of [
    ["룻 1:1", chapters[0].slice(0, 1)],
    ["룻기 1:22-2:3", [...chapters[0].slice(21), ...chapters[1].slice(0, 3)]],
    ["룻기 1:1, 3", [chapters[0][0], chapters[0][2]]],
  ]) {
    await passage.fill(reference);
    await preview.click();
    await pulpit.getByText("성경전서 개역한글판 © 대한성서공회 1961", { exact: true }).waitFor();
    assert.equal(await pulpit.locator("#sermon-pulpit-passage p").textContent(), verses.join("\n"));
    assert.equal(await print.isEnabled(), true);
    await back.click();
  }
  for (const reference of ["룻기 1:21–25", "없는권 1:1", "룻기 1:1, 잘못된 절"]) {
    await passage.fill(reference);
    await preview.click();
    await pulpit.getByText(/^설교 본문을 확인해 주세요/).waitFor();
    assert.equal(await print.isEnabled(), false);
    assert.equal(await pulpit.locator("#sermon-pulpit-passage p").count(), 0);
    await page.emulateMedia({ media: "print" });
    assert.equal(await pulpit.locator(".sermon-pulpit-paper").isVisible(), false);
    await page.emulateMedia({ media: "screen" });
    await back.click();
  }
  await passage.fill("");
  await preview.click();
  assert.equal(await print.isEnabled(), true);
  await page.close();

  const unavailable = await browser.newPage({ serviceWorkers: "block" });
  await unavailable.route("**/data/bible/7.json", (route) => route.abort());
  await unavailable.goto(base);
  await unavailable.getByLabel("설교 본문").fill("룻 1:1");
  await unavailable.getByRole("button", { name: "강단 보기", exact: true }).click();
  await unavailable.getByText(/^성경 본문을 불러오지 못했습니다/).waitFor();
  assert.equal(await unavailable.getByRole("button", { name: "인쇄", exact: true }).isEnabled(), false);
  await unavailable.close();
  console.log("Sermon print PASS: abbreviation, cross-chapter and separate verses, invalid and unavailable passages");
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
  assert.deepEqual(await page.locator(".book strong").allTextContents(), ["룻기", "요한복음"]);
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
  await checkResearchReturn(browser);
  await checkScriptureSearch(browser);
  await checkSermonNotebook(browser);
  await checkSermonNoteLimit(browser);
  await checkSermonPrint(browser);
  await checkPersonalStudy(browser);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 3 widths, 16 keywords, copyright, lazy loading, resume, search/filter, invalid routes, zero JS errors",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
