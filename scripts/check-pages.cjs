const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
(async () => {
  let revision = 0;
  const root = path.resolve(process.env.PAGES_OUTPUT || "_site"),
    prefix = "/krv-keyword-commentary/";
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (!url.pathname.startsWith(prefix)) {
        res.writeHead(404).end();
        return;
      }
      const rel =
        decodeURIComponent(url.pathname.slice(prefix.length)) || "index.html";
      const f = path.resolve(root, rel);
      if (!f.startsWith(root + path.sep)) throw Error("outside root");
      let data = await fs.readFile(f);
      if (rel === "app.js" && revision)
        data = Buffer.from(data.toString() + "\n// fixture-app-revision-1");
      if (rel === "sw.js")
        data = Buffer.from(data.toString() + `\n// test update ${revision}`);
      if (rel === "sw-assets.js" && revision)
        data = Buffer.from(
          data
            .toString()
            .replace(
              /self.KRV_REVISION="[^"]+"/,
              `self.KRV_REVISION="fixture-${revision}"`,
            ),
        );
      const ext = path.extname(f);
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html",
          ".js": "text/javascript",
          ".json": "application/json",
          ".webmanifest": "application/manifest+json",
          ".css": "text/css",
          ".woff2": "font/woff2",
          ".png": "image/png",
          ".jpg": "image/jpeg",
        }[ext] || "text/plain",
      );
      res.setHeader("Cache-Control", "public, max-age=600");
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(8877, "127.0.0.1", r));
  const browser = await chromium.launch({
    ...(process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : {}),
    headless: true,
  });
  try {
    const context = await browser.newContext(),
      page = await context.newPage();
    page.setDefaultTimeout(20000);
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    const base = "http://127.0.0.1:8877" + prefix;
    const oldReading = JSON.stringify({
      version: 1,
      last: { b: 7, c: 1, href: "#b-7-1-k0" },
      completed: ["7-1-0"],
      favorites: ["7-1-0"],
      fontSize: "large",
    });
    await page.addInitScript((value) => {
      if (!localStorage.getItem("krv-reading-v1"))
        localStorage.setItem("krv-reading-v1", value);
    }, oldReading);
    await page.goto(base + "#b-7-1-k0");
    await page.locator(".facts").waitFor();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((r) =>
          navigator.serviceWorker.addEventListener("controllerchange", r, {
            once: true,
          }),
        );
    });
    assert.equal(
      await page.evaluate(
        async () => (await navigator.serviceWorker.ready).scope,
      ),
      base,
    );
    await page.locator("#offline-controls summary").click();
    await page.locator("#download-bible").click();
    await page
      .getByText("전체 본문 66권 저장 완료 · 오프라인에서 읽을 수 있습니다.", {
        exact: true,
      })
      .waitFor({ timeout: 60000 });
    const oldShell = await page.evaluate(async () =>
      (await caches.keys()).find((k) => k.startsWith("krv-shell-")),
    );
    revision = 1;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await page.locator("#update-app").waitFor({ state: "visible" });
    await Promise.all([
      page.waitForEvent("load"),
      page.locator("#update-app").click(),
    ]);
    await page.locator(".facts").waitFor();
    const keys = await page.evaluate(() => caches.keys());
    assert.ok(!keys.includes(oldShell));
    assert.ok(keys.includes("krv-shell-fixture-1"));
    const appV2 = await page.evaluate(async () => {
      const cache = await caches.open("krv-shell-fixture-1");
      return (
        await (await cache.match(new URL("app.js", location.href))).text()
      ).includes("fixture-app-revision-1");
    });
    assert.equal(appV2, true, "new shell must bypass fresh HTTP cache");
    console.log("Max-age=600 new app.js cache refresh PASS");
    await context.setOffline(true);
    await page.reload();
    await page.locator(".facts").waitFor();
    assert.equal(await page.locator("#favorite").getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("html").getAttribute("data-font-size"), "large");
    const reading = await page.evaluate(() => ({
      old: localStorage.getItem("krv-reading-v1"),
      current: JSON.parse(localStorage.getItem("krv-reading-v2")),
    }));
    assert.equal(reading.old, oldReading);
    assert.deepEqual(reading.current, {
      version: 2,
      last: { b: 7, c: 1, href: "#b-7-1-kw-moab" },
      completed: ["7-1-moab"],
      favorites: ["7-1-moab"],
      fontSize: "large",
    });
    const sources = page.locator('[data-claim-id="7-1-moab-f3"] .claim-sources');
    await sources.locator("summary").click();
    await sources.getByText(/성경전서 개역한글판/).waitFor();
    assert.equal(
      await page.evaluate(async () => {
        let n = 0;
        for (let i = 0; i < 66; i++)
          if ((await fetch(`data/bible/${i}.json`)).ok) n++;
        return n;
      }),
      66,
    );
    // Open these passages for the first time after disconnecting.
    await page.goto(base + "#b-7-2-v3-7");
    await page.getByRole("link", { name: "본문 연구", exact: true }).click();
    await page.getByRole("heading", { name: "룻기 2:3–7" }).waitFor();
    const original = page.locator('[data-research-slot="originalLanguage"]');
    await original.locator("summary").filter({ hasText: "라카트" }).click();
    await original.getByText("바텔라케트", { exact: false }).waitFor();
    await original.getByRole("link", { name: /Strong’s Hebrew Dictionary/ }).waitFor();
    await original.getByRole("link", { name: /Westminster Leningrad Codex/ }).waitFor();
    assert.equal(await original.getByText(/룻이 저녁까지/).count(), 0);
    const visuals = page.locator('[data-research-slot="resources"]');
    const images = visuals.getByRole("img");
    assert.equal(await images.count(), 4);
    assert.equal(await visuals.getByRole("link", { name: "CC BY-SA 3.0 Unported" }).count(), 2);
    for (const image of await images.all()) {
      await image.scrollIntoViewIfNeeded();
      assert.ok(await image.evaluate((picture) => picture.decode().then(() => picture.naturalWidth > 0)));
    }

    await page.goto(base + "#research-42-20-18-18");
    await page.getByRole("heading", { name: "요한복음 20:18" }).waitFor();
    await original.locator("summary").filter({ hasText: "호라오" }).click();
    await original.getByRole("link", { name: /SBL Edition/ }).waitFor();
    await visuals.getByText("이 구절에 연결된 시각 자료가 아직 없습니다.").waitFor();

    const commentary = page.locator(".verse-research__commentary");
    await commentary.getByRole("heading", { name: "제자들에게 전한 소식", exact: true }).waitFor();
    assert.equal(await commentary.locator(".verse-research__keyword").count(), 1);
    const johnSource = commentary.locator('[data-claim-id="42-20-report-to-disciples-f1"] details');
    await johnSource.locator("summary").click();
    const sblTerms = johnSource.getByRole("link", { name: /SBL Edition.+이용 조건/ });
    assert.match(await sblTerms.getAttribute("href"), /Faithlife\/SBLGNT\/.+\/README\.md#license$/);
    await page.goto(base + "#b-42-20-kw-rabboni");
    await page.getByRole("heading", { name: "이름을 부르시는 예수", exact: true }).waitFor();
    assert.equal(await page.getByText(/AI 초안/).count(), 0);
    assert.equal(await page.getByText("본문 관찰 · 검토 완료", { exact: true }).count(), 2);
    const keywordSource = page.locator('[data-claim-id="42-20-rabboni-f1"] .claim-sources');
    await keywordSource.locator("summary").click();
    await keywordSource.getByRole("link", { name: "성경전서 개역한글판 이용 조건", exact: true }).waitFor();
    await keywordSource.getByText("검토 기록 · Claude Code (CC) · 2026-12-11", { exact: true }).waitFor();

    await page.goto(base + "#research-7-3-9-9");
    await page.getByRole("heading", { name: "룻기 3:9", exact: true }).waitFor();
    await original.locator("summary").filter({ hasText: "카나프" }).click();
    await original.getByText("크나페카", { exact: false }).waitFor();
    await original.getByText(/^편집 검토 완료/).waitFor();
    await original.locator("summary").filter({ hasText: "가알" }).click();
    await original.getByText("편집 검토 대기", { exact: true }).waitFor();
    await page.goto(base + "#research-7-4-7-8");
    await page.getByRole("heading", { name: "룻기 4:7–8", exact: true }).waitFor();
    await original.locator("summary").filter({ hasText: "나알" }).click();
    assert.equal(await original.getByText("나알로", { exact: false }).count(), 2);
    await original.getByText(/^편집 검토 완료/).waitFor();
    await original.getByText(/^모든 것을 무르거나 교환하는 일을/).waitFor();

    for (const sample of [
      {
        route: "research-7-3-7-7",
        passage: "룻기 3:7",
        title: "타작마당에서 보아스의 덮개를 드는 룻",
        credit: /Jim Padgett.*Sweet Publishing.*Gospel Light.*1984/,
        alt: /덮개 끝에 손을 댄다\.$/,
        rights: "CC BY-SA 3.0 Unported",
        rightsUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
        size: [832, 600],
      },
      {
        route: "research-42-20-12-13",
        passage: "요한복음 20:12–13",
        title: "무덤에서 두 천사를 만난 막달라 마리아",
        credit: /James Tissot.*Brooklyn Museum.*00\.159\.333/,
        alt: /희고 긴 옷을 입은 두 천사/,
        rights: "Public Domain Mark 1.0 Universal",
        rightsUrl: "https://creativecommons.org/publicdomain/mark/1.0/",
        size: [620, 768],
      },
    ]) {
      await page.goto(base + "#" + sample.route);
      await page.getByRole("heading", { name: sample.passage, exact: true }).waitFor();
      await visuals.getByRole("heading", { name: sample.title, exact: true }).waitFor();
      await visuals.getByText(sample.credit).waitFor();
      await visuals.getByText(/^편집 검토 완료/).waitFor();
      assert.equal(await visuals.getByRole("link", { name: sample.rights }).getAttribute("href"), sample.rightsUrl);
      assert.match(await visuals.getByRole("link", { name: "이용 근거" }).getAttribute("href"), /^https:\/\/commons\.wikimedia\.org\//);
      const picture = visuals.getByRole("img", { name: sample.alt });
      await picture.scrollIntoViewIfNeeded();
      assert.deepEqual(await picture.evaluate(async (image) => {
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }), sample.size);
    }
    for (const [route, passage] of [
      ["research-7-3-6-6", "룻기 3:6"],
      ["research-7-3-8-8", "룻기 3:8"],
      ["research-42-20-11-11", "요한복음 20:11"],
    ]) {
      await page.goto(base + "#" + route);
      await page.getByRole("heading", { name: passage, exact: true }).waitFor();
      await visuals.getByText("이 구절에 연결된 시각 자료가 아직 없습니다.").waitFor();
    }
    await page.goto(base + "#research-42-20-14-14");
    await page.getByRole("heading", { name: "요한복음 20:14", exact: true }).waitFor();
    await visuals.getByRole("heading", { name: "막달라 마리아에게 나타난 예수", exact: true }).waitFor();
    await visuals.getByText(/^편집 검토 대기/).waitFor();
    assert.equal(await visuals.getByRole("img").count(), 1);

    await page.goto(base + "#research-7-3-7-9");
    await page.getByRole("heading", { name: "룻기 3:7–9", exact: true }).waitFor();
    await original.locator("summary").filter({ hasText: "카나프" }).click();
    await original.getByText("크나페카", { exact: false }).waitFor();
    await visuals.getByRole("heading", { name: "타작마당에서 보아스의 덮개를 드는 룻" }).waitFor();
    assert.equal(await visuals.getByRole("img").count(), 1);

    await page.goto(base + "#research-42-20-11-18");
    await page.getByRole("heading", { name: "요한복음 20:11–18", exact: true }).waitFor();
    await commentary.getByRole("heading", { name: "무덤 밖에서 우는 마리아" }).waitFor();
    assert.equal(await commentary.locator(".verse-research__keyword").count(), 3);
    assert.equal(await commentary.getByText("본문 관찰 · 검토 완료", { exact: true }).count(), 6);
    await commentary.getByText(/사람들이 내 주를 옮겨/).waitFor();
    await original.locator("summary").filter({ hasText: "랍오니" }).waitFor();
    await visuals.getByRole("heading", { name: "무덤에서 두 천사를 만난 막달라 마리아" }).waitFor();
    await visuals.getByRole("heading", { name: "막달라 마리아에게 나타난 예수" }).waitFor();
    assert.equal(await visuals.getByRole("img").count(), 2);

    await page.goto(base + "#research-7-1-3-3");
    await page.getByRole("heading", { name: "룻기 1:3" }).waitFor();
    await original.getByText("이 구절에 연결된 원어 자료가 아직 없습니다.").waitFor();
    await visuals.getByText("이 구절에 연결된 시각 자료가 아직 없습니다.").waitFor();
    assert.equal(await visuals.getByRole("img").count(), 0);
    await visuals.getByRole("link", { name: "시각 자료 갤러리" }).click();
    await page.getByRole("heading", { name: "시각 자료 갤러리" }).waitFor();
    await page.reload();
    const gallery = page.locator(".visual-gallery");
    await gallery.getByRole("heading", { name: "시각 자료 갤러리" }).waitFor();
    const filter = gallery.getByLabel("자료 유형");
    assert.equal(await filter.locator('option[value="temple"]').count(), 0);
    await filter.selectOption("plant");
    await gallery.getByRole("status").getByText("자료 1건").waitFor();
    const galleryImage = gallery.getByRole("img");
    await galleryImage.scrollIntoViewIfNeeded();
    await galleryImage.evaluate((image) => image.decode());
    assert.ok(await galleryImage.getAttribute("alt"));
    await gallery.getByRole("link", { name: "이용 근거" }).waitFor();
    await gallery.getByRole("link", { name: "룻기 2:17", exact: true }).click();
    await page.getByRole("heading", { name: "룻기 2:17", exact: true }).waitFor();
    assert.ok(
      requests
        .filter((u) => u.startsWith("http://127.0.0.1:8877"))
        .every((u) => u.includes(prefix)),
    );
    console.log(
      "Pages PASS: subpath, shell update, offline commentary, original language, images and sources, empty resources, migrated reading state and 66 cached books",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
