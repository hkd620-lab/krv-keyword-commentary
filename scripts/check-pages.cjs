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
    await sources.getByText(/룻기 키워드 해설 전달본/).waitFor();
    assert.equal(
      await page.evaluate(async () => {
        let n = 0;
        for (let i = 0; i < 66; i++)
          if ((await fetch(`data/bible/${i}.json`)).ok) n++;
        return n;
      }),
      66,
    );
    assert.ok(
      requests
        .filter((u) => u.startsWith("http://127.0.0.1:8877"))
        .every((u) => u.includes(prefix)),
    );
    console.log(
      "Pages PASS: subpath, shell update, offline sources, migrated reading state and 66 cached books retained",
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
