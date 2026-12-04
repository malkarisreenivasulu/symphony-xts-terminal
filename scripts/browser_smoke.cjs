/* Repeatable browser checks and real screenshots of the synthetic public demo. */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const base = process.env.TERMINAL_BASE_URL || "http://127.0.0.1:8792";
  const capture = process.argv.includes("--screenshots");
  const shots = path.join(__dirname, "../src/xts_terminal/web/shots");
  if (capture) fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE
      ? { executablePath: process.env.BROWSER_EXECUTABLE }
      : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1100 },
    deviceScaleFactor: 1,
  });
  const errors = [],
    remote = [],
    apiRequests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/")) apiRequests.push(r.url());
    if (!r.url().startsWith(base) && !r.url().startsWith("blob:"))
      remote.push(r.url());
  });
  async function go(section) {
    await page.goto(`${base}/#${section}`);
    await page.waitForFunction(
      (s) => document.querySelector("#page-title")?.textContent === s,
      {
        overview: "Overview",
        orders: "Order book",
        positions: "Positions",
        holdings: "Holdings",
        trades: "Trade book",
        funds: "Funds",
        profile: "Profile",
        charts: "Charts",
        watchlist: "Marketwatch",
      }[section],
    );
    await page.waitForTimeout(250);
  }
  async function shot(name) {
    if (capture) {
      await page.screenshot({
        path: path.join(shots, name + ".png"),
        fullPage: true,
      });
    }
  }
  await go("overview");
  await page.waitForFunction(
    () => document.querySelectorAll("canvas").length > 0,
  );
  assert.match(await page.locator("#mode-banner").innerText(), /synthetic/i);
  assert.match(await page.locator("#content").innerText(), /1,90,900.50/);
  await shot("overview");
  await go("orders");
  assert.equal(await page.locator("#table-region tbody tr").count(), 6);
  await shot("orders");
  await page.locator("[data-filter=filled]").click();
  assert.equal(await page.locator("#table-region tbody tr").count(), 4);
  await page.locator("[data-filter=open]").click();
  assert.equal(await page.locator("#table-region tbody tr").count(), 1);
  assert.match(await page.locator("#table-region").innerText(), /HDFCBANK/);
  await page.locator("[data-filter=all]").click();
  await page.locator("#table-query").fill("INFY");
  assert.equal(await page.locator("#table-region tbody tr").count(), 1);
  await page.locator("#table-query").fill("");
  await page.locator("[data-sort=quantity]").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export-csv").click(),
  ]);
  assert.match(download.suggestedFilename(), /synthetic/);
  const csv = fs.readFileSync(await download.path(), "utf8");
  assert.match(csv, /RELIANCE/);
  assert.equal(csv.split("\r\n").length, 7);
  const formula = await page.evaluate(() =>
    XTSTerminalUtils.csv([{ symbol: "=TEST()" }], [["symbol", "Symbol"]]),
  );
  assert.match(formula, /'=TEST/);
  await go("trades");
  assert.equal(await page.locator("#table-region tbody tr").count(), 4);
  await go("positions");
  assert.equal(await page.locator("#table-region tbody tr").count(), 4);
  await shot("positions");
  await go("holdings");
  assert.equal(await page.locator("#table-region tbody tr").count(), 5);
  await shot("holdings");
  await go("funds");
  assert.match(await page.locator("#content").innerText(), /1,90,900.50/);
  await shot("funds");
  await go("profile");
  assert.match(await page.locator("#content").innerText(), /Sample Investor/);
  assert.match(await page.locator("#content").innerText(), /redacted/);
  await go("watchlist");
  await page.locator('[data-remove="1:1660"]').click();
  assert.equal(await page.locator("#watch-count").innerText(), "7");
  await page.locator("#add-from-page").click();
  await page.locator("#instrument-search").fill("ITC");
  await page.locator("[data-add]").first().click();
  assert.equal(await page.locator("#watch-count").innerText(), "8");
  await go("charts");
  await page.waitForFunction(
    () => document.querySelectorAll("canvas").length >= 6,
  );
  await shot("charts");
  for (const interval of ["1m", "15m", "1d", "5m"]) {
    await page.locator(`[data-interval="${interval}"]`).click();
    await page.waitForTimeout(200);
  }
  await page.locator("#chart-type").selectOption("line");
  await page.locator(".settings summary").click();
  await page.locator("[name=ma_fast]").fill("10");
  await page.locator("#study-settings button").click();
  await page.waitForTimeout(200);
  await page.locator("#more-studies").click();
  await page.keyboard.press("Escape");
  await page.locator("#fit-chart").click();
  await page.locator("#auto-refresh").click();
  assert.match(
    await page.locator("#notice").innerText(),
    /fixed synthetic data/,
  );
  await go("charts");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await shot("mobile");
  await page.goto(`${base}/guide.html`);
  await page.waitForTimeout(300);
  assert.match(await page.title(), /Setup/);
  if (capture) {
    await page
      .locator("img")
      .evaluateAll((imgs) => imgs.forEach((i) => (i.loading = "eager")));
    await page.waitForFunction(() =>
      [...document.images].every((i) => i.complete && i.naturalWidth),
    );
  }
  assert.deepEqual(
    apiRequests,
    [],
    "Published demo must never call broker/backend APIs",
  );
  assert.deepEqual(remote, [], "No external assets or trackers");
  assert.deepEqual(errors, []);
  console.log(
    "Browser checks passed: all views, filters, sorting, CSV, watchlist add/remove, chart timeframes/settings, mobile, no API calls or external assets.",
  );
  const startup = await browser.newPage();
  const startupCalls = [];
  startup.on("request", (r) => {
    if (r.url().includes("/api/")) startupCalls.push(r.url());
  });
  await startup.route("**/runtime.js", (route) =>
    route.fulfill({
      status: 503,
      contentType: "text/plain",
      body: "Unavailable",
    }),
  );
  await startup.goto(base + "/");
  await startup.waitForFunction(() =>
    document.querySelector("#content").textContent.includes("Unable to start"),
  );
  assert.match(
    await startup.locator("#mode-banner").innerText(),
    /Startup error/,
  );
  assert.ok(
    !(await startup.locator("#content").innerText()).includes("1,90,900"),
  );
  assert.deepEqual(startupCalls, []);
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
