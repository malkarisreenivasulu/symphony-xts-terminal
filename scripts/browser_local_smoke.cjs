/* Local-mode regression with synthetic broker fixtures; never reads a real account. */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
require("../src/xts_terminal/web/studies.js");
(async () => {
  const base = process.env.TERMINAL_BASE_URL || "http://127.0.0.1:8792";
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE
      ? { executablePath: process.env.BROWSER_EXECUTABLE }
      : {}),
  });
  const page = await browser.newPage();
  const errors = [],
    requests = [];
  let manualEnabled = false,
    manualRequests = 0,
    quoteRequests = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  const bars = Array.from({ length: 100 }, (_, i) => ({
    time: 1796700000 + i * 300,
    open: 100 + i * 0.1,
    high: 101 + i * 0.1,
    low: 99 + i * 0.1,
    close: 100.5 + i * 0.1,
    volume: 1000,
  }));
  await page.route("**/runtime.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: 'window.XTS_MODE="local";',
    }),
  );
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    requests.push({ method: request.method(), path: url.pathname });
    let data;
    if (url.pathname === "/api/status")
      data = {
        read_only: true,
        interactive_configured: false,
        marketdata_configured: true,
        manual_orders_enabled: manualEnabled,
      };
    else if (url.pathname === "/api/search")
      data = {
        instruments: [
          {
            ExchangeSegment: "NSECM",
            ExchangeInstrumentId: "14977",
            DisplayName: "EXAMPLE",
            Description: "EXAMPLE-EQ",
          },
        ],
      };
    else if (url.pathname === "/api/quotes") {
      quoteRequests++;
      assert.deepEqual(request.postDataJSON(), [
        { exchangeSegment: 1, exchangeInstrumentID: 14977 },
      ]);
      data = {
        quotes: [
          {
            ExchangeSegment: "NSECM",
            ExchangeInstrumentID: 14977,
            LastTradedPrice: 275.1,
            PercentChange: 1.2,
          },
        ],
      };
    } else if (url.pathname === "/api/history") {
      assert.equal(url.searchParams.get("segment"), "1");
      assert.equal(url.searchParams.get("instrument"), "14977");
      data = { bars, warnings: ["Synthetic clock conversion test"] };
    } else if (url.pathname === "/api/analyze") {
      const payload = request.postDataJSON();
      data = XTSStudies.calculate(payload.bars, payload);
    } else if (url.pathname === "/api/manual-order") {
      assert.equal(manualEnabled, true);
      manualRequests++;
      const body = request.postDataJSON();
      assert.equal(body.confirmed, true);
      assert.equal(body.instrument_id, 14977);
      assert.equal(body.quantity, 1);
      assert.equal(body.product, "MIS");
      assert.equal(body.side, "BUY");
      assert.equal(request.headers()["x-xts-manual-order"], "confirmed");
      await new Promise((resolve) => setTimeout(resolve, 100));
      data = { order_id: "SYNTHETIC-ORDER", status: "ACKNOWLEDGED" };
    } else throw new Error("Unexpected API route: " + url.pathname);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        fetched_at: "2026-12-09T05:00:00Z",
        data,
      }),
    });
  });
  await page.goto(base + "/#watchlist");
  await page.locator("#add-instrument").click();
  await page.locator("#instrument-search").fill("EXAMPLE");
  await page.locator(".search-result").click();
  await page.waitForFunction(
    () => document.querySelector(".watch-price")?.textContent === "275.10",
  );
  assert.equal(await page.locator(".watch-row").count(), 1);
  await page.locator('[data-chart="1:14977"]').click();
  await page.waitForFunction(
    () => document.querySelectorAll("#price-chart canvas").length > 0,
  );
  await page
    .locator("#chart-warnings")
    .getByText("Synthetic clock conversion test", { exact: false })
    .waitFor();
  assert.equal(await page.locator("#notice").innerText(), "");
  assert.ok(requests.some((r) => r.path === "/api/history"));
  assert.ok(requests.some((r) => r.path === "/api/quotes"));
  assert.deepEqual(
    await page.evaluate(() =>
      XTSTerminalUtils.normalizeInstrument({
        exchangesegment: "nsecm",
        exchangeinstrumentid: "14977",
        tradingsymbol: "EXAMPLE",
      }),
    ),
    { symbol: "EXAMPLE", name: "", segment: 1, instrument: 14977 },
  );
  // Read-only mode offers a preview but cannot send the confirmation.
  await page.locator('[data-ticket="1:14977"][data-order-side="BUY"]').click();
  await page.locator("#review-order").click();
  assert.equal(await page.locator("#order-form").isVisible(), false);
  assert.equal(await page.locator("#confirm-order").isDisabled(), true);
  assert.equal(manualRequests, 0);
  await page.locator("#close-order").click();
  const beforeReload = quoteRequests;
  await page.reload();
  await page.waitForFunction(
    () => document.querySelector(".watch-price")?.textContent === "275.10",
  );
  assert.ok(
    quoteRequests > beforeReload,
    "Saved watchlists fetch LTP on startup",
  );
  const beforeRefresh = quoteRequests;
  await page.locator("#refresh").click();
  await page.waitForTimeout(300);
  assert.ok(quoteRequests > beforeRefresh, "Main Refresh fetches LTP");
  manualEnabled = true;
  await page.reload();
  await page.waitForFunction(
    () => document.querySelector(".watch-price")?.textContent === "275.10",
  );
  await page.locator('[data-ticket="1:14977"][data-order-side="BUY"]').click();
  await page.locator("#review-order").click();
  assert.equal(manualRequests, 0, "Review alone never sends an order");
  await page.locator("#confirm-order").evaluate((button) => {
    button.click();
    button.click();
  });
  await page.waitForFunction(() =>
    document
      .querySelector("#order-result")
      .textContent.includes("SYNTHETIC-ORDER"),
  );
  assert.equal(manualRequests, 1, "Double-click confirms once");
  assert.equal(await page.locator("#confirm-order").isDisabled(), true);
  await page.locator("#close-order").click();
  await page.locator(".watch-row").waitFor();
  assert.equal(await page.locator(".watch-row").count(), 1);
  assert.deepEqual(errors, []);
  assert.ok(
    requests.every(
      (r) =>
        r.method === "GET" ||
        ["/api/quotes", "/api/analyze", "/api/manual-order"].includes(r.path),
    ),
  );
  await browser.close();
  console.log(
    "Local-mode browser regression passed: symbols, startup/refresh LTP, charts, persistence and confirmed manual order with duplicate-click prevention; all APIs use synthetic fixtures.",
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
