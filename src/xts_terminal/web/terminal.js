"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    demo = window.XTS_MODE === "demo";
  const state = {
    page: "overview",
    watch: [],
    selected: null,
    cache: {},
    filter: "all",
    query: "",
    sort: null,
    descending: false,
    widget: null,
    plots: [],
    analysis: null,
    rawBars: [],
    revision: 0,
    busy: false,
    auto: false,
    timer: null,
    cycle: 0,
    flags: {},
    dayOrNet: "NetWise",
    orderBusy: false,
    orderTicket: null,
    actionTicket: null,
    actionKind: null,
    settings: {
      ma_type: "ema",
      ma_fast: 20,
      ma_slow: 50,
      adx_period: 14,
      adx_threshold: 25,
      rsi_period: 14,
      supertrend_period: 10,
      supertrend_multiplier: 3,
    },
  };
  const icons = {
    overview: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
    watchlist: "M3 17l5-5 4 3 8-10M3 21h18",
    orders: "M6 3h12v18H6zM9 7h6M9 11h6M9 15h4",
    trades: "M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4",
    positions: "M4 20V10m8 10V4m8 16v-7M1 21h22",
    holdings: "M4 8h16v12H4zM8 8V4h8v4M4 12h16M10 12v3h4v-3",
    funds: "M3 6h17v15H3zM3 6V3h14v3M15 12h6v5h-6z",
    profile: "M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 21v-3a7 7 0 0 1 14 0v3",
    charts: "M5 3v18m-3-13h6v8H2m10-15v20m-3-14h6v6H9m10-9v17m-3-12h6v6h-6",
    help: "M12 17v.1M9 8a3 3 0 1 1 4 3c-1 1-1 1-1 3M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  };
  const info = {
    overview: [
      "YOUR WORKSPACE, AT A GLANCE",
      "Overview",
      "A clear view of your positions, portfolio and account.",
    ],
    watchlist: [
      "FOLLOW WHAT MATTERS",
      "Marketwatch",
      "Your instruments, quotes and charts in one place.",
    ],
    orders: [
      "EVERY ORDER, IN VIEW",
      "Order book",
      "Review existing orders, their status and execution details.",
    ],
    trades: [
      "A RECORD OF YOUR EXECUTIONS",
      "Trade book",
      "Executed fills, quantities and prices reported by your broker.",
    ],
    positions: [
      "KNOW WHERE YOU STAND",
      "Positions",
      "Review day and net exposure. P&L is shown only when reported.",
    ],
    holdings: [
      "YOUR LONGER VIEW",
      "Holdings",
      "Inspect your securities, quantities and broker-reported prices.",
    ],
    funds: [
      "YOUR ACCOUNT, CLEARLY",
      "Funds",
      "Broker-reported balances and margin groups, kept separate.",
    ],
    profile: [
      "YOUR CONNECTION",
      "Profile",
      "Account information with common private identifiers redacted.",
    ],
    charts: [
      "PRICE. STRENGTH. CONFIRMATION.",
      "Charts",
      "Study price action with ADX, RSI, Supertrend, VWAP and moving averages.",
    ],
  };
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const fmt = (v, places = 2) =>
    v == null || !Number.isFinite(Number(v))
      ? "—"
      : Number(v).toLocaleString("en-IN", {
          minimumFractionDigits: places,
          maximumFractionDigits: places,
        });
  const money = (v) => (v == null ? "—" : `₹${fmt(v)}`);
  const sign = (v) => (v > 0 ? "positive" : v < 0 ? "negative" : "");
  const svg = (name) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name] || icons.help}"/></svg>`;
  const notice = (message) => {
    $("notice").textContent = message || "";
  };
  const key = (item) => `${item.segment}:${item.instrument}`;
  function segmentId(value) {
    return Number(
      { NSECM: 1, NSEFO: 2, NSECD: 3, BSECM: 11, BSEFO: 12, MCXFO: 51 }[
        String(value).toUpperCase()
      ] ?? value,
    );
  }
  function normalizeInstrument(row) {
    const fields = Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]),
    );
    return {
      symbol: String(
        fields.displayname ||
          fields.namewithseries ||
          fields.tradingsymbol ||
          fields.name ||
          fields.description ||
          fields.exchangeinstrumentid ||
          "",
      ),
      name: String(fields.description || fields.name || ""),
      segment: segmentId(fields.exchangesegment),
      instrument: Number(fields.exchangeinstrumentid),
    };
  }
  function validItem(item) {
    return (
      item &&
      typeof item.symbol === "string" &&
      item.symbol.length <= 100 &&
      [1, 2, 3, 4, 11, 12, 13, 21, 51].includes(Number(item.segment)) &&
      Number.isInteger(Number(item.instrument)) &&
      Number(item.instrument) > 0 &&
      Number(item.instrument) <= 2147483647
    );
  }
  function persist() {
    if (demo) return;
    try {
      localStorage.setItem(
        "xts-terminal:watch:v1",
        JSON.stringify(
          state.watch.map(({ symbol, name, segment, instrument }) => ({
            symbol,
            name,
            segment,
            instrument,
          })),
        ),
      );
    } catch {
      notice(
        "Watchlist changes are in memory; browser storage is unavailable.",
      );
    }
  }
  function readWatch() {
    if (demo) return XTSDemo.watch.map((x) => ({ ...x }));
    try {
      const rows = JSON.parse(
        localStorage.getItem("xts-terminal:watch:v1") || "[]",
      );
      return Array.isArray(rows) ? rows.filter(validItem).slice(0, 50) : [];
    } catch {
      return [];
    }
  }
  function stamp(value) {
    return demo
      ? "Synthetic demo · 04 Dec 2026"
      : value
        ? `Received ${new Date(value).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST`
        : "No account snapshot";
  }
  async function api(path, options = {}) {
    const { timeoutMs = 25000, ...fetchOptions } = options;
    const response = await fetch(`./api/${path}`, {
      ...fetchOptions,
      signal: AbortSignal.timeout(timeoutMs),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(
        "Local backend returned an invalid response. Check the terminal process.",
      );
    }
    if (!response.ok || !result.ok) {
      const error = new Error(result.message || "Unable to read broker data.");
      error.code = result.error;
      error.data = result.data;
      if (error.code === "RATE_LIMITED") stopAuto();
      throw error;
    }
    return result;
  }
  function nav() {
    const groups = [
      ["overview", "watchlist", "charts"],
      ["orders", "trades", "positions", "holdings"],
      ["funds", "profile"],
    ];
    $("nav-items").innerHTML = groups
      .map(
        (g, i) =>
          `${i ? `<div class="nav-section-label">${i === 1 ? "YOUR ACCOUNT" : "SETTINGS"}</div>` : ""}${g.map((page) => `<a href="#${page}" class="nav-item ${state.page === page ? "active" : ""}" ${state.page === page ? 'aria-current="page"' : ""}>${svg(page)}<span class="nav-text">${page === "orders" ? "Order book" : page === "trades" ? "Trade book" : info[page][1]}</span></a>`).join("")}`,
      )
      .join("");
    document.querySelector('[data-icon="help"]').innerHTML =
      svg("help") + '<span class="nav-text">Quick start</span>';
  }
  function spark(item) {
    if (!demo) return "";
    const values = Array.from(
      { length: 17 },
      (_, i) =>
        9 + 4 * Math.sin(i * 0.7 + item.instrument) + 2 * Math.cos(i * 1.8),
    );
    return `<svg class="watch-spark" viewBox="0 0 55 20" aria-hidden="true"><polyline points="${values.map((v, i) => `${i * 3.4},${v}`).join(" ")}" fill="none" stroke="${item.change >= 0 ? "#65b59c" : "#db8a99"}" stroke-width="1.25"/></svg>`;
  }
  function renderWatch() {
    const q = $("watch-search").value.toLowerCase();
    $("watch-count").textContent = state.watch.length;
    $("watch-list").innerHTML =
      state.watch
        .filter((w) => w.symbol.toLowerCase().includes(q))
        .map(
          (item) =>
            `<div class="watch-row ${state.selected && key(state.selected) === key(item) ? "selected" : ""}"><div class="watch-row-top"><button class="watch-symbol" data-chart="${esc(key(item))}">${esc(item.symbol)}</button><span class="watch-price ${sign(item.change)}">${fmt(item.price)}</span></div><div class="watch-row-bottom"><span>${item.segment === 51 ? "MCX" : item.segment === 2 ? "NFO" : "NSE"} <span>· ${esc(item.instrument)}</span></span><span style="display:flex;align-items:center">${spark(item)}<span class="${sign(item.change)}">${item.change == null ? "—" : `${item.change > 0 ? "+" : ""}${fmt(item.change)}%`}</span></span></div><div class="watch-order-actions"><button class="button" data-ticket="${esc(key(item))}" data-order-side="BUY">Buy</button><button class="button" data-ticket="${esc(key(item))}" data-order-side="SELL">Sell</button></div></div>`,
        )
        .join("") ||
      '<div class="empty"><strong>Your list starts here.</strong>Add an instrument from your broker’s contract master.</div>';
  }
  async function refreshWatch() {
    try {
      return await readWatchQuotes();
    } catch (error) {
      $("quote-stamp").textContent = "Quotes unavailable · " + error.message;
      throw error;
    }
  }
  async function readWatchQuotes() {
    if (demo) {
      $("quote-stamp").textContent = "Fixed synthetic snapshot";
      return;
    }
    if (!state.watch.length) return;
    const result = await api("quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        state.watch.map((w) => ({
          exchangeSegment: Number(w.segment),
          exchangeInstrumentID: Number(w.instrument),
        })),
      ),
    });
    for (const w of state.watch) {
      const q = result.data.quotes.find(
        (q) =>
          segmentId(q.ExchangeSegment) === Number(w.segment) &&
          Number(q.ExchangeInstrumentID ?? q.ExchangeInstrumentId) ===
            Number(w.instrument),
      );
      if (!q) {
        w.price = null;
        w.change = null;
        continue;
      }
      const t = q.Touchline || q;
      w.price =
        Number.isFinite(Number(t.LastTradedPrice)) &&
        t.LastTradedPrice != null &&
        t.LastTradedPrice !== ""
          ? Number(t.LastTradedPrice)
          : null;
      w.change =
        Number.isFinite(Number(t.PercentChange)) &&
        t.PercentChange != null &&
        t.PercentChange !== ""
          ? Number(t.PercentChange)
          : null;
    }
    $("quote-stamp").textContent =
      stamp(result.fetched_at) + " · freshness unverified";
    renderWatch();
  }
  function clearChart() {
    state.plots = [];
    state.widget?.destroy();
    state.widget = null;
    state.analysis = null;
    state.rawBars = [];
  }
  function empty(title, text) {
    return `<div class="empty"><strong>${esc(title)}</strong>${esc(text)}</div>`;
  }
  function setup() {
    return `<div class="setup-panel"><span class="eyebrow">YOUR LOCAL TERMINAL IS READY</span><h2>Connect your own XTS sessions.</h2><p>Run <code>python -m xts_terminal configure</code> in your terminal to save broker endpoints and existing sessions privately. Then refresh this page. Interactive data and marketdata use separate sessions.</p><a class="button primary" href="guide.html">Open step-by-step guide</a></div>`;
  }
  function kpi(label, value, note, cls = "", icon = "◫") {
    return `<div class="kpi"><div class="kpi-label">${esc(label)}<span class="tiny-icon">${icon}</span></div><div class="kpi-value ${cls}">${esc(value)}</div><div class="kpi-note">${esc(note)}</div></div>`;
  }
  function rowsOf(section) {
    return state.cache[section]?.ok && state.cache[section].view?.supported
      ? state.cache[section].view.rows
      : null;
  }
  function countOf(section) {
    const rows = rowsOf(section);
    return rows ? rows.length : null;
  }
  function total(rows, field) {
    return rows && rows.length && rows.every((r) => r[field] != null)
      ? rows.reduce((sum, r) => sum + r[field], 0)
      : null;
  }
  function holdingValue(rows) {
    return rows &&
      rows.length &&
      rows.every((r) => r.quantity != null && r.ltp != null)
      ? rows.reduce((s, r) => s + r.quantity * r.ltp, 0)
      : null;
  }
  function warningBlock(messages) {
    return messages?.length
      ? `<div class="inline-warnings">${messages.map(esc).join("<br>")}</div>`
      : "";
  }
  function rawDetails(result) {
    if (!result) return "";
    return `<details class="raw-details"><summary>Inspect sanitized broker response</summary><pre>${esc(JSON.stringify(result.data, null, 2))}</pre></details>`;
  }
  function overviewHTML() {
    const pos = rowsOf("positions"),
      hold = rowsOf("holdings"),
      fund = state.cache.funds?.view?.limits?.[0],
      pnl = total(pos, "pnl"),
      value = holdingValue(hold);
    const item = state.selected || state.watch[0];
    const palette = ["#6d65e8", "#82a0e8", "#61b4ad", "#b7a3e9", "#c1cbdc"];
    return `${!demo && !state.flags.interactive_configured ? setup() : ""}<div class="kpi-grid">${kpi("Available margin", money(fund?.available), fund?.group ? "First broker limit group" : "Not available", "")}${kpi("Reported position P&L", money(pnl), "Only broker-reported MTM is summed", sign(pnl))}${kpi("Holdings market value", money(value), hold ? `${hold.length} mapped securities` : "Prices or quantities unavailable")}${kpi("Open positions", pos ? String(pos.filter((p) => p.quantity !== 0).length) : "—", demo ? "Synthetic account" : "Mapped broker rows")}</div><div class="overview-grid"><div class="panel"><div class="panel-heading"><div class="instrument-heading"><div class="instrument-logo">${esc(item?.symbol?.slice(0, 1) || "X")}</div><div><strong>${esc(item?.symbol || "Select an instrument")}</strong><span>${demo ? "SYNTHETIC CANDLES" : "BROKER HISTORY"} · 5 MIN</span></div></div><div class="instrument-price"><strong>${fmt(item?.price)}</strong><span class="${sign(item?.change)}">${item?.change != null ? `${item.change > 0 ? "+" : ""}${fmt(item.change)}%` : "Quote unavailable"}</span></div></div><div class="mini-chart" id="overview-chart"></div><div class="chart-foot"><span>${demo ? "Synthetic price history · Not market data" : "Closed candles · Receipt time does not prove freshness"}</span><button class="text-link" data-open-chart>Open chart</button></div></div><div class="panel holdings-panel"><div class="panel-heading"><div><h2>Holdings allocation</h2><p>Mapped market value by security</p></div><a href="#holdings" class="text-link">View all</a></div><div class="holdings-allocation">${
      value && hold
        ? hold
            .slice(0, 5)
            .map((row, i) => {
              const percent = ((row.quantity * row.ltp) / value) * 100;
              return `<div class="allocation-row"><div class="allocation-top"><span>${esc(row.symbol)}</span><span>${fmt(percent, 1)}%</span></div><div class="allocation-track"><span style="width:${Math.min(100, Math.max(0, percent))}%;background:${palette[i]}"></span></div></div>`;
            })
            .join("")
        : empty(
            "Allocation unavailable",
            "Complete quantities and prices are required.",
          )
    }</div><div class="allocation-total"><span>Total mapped value</span><strong>${money(value)}</strong></div></div></div><div class="panel"><div class="panel-heading"><div><h2>Recent orders</h2><p>Review activity without switching to API responses</p></div><a href="#orders" class="text-link">View order book</a></div>${tableHTML("orders", (rowsOf("orders") || []).slice(0, 4), true)}</div>`;
  }
  const columns = {
    orders: [
      ["time", "Time"],
      ["symbol", "Instrument"],
      ["side", "Side"],
      ["quantity", "Qty."],
      ["price", "Price"],
      ["status", "Status"],
      ["product", "Product"],
    ],
    trades: [
      ["time", "Time"],
      ["symbol", "Instrument"],
      ["side", "Side"],
      ["quantity", "Fill qty."],
      ["price", "Fill price"],
      ["trade_id", "Fill ID"],
    ],
    positions: [
      ["symbol", "Instrument"],
      ["product", "Product"],
      ["quantity", "Net qty."],
      ["buy_average", "Buy avg."],
      ["sell_average", "Sell avg."],
      ["ltp", "Broker LTP"],
      ["pnl", "Reported MTM"],
    ],
    holdings: [
      ["symbol", "Instrument"],
      ["quantity", "Qty."],
      ["average", "Buy avg."],
      ["ltp", "Broker LTP"],
      ["isin", "ISIN"],
    ],
    watchlist: [
      ["symbol", "Instrument"],
      ["price", "Last price"],
      ["change", "Change %"],
      ["instrument", "XTS ID"],
      ["segment", "Segment"],
    ],
  };
  function modifiable(row) {
    const status = String(row.status || "")
      .toLowerCase()
      .replace(/[ _-]/g, "");
    return (
      row.order_id &&
      /^[0-9]{1,32}$/.test(String(row.order_id)) &&
      ["new", "open", "replaced", "partiallyfilled"].includes(status) &&
      String(row.type).toUpperCase() === "LIMIT" &&
      String(row.validity).toUpperCase() === "DAY" &&
      String(row.category).toUpperCase() === "NORMAL" &&
      ["MIS", "CNC", "NRML"].includes(String(row.product).toUpperCase()) &&
      Number.isInteger(row.quantity) &&
      Number.isInteger(row.filled) &&
      row.quantity > row.filled &&
      Number.isInteger(row.disclosed) &&
      row.disclosed >= 0 &&
      row.price > 0
    );
  }
  function orderSnapshot(row) {
    return {
      order_id: String(row.order_id),
      symbol: row.symbol,
      segment: Number(row.segment),
      instrument: Number(row.instrument),
      product: String(row.product).toUpperCase(),
      side: String(row.side).toUpperCase(),
      quantity: row.quantity,
      filled: row.filled,
      price: String(row.price),
      disclosed: row.disclosed,
    };
  }
  function rowCell(row, keyName) {
    const value = row[keyName];
    if (keyName === "modify")
      return modifiable(row)
        ? `<button class="button" data-modify="${esc(String(row.order_id))}">Modify</button>`
        : `<span class="muted">Unavailable</span>`;
    if (keyName === "symbol")
      return `${row.segment && row.instrument ? `<button class="symbol-link" data-item='${esc(JSON.stringify({ symbol: row.symbol, segment: Number(row.segment), instrument: Number(row.instrument) }))}'>${esc(value || "Unknown")}</button>` : `<strong>${esc(value || "Unknown")}</strong>`}<span class="exchange-note">${esc(row.product || { 1: "NSE", 2: "NFO", 11: "BSE", 51: "MCX" }[row.segment] || "")}</span>`;
    if (["side", "status", "product"].includes(keyName))
      return `<span class="tag ${String(value || "")
        .toLowerCase()
        .replace(/[^a-z]/g, "")}">${esc(value || "—")}</span>`;
    if (["quantity", "filled", "instrument", "segment"].includes(keyName))
      return esc(fmt(value, 0));
    if (
      [
        "price",
        "average",
        "ltp",
        "buy_average",
        "sell_average",
        "pnl",
        "realized",
        "change",
      ].includes(keyName)
    )
      return `<span class="${["pnl", "change"].includes(keyName) ? sign(value) : ""}">${value == null ? "—" : keyName === "change" ? fmt(value) + "%" : fmt(value)}</span>`;
    return esc(value ?? "—");
  }
  function tableHTML(section, rows, compact = false) {
    const cols =
      section === "orders" &&
      !compact &&
      state.flags.manual_orders_enabled &&
      !demo
        ? [...columns[section], ["modify", "Actions"]]
        : columns[section];
    return `<div class="table-wrap"><table><thead><tr>${cols.map(([k, title]) => `<th>${compact || k === "modify" ? esc(title) : `<button class="sort-button" data-sort="${k}" aria-label="Sort by ${esc(title)}">${esc(title)}</button>`}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${cols.map(([k]) => `<td>${rowCell(row, k)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length}">${empty("Nothing to display", state.query || state.filter !== "all" ? "No records match these filters." : "No mapped records available for this snapshot.")}</td></tr>`}</tbody></table></div>`;
  }
  function visibleRows() {
    let rows =
      state.page === "watchlist" ? state.watch : rowsOf(state.page) || [];
    rows = rows.filter(
      (row) =>
        !state.query ||
        String(row.symbol || "")
          .toLowerCase()
          .includes(state.query.toLowerCase()),
    );
    if (state.page === "orders" && state.filter !== "all") {
      rows = rows.filter((row) =>
        state.filter === "filled"
          ? String(row.status).toLowerCase() === "filled"
          : state.filter === "open"
            ? ![
                "filled",
                "complete",
                "cancelled",
                "canceled",
                "rejected",
                "expired",
              ].includes(String(row.status).toLowerCase())
            : String(row.status).toLowerCase() === "cancelled",
      );
    }
    if (state.sort) {
      rows = [...rows].sort((a, b) => {
        const x = a[state.sort],
          y = b[state.sort];
        if (x == null) return 1;
        if (y == null) return -1;
        const order =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y));
        return state.descending ? -order : order;
      });
    }
    return rows;
  }
  function updateTable() {
    const container = $("table-region");
    if (!container) return;
    const rows = visibleRows();
    container.innerHTML = tableHTML(state.page, rows);
    $("rows-count").textContent = `${rows.length} visible records`;
    document
      .querySelectorAll("[data-filter]")
      .forEach((button) =>
        button.classList.toggle(
          "active",
          button.dataset.filter === state.filter,
        ),
      );
  }
  function accountHTML(section) {
    const result = state.cache[section];
    if (!result?.ok)
      return `<div class="panel">${empty("Account data unavailable", result?.message || "Configure an Interactive session to read this account section.")}</div>`;
    const view = result.view;
    if (section === "funds") {
      return `<div class="funds-grid">${view.limits?.length ? view.limits.map((g) => `<div class="panel funds-group"><span class="eyebrow">BROKER LIMIT GROUP</span><h2>${esc(g.group || "Unlabelled group")}</h2><div class="funds-total"><span>Net margin available</span><strong>${money(g.available)}</strong></div><div class="funds-row"><span>Cash available</span><strong>${money(g.cash)}</strong></div><div class="funds-row"><span>Margin utilized</span><strong>${money(g.margin_used)}</strong></div><div class="funds-row"><span>Collateral</span><strong>${money(g.collateral)}</strong></div></div>`).join("") : `<div class="panel">${empty("Balance groups unavailable", "Inspect the raw broker response for unsupported fields.")}</div>`}<div class="panel"><div class="panel-heading"><h2>A clear distinction</h2></div><div style="padding:0 23px 23px"><p class="muted">Available margin, cash and collateral are separate broker-reported values. Limit groups can overlap and are never added together.</p><p class="muted">This page reads existing balances. It does not transfer funds or modify your account.</p></div></div></div>${warningBlock(view.warnings)}${rawDetails(result)}`;
    }
    if (section === "profile") {
      return `<div class="panel"><div class="profile-hero"><div class="profile-avatar">${demo ? "SI" : "XT"}</div><div><h2>${demo ? "Sample Investor" : "Your XTS account"}</h2><p>${demo ? "Synthetic profile · No broker connection" : "Private local session · Common identifiers redacted"}</p></div></div><div class="profile-fields">${view.rows.map((row) => `<div class="profile-field"><span>${esc(row.field)}</span><strong>${esc(row.value ?? "—")}</strong></div>`).join("")}</div>${warningBlock(view.warnings)}</div>${rawDetails(result)}`;
    }
    const rows = view.rows || [],
      pnl = total(rows, "pnl");
    let stats = "";
    if (section === "positions")
      stats = `<div class="kpi-grid">${kpi("Mapped positions", view.supported ? String(rows.length) : "—", "Broker snapshot")}${kpi("Reported MTM", money(pnl), "Not recalculated from guessed multipliers", sign(pnl))}${kpi("Product types", String(new Set(rows.map((r) => r.product).filter(Boolean)).size), "As returned by the broker")}${kpi("Reported realized P&L", money(total(rows, "realized")), "Charges may be excluded")}</div>`;
    if (section === "holdings")
      stats = `<div class="kpi-grid">${kpi("Mapped holdings", view.supported ? String(rows.length) : "—", "RMS holdings mapped by instrument")}${kpi("Mapped market value", money(holdingValue(rows)), "Requires all quantities and broker LTPs")}${kpi("Quote coverage", `${rows.filter((r) => r.ltp != null).length} / ${rows.length}`, "Missing prices remain unknown")}${kpi("Execution boundary", "Read-only", "No buy, sell or transfer actions")}</div>`;
    return `${stats}<div class="panel"><div class="panel-heading"><h2>${esc(info[section][1])} <span class="muted">(${view.supported ? rows.length : "unmapped"})</span></h2>${section === "positions" ? '<div style="display:flex;gap:10px"><select id="day-net" aria-label="Positions view"><option value="NetWise">Net positions</option><option value="DayWise">Day positions</option></select><button class="button primary" id="exit-all-positions">Exit all positions</button></div>' : '<span class="muted">Broker-reported snapshot</span>'}</div><div class="table-controls"><div class="segmented">${section === "orders" ? ["all", "filled", "open", "cancelled"].map((k) => `<button data-filter="${k}" class="${state.filter === k ? "active" : ""}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("") : '<span style="padding:7px 10px;font-size:12px;color:#9da3b4">Read-only records</span>'}</div><div class="table-tools"><input id="table-query" placeholder="Search instrument…" aria-label="Search records"><button class="button" id="export-csv">Export CSV</button></div></div><div id="table-region">${tableHTML(section, rows)}</div><div class="table-footer"><span id="rows-count">${rows.length} visible records</span><span>${demo ? "Synthetic example" : "Snapshot values · Missing fields shown as —"}</span></div>${warningBlock(view.warnings)}</div>${rawDetails(result)}`;
  }
  function watchPage() {
    return `<div class="panel"><div class="panel-heading"><div><h2>My watchlist</h2><p>Select an instrument to open its chart</p></div><button class="button primary" id="add-from-page">Add instrument</button></div><div id="table-region">${tableHTML("watchlist", state.watch)}</div><div class="table-footer"><span id="rows-count">${state.watch.length} watched instruments</span><span>${demo ? "Synthetic quotes" : "Snapshots · Receipt time does not prove freshness"}</span></div></div><div class="panel" style="padding:19px;margin-top:18px"><h2>Manage your list</h2><p class="muted">Only instrument names and IDs are saved in this browser. Account responses and credentials are not stored here.</p>${state.watch.map((w) => `<button class="button" data-remove="${esc(key(w))}" style="margin:4px">Remove ${esc(w.symbol)}</button>`).join("")}</div>`;
  }
  function chartHTML() {
    const item = state.selected || state.watch[0];
    return `<div class="trend-layout"><div class="panel"><div class="panel-heading"><div class="instrument-heading"><div class="instrument-logo">${esc(item?.symbol?.[0] || "X")}</div><div><strong>${esc(item?.symbol || "Choose an instrument")}</strong><span>${item ? `SEGMENT ${esc(item.segment)} · ID ${esc(item.instrument)}` : "Add an instrument to marketwatch first"}</span></div></div><span class="read-only">Closed candles</span></div><div class="chart-toolbar"><div class="segmented" id="intervals">${["1m", "5m", "15m", "1d"].map((v) => `<button data-interval="${v}" class="${(state.interval || "5m") === v ? "active" : ""}">${v}</button>`).join("")}</div><select id="chart-type" aria-label="Chart type"><option value="candlestick">Candles</option><option value="line">Line</option><option value="area">Area</option></select><span class="spacer"></span><button class="button" id="more-studies">Studies</button><button class="button" id="fit-chart">Fit</button><button class="button" id="export-candles">Export</button></div><div id="price-chart" class="chart-large"></div><div class="study-legend"><span style="--color:#6b74dd">Moving averages</span><span style="--color:#ac7acb">Supertrend</span><span style="--color:#49aba5">VWAP</span><span style="--color:#d9a359">RSI</span><span style="--color:#668fcd">ADX / DMI</span></div><details class="settings"><summary>Study parameters</summary><form id="study-settings">${[
      ["ma_fast", "Fast MA"],
      ["ma_slow", "Slow MA"],
      ["rsi_period", "RSI"],
      ["adx_period", "ADX"],
      ["adx_threshold", "ADX strength"],
      ["supertrend_period", "ATR period"],
      ["supertrend_multiplier", "ST multiplier"],
    ]
      .map(
        ([k, title]) =>
          `<label>${title}<input name="${k}" value="${state.settings[k]}" type="number" min="${k === "supertrend_multiplier" ? ".5" : k === "adx_threshold" ? "10" : k === "ma_slow" ? "3" : "2"}" max="${k === "supertrend_multiplier" ? "10" : k === "adx_threshold" ? "60" : k === "ma_slow" ? "500" : k === "ma_fast" ? "200" : "100"}" step="${k === "supertrend_multiplier" || k === "adx_threshold" ? ".5" : "1"}" required></label>`,
      )
      .join(
        "",
      )}<label>MA type<select name="ma_type"><option value="ema">EMA</option><option value="sma" ${state.settings.ma_type === "sma" ? "selected" : ""}>SMA</option></select></label><button class="button primary" type="submit">Apply</button></form></details></div><aside class="panel trend-side" id="trend-panel"><div><span class="eyebrow">TREND CONTEXT</span><div class="trend-label">Awaiting data</div><p class="muted">Strength, direction and agreement. No predictions or orders.</p></div></aside></div><div id="chart-warnings" style="margin-top:16px"></div>`;
  }
  async function chartWidget(
    container,
    bars,
    analysis,
    mini = false,
    fit = true,
  ) {
    if (!$(container)) return;
    const revision = state.revision;
    if (!state.widget) {
      state.widget = OpenAlgoCharts.widget.createWidget("#" + container, {
        theme: "light",
        timezone: "Asia/Kolkata",
        symbol: state.selected?.symbol || "XTS",
        exchange: "XTS",
        interval: state.interval || "5m",
        topbar: false,
        rail: !mini,
        bottombar: !mini,
        statusline: false,
        panels: false,
        branding: false,
      });
      await state.widget.ready;
    }
    if (revision !== state.revision) return;
    state.plots.forEach((p) => p.remove());
    state.plots = [];
    state.widget.series.applyOptions({
      upColor: "#3aab95",
      downColor: "#dc8793",
      borderUpColor: "#3aab95",
      borderDownColor: "#dc8793",
      wickUpColor: "#3aab95",
      wickDownColor: "#dc8793",
    });
    state.widget.series.setData(bars, { confirmation: "confirmed" });
    if (analysis && !mini) {
      const line = (k, color, pane = 0) => {
        if (!analysis.series[k]?.some((v) => v != null)) return;
        const plot = state.widget.chart.addSeries("line", {
          paneIndex: pane,
          style: {
            title: k,
            color,
            lineWidth: 1.6,
            priceLineVisible: false,
            lastValueVisible: false,
          },
        });
        plot.setData(
          bars.map((b, i) =>
            analysis.series[k][i] == null
              ? { time: b.time }
              : { time: b.time, value: analysis.series[k][i] },
          ),
        );
        state.plots.push(plot);
      };
      line("ma_fast", "#6b74dd");
      line("ma_slow", "#d9a359");
      line("supertrend", "#ac7acb");
      line("vwap", "#49aba5");
      line("rsi", "#d9a359", 1);
      line("adx", "#668fcd", 2);
      line("di_plus", "#58ad93", 2);
      line("di_minus", "#dc8793", 2);
      state.widget.chart.setPaneWeight(0, 6);
      for (let i = 1; i < state.widget.chart.panes().length; i++)
        state.widget.chart.setPaneWeight(i, 1.5);
    }
    if (fit) state.widget.chart.fitContent();
  }
  function trendHTML(a) {
    return `<div><span class="eyebrow">TREND CONTEXT</span><div class="trend-label ${a.trend.state === "bullish" ? "positive" : a.trend.state === "bearish" ? "negative" : ""}">${esc(a.trend.state.replaceAll("_", " "))}</div>${Object.entries(
      a.trend.checks || {},
    )
      .map(
        ([k, v]) =>
          `<div class="trend-check"><span>${esc(k.toUpperCase())}</span><span class="${v === "bullish" ? "positive" : v === "bearish" ? "negative" : ""}">${esc(v)}</span></div>`,
      )
      .join("")}</div><dl class="trend-values">${Object.entries(a.latest || {})
      .filter(([k]) => k !== "supertrend_direction")
      .map(
        ([k, v]) =>
          `<dt>${esc(k.replaceAll("_", " ").toUpperCase())}</dt><dd>${fmt(v)}</dd>`,
      )
      .join("")}</dl>`;
  }
  async function loadChart(mini = false, fit = true) {
    const revision = state.revision,
      item = state.selected || state.watch[0];
    if (!item) {
      const el = $(mini ? "overview-chart" : "price-chart");
      if (el)
        el.innerHTML = empty(
          "A chart starts with an instrument",
          "Add a current instrument from marketwatch.",
        );
      return;
    }
    const interval = mini ? "5m" : state.interval || "5m";
    let analysis, bars;
    if (demo) {
      bars = XTSDemo.bars(item.instrument, interval);
      analysis = XTSStudies.calculate(bars, { ...state.settings, interval });
    } else {
      if (!state.flags.marketdata_configured) {
        $(mini ? "overview-chart" : "price-chart").innerHTML = empty(
          "Marketdata session needed",
          "Configure your own marketdata endpoint and existing token.",
        );
        return;
      }
      const result = await api(
        `history?segment=${item.segment}&instrument=${item.instrument}&interval=${interval}&days=20`,
      );
      if (revision !== state.revision) return;
      bars = result.data.bars;
      if (!bars.length) {
        $(mini ? "overview-chart" : "price-chart").innerHTML = empty(
          "No broker history returned",
          "Check the instrument, timeframe, entitlement and date coverage.",
        );
        return;
      }
      const calculated = await api("analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bars, interval, ...state.settings }),
      });
      analysis = calculated.data;
      analysis.warnings = [
        ...new Set([
          ...(result.data.warnings || []),
          ...(analysis.warnings || []),
        ]),
      ];
      bars = analysis.bars;
    }
    $("snapshot-label").textContent = demo
      ? "Synthetic session · Not market data"
      : stamp(new Date().toISOString());
    if (revision !== state.revision) return;
    state.rawBars = bars;
    state.analysis = analysis;
    await chartWidget(
      mini ? "overview-chart" : "price-chart",
      bars,
      analysis,
      mini,
      fit,
    );
    if (!mini && $("trend-panel")) {
      $("trend-panel").innerHTML = trendHTML(analysis);
      $("chart-warnings").innerHTML = warningBlock(analysis.warnings);
    }
  }
  async function loadPage(force = false, dayOrNet = state.dayOrNet) {
    const page = state.page,
      revision = state.revision;
    notice("");
    $("refresh").disabled = true;
    try {
      if (page === "overview") {
        if (demo) {
          for (const s of ["positions", "holdings", "funds", "orders"])
            state.cache[s] = XTSDemo.account(s);
        } else if (
          state.flags.interactive_configured &&
          (force || !state.cache.positions)
        ) {
          const result = await api("overview");
          Object.assign(state.cache, result.sections);
          const errors = Object.entries(result.sections).filter(
            ([, v]) => !v.ok,
          );
          if (errors.length)
            notice(errors.map(([s, v]) => `${s}: ${v.message}`).join(" "));
        }
        if (revision !== state.revision) return;
        $("content").innerHTML = overviewHTML();
        await loadChart(true);
      } else if (page === "watchlist") {
        $("content").innerHTML = watchPage();
      } else if (page === "charts") {
        $("content").innerHTML = chartHTML();
        await loadChart(false);
      } else {
        if (demo) state.cache[page] = XTSDemo.account(page);
        else if (
          state.flags.interactive_configured &&
          (force || !state.cache[page])
        )
          state.cache[page] = await api(
            `account/${page}?day_or_net=${dayOrNet}`,
          );
        if (revision !== state.revision) return;
        $("content").innerHTML = accountHTML(page);
        if ($("day-net")) $("day-net").value = dayOrNet;
      }
      if (revision !== state.revision) return;
      const source =
        page === "overview" ? state.cache.positions : state.cache[page];
      if (source) $("snapshot-label").textContent = stamp(source.fetched_at);
      bindContent();
    } catch (error) {
      if (revision !== state.revision) return;
      notice(
        `${error.message} Previously displayed values, if any, are retained snapshots.`,
      );
      if (!$("content").innerHTML)
        $("content").innerHTML =
          `<div class="panel">${empty("Unable to load this view", error.message)}</div>`;
    } finally {
      $("refresh").disabled = false;
    }
  }
  async function navigate() {
    const page = location.hash.slice(1) || "overview";
    if (!info[page]) {
      location.hash = "overview";
      return;
    }
    state.revision++;
    clearChart();
    state.page = page;
    state.query = "";
    state.filter = "all";
    state.sort = null;
    const [eyebrow, title, description] = info[page];
    $("page-eyebrow").textContent = eyebrow;
    $("page-title").textContent = title;
    $("page-description").textContent = description;
    $("content").innerHTML = "";
    nav();
    await loadPage();
  }
  function csv(rows, cols) {
    return [
      cols.map(([, title]) => title),
      ...rows.map((row) => cols.map(([k]) => row[k] ?? "")),
    ]
      .map((row) =>
        row
          .map((value) => {
            let s = String(value);
            if (typeof value === "string" && /^[\s]*[=+@-]/.test(s))
              s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n");
  }
  function downloadCSV(name, rows, cols) {
    const blob = new Blob([csv(rows, cols)], {
        type: "text/csv;charset=utf-8",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function bindContent() {
    if ($("exit-all-positions")) {
      $("exit-all-positions").disabled =
        demo || !state.flags.manual_orders_enabled;
      $("exit-all-positions").onclick = openExitAll;
    }
    if ($("table-query"))
      $("table-query").oninput = (event) => {
        state.query = event.target.value;
        updateTable();
      };
    if ($("export-csv"))
      $("export-csv").onclick = () =>
        downloadCSV(
          `xts-${state.page}${demo ? "-synthetic" : ""}.csv`,
          visibleRows(),
          columns[state.page],
        );
    if ($("day-net"))
      $("day-net").onchange = (event) => {
        state.dayOrNet = event.target.value;
        loadPage(true, state.dayOrNet);
      };
    if ($("add-from-page")) $("add-from-page").onclick = openSearch;
    if ($("chart-type"))
      $("chart-type").onchange = (event) =>
        state.widget?.setChartType(event.target.value);
    if ($("more-studies"))
      $("more-studies").onclick = () => state.widget?.openIndicatorPicker();
    if ($("fit-chart"))
      $("fit-chart").onclick = () => state.widget?.chart.fitContent();
    if ($("export-candles"))
      $("export-candles").onclick = () =>
        downloadCSV(
          `xts-candles${demo ? "-synthetic" : ""}.csv`,
          state.rawBars,
          ["time", "open", "high", "low", "close", "volume"].map((k) => [k, k]),
        );
    if ($("study-settings"))
      $("study-settings").onsubmit = async (event) => {
        event.preventDefault();
        const settings = Object.fromEntries(
          [...new FormData(event.target)].map(([k, v]) => [
            k,
            k === "ma_type" ? v : Number(v),
          ]),
        );
        if (settings.ma_fast >= settings.ma_slow) {
          notice("Fast MA must be shorter than slow MA.");
          return;
        }
        state.settings = settings;
        try {
          await loadChart(false, false);
        } catch (error) {
          notice(error.message);
        }
      };
  }
  function choose(item) {
    if (!validItem(item)) return;
    state.selected = {
      ...item,
      segment: Number(item.segment),
      instrument: Number(item.instrument),
    };
    renderWatch();
    if (state.page === "charts") {
      state.revision++;
      clearChart();
      loadPage();
    } else location.hash = "charts";
  }
  function openSearch() {
    $("instrument-dialog").showModal();
    $("instrument-search").value = "";
    $("search-results").innerHTML =
      '<p class="muted">Type at least two characters to search.</p>';
    $("instrument-search").focus();
  }
  let searchTimer,
    searchRevision = 0;
  async function search() {
    const query = $("instrument-search").value.trim(),
      revision = ++searchRevision;
    if (query.length < 2) {
      $("search-results").innerHTML = "";
      return;
    }
    try {
      let items;
      if (demo)
        items = XTSDemo.watch.filter((i) =>
          (i.symbol + " " + i.name).toLowerCase().includes(query.toLowerCase()),
        );
      else {
        const result = await api(`search?q=${encodeURIComponent(query)}`);
        items = result.data.instruments
          .map(normalizeInstrument)
          .filter(validItem);
      }
      if (revision !== searchRevision) return;
      $("search-results").innerHTML =
        items
          .map(
            (item) =>
              `<button class="search-result" data-add='${esc(JSON.stringify(item))}'><span><strong>${esc(item.symbol)}</strong><small>${esc(item.name || "")} · Segment ${item.segment} · ID ${item.instrument}</small></span><span>+</span></button>`,
          )
          .join("") ||
        '<p class="muted">No matching instruments. Verify your broker master and segment.</p>';
    } catch (error) {
      $("search-results").textContent = error.message;
    }
  }
  async function add(item) {
    if (!validItem(item)) return;
    if (state.watch.some((w) => key(w) === key(item))) {
      notice("This instrument is already in your watchlist.");
      return;
    }
    if (state.watch.length >= 50) {
      notice("Watchlist limit is 50 instruments.");
      return;
    }
    state.watch.push(item);
    persist();
    renderWatch();
    $("instrument-dialog").close();
    try {
      await refreshWatch();
      await loadPage(true);
    } catch (error) {
      notice(error.message);
    }
  }
  function stopAuto() {
    clearTimeout(state.timer);
    state.auto = false;
    if ($("auto-refresh")) $("auto-refresh").textContent = "Auto refresh off";
  }
  async function autoTick() {
    if (!state.auto) return;
    if (!document.hidden && !state.busy) {
      state.busy = true;
      try {
        await refreshWatch();
        if (state.cycle++ % 6 === 0) {
          if (state.page === "charts") await loadChart(false, false);
          else if (state.page !== "watchlist") await loadPage(true);
        }
      } catch (error) {
        notice(`${error.message} Values remain snapshots until refreshed.`);
      } finally {
        state.busy = false;
      }
    }
    if (state.auto) state.timer = setTimeout(autoTick, 5000);
  }
  async function refreshStatus() {
    if (demo) return;
    const result = await api("status");
    state.flags = result.data;
    if ($("workspace-mode"))
      $("workspace-mode").textContent = state.flags.manual_orders_enabled
        ? "Manual orders enabled"
        : "Read-only workspace";
    $("header-source").textContent =
      state.flags.interactive_configured || state.flags.marketdata_configured
        ? "Local sessions configured"
        : "Configure local sessions";
  }
  function openTicket(reference, side = "BUY") {
    if (state.orderBusy) {
      notice("An order request is pending. Wait and check the order book.");
      return;
    }
    if (!state.watch.length) {
      openSearch();
      notice("Add an instrument before opening an order ticket.");
      return;
    }
    state.orderTicket = null;
    $("order-form").hidden = false;
    $("order-review").hidden = true;
    $("order-result").textContent = "";
    $("edit-order").disabled = false;
    $("close-order").disabled = false;
    $("order-book-link").hidden = true;
    $("order-instrument").innerHTML = state.watch
      .map(
        (w) =>
          `<option value="${esc(key(w))}">${esc(w.symbol)} · ${w.segment} / ${w.instrument}</option>`,
      )
      .join("");
    $("order-instrument").value =
      reference || key(state.selected || state.watch[0]);
    $("order-side").value = side;
    $("order-quantity").value = "1";
    $("order-mode").textContent = demo
      ? "Synthetic preview only. Demo never submits orders."
      : state.flags.manual_orders_enabled
        ? `Configured account ${state.flags.manual_order_account || "(private configuration)"}. Confirmation sends one broker request.`
        : "Preview only. Restart locally with --enable-manual-orders to enable submission.";
    $("confirm-order").disabled = demo || !state.flags.manual_orders_enabled;
    updateTicketQuote(true);
    $("order-dialog").showModal();
  }
  function updateTicketQuote(usePrice = false) {
    const item = state.watch.find(
      (w) => key(w) === $("order-instrument").value,
    );
    const valid = item && Number.isFinite(item.price) && item.price > 0;
    $("order-quote").textContent = valid
      ? `Displayed snapshot LTP ₹${fmt(item.price)} · ${$("quote-stamp").textContent}`
      : "LTP unavailable. Refresh quotes or enter a verified limit price.";
    if (usePrice) $("order-price").value = valid ? String(item.price) : "";
  }
  function bindOrderTicket() {
    $("close-order").onclick = () => {
      if (!state.orderBusy) $("order-dialog").close();
    };
    $("order-dialog").addEventListener("cancel", (e) => {
      if (state.orderBusy) e.preventDefault();
    });
    $("order-instrument").onchange = () => updateTicketQuote(true);
    $("order-use-ltp").onclick = () => updateTicketQuote(true);
    $("edit-order").onclick = () => {
      state.orderTicket = null;
      $("order-form").hidden = false;
      $("order-review").hidden = true;
    };
    $("order-book-link").onclick = () => {
      $("order-dialog").close();
      location.hash = "orders";
      loadPage(true);
    };
    $("order-form").onsubmit = (e) => {
      e.preventDefault();
      if (state.orderBusy || state.orderTicket) return;
      const item = state.watch.find(
          (w) => key(w) === $("order-instrument").value,
        ),
        qty = Number($("order-quantity").value),
        price = Number($("order-price").value);
      if (
        !validItem(item) ||
        !Number.isInteger(qty) ||
        qty < 1 ||
        qty > 10000 ||
        !Number.isFinite(price) ||
        price <= 0 ||
        qty * price > 1000000
      ) {
        $("order-result").textContent =
          "Use a valid instrument, positive whole units and price; maximum 10,000 units / ₹10,00,000.";
        return;
      }
      state.orderTicket = {
        request_id: crypto.randomUUID(),
        confirmed: true,
        symbol: item.symbol,
        exchange_segment: Number(item.segment),
        instrument_id: Number(item.instrument),
        side: $("order-side").value,
        product: $("order-product").value,
        quantity: qty,
        limit_price: String(price),
      };
      const t = state.orderTicket;
      $("order-summary").textContent =
        `${state.flags.manual_order_account || "Configured account"}\n${t.side} ${t.quantity} units of ${t.symbol}\nSegment ${t.exchange_segment} · Instrument ${t.instrument_id}\n${t.product} · LIMIT DAY · ₹${fmt(price)} per unit\nLimit value ₹${fmt(qty * price)}\nNo automatic protective exit attached.\nConfirm only if these exact details are correct.`;
      $("order-form").hidden = true;
      $("order-review").hidden = false;
    };
    $("confirm-order").onclick = async () => {
      if (
        demo ||
        !state.flags.manual_orders_enabled ||
        !state.orderTicket ||
        state.orderBusy
      )
        return;
      state.orderBusy = true;
      $("confirm-order").disabled = true;
      $("edit-order").disabled = true;
      $("close-order").disabled = true;
      $("order-result").textContent = "Submitting once…";
      try {
        const result = await api("manual-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-XTS-Manual-Order": "confirmed",
          },
          body: JSON.stringify(state.orderTicket),
        });
        $("order-result").textContent =
          `Acknowledged: ${result.data.order_id}. Check order book for rejection, pending status or fills.`;
        delete state.cache.orders;
      } catch (error) {
        $("order-result").textContent =
          error.message +
          " Check the broker order book before any new submission.";
      } finally {
        state.orderBusy = false;
        $("close-order").disabled = false;
        $("order-book-link").hidden = false;
      }
    };
  }
  function resetAction(title) {
    state.actionTicket = null;
    $("action-title").textContent = title;
    $("action-context").textContent =
      `Configured account ${state.flags.manual_order_account || "(private configuration)"}`;
    $("modify-form").hidden = true;
    $("action-review").hidden = true;
    $("action-result").textContent = "";
    $("action-refresh").hidden = true;
    $("confirm-action").disabled = false;
    $("close-action").disabled = false;
  }
  async function openModify(orderId) {
    if (state.orderBusy || demo || !state.flags.manual_orders_enabled) return;
    state.orderBusy = true;
    try {
      const result = await api("account/orders");
      state.cache.orders = result;
      const row = rowsOf("orders").find(
        (r) => String(r.order_id) === String(orderId),
      );
      if (!row || !modifiable(row))
        throw new Error(
          "Order is no longer an eligible open normal LIMIT DAY order. Refresh the order book.",
        );
      resetAction("Modify open order");
      state.actionKind = "modify";
      state.modifyExpected = orderSnapshot(row);
      $("action-context").textContent +=
        ` · ${row.symbol} · ${row.side} ${row.product} · Order ${row.order_id} · Filled ${row.filled}`;
      $("modify-quantity").value = String(row.quantity);
      $("modify-price").value = String(row.price);
      $("modify-form").hidden = false;
      $("action-dialog").showModal();
    } catch (error) {
      notice(error.message);
    } finally {
      state.orderBusy = false;
    }
  }
  async function openExitAll() {
    if (state.orderBusy || demo || !state.flags.manual_orders_enabled) return;
    state.orderBusy = true;
    try {
      const result = await api("manual-order/exit-all");
      resetAction("Exit all net positions");
      state.actionKind = "exit-all";
      const positions = result.data.positions;
      if (!positions.length) {
        $("action-result").textContent = "No open net positions to exit.";
      } else {
        state.actionTicket = {
          request_id: crypto.randomUUID(),
          confirmed: true,
          positions,
        };
        $("action-summary").textContent =
          positions
            .map(
              (p) =>
                `${p.symbol} · ${p.product} · ${p.segment}/${p.instrument} · Net ${p.quantity} units → exit ${Math.abs(p.quantity)} units`,
            )
            .join("\n") +
          "\n\nAll reviewed Net positions, regardless of the current page filter. Broker-native square-off; prices/fills are not guaranteed. Pending orders are not automatically cancelled. The batch stops on uncertainty; earlier requests may already be active. Avoid other trading while exiting.";
        $("confirm-action").textContent =
          `Confirm exit of ${positions.length} positions`;
        $("action-review").hidden = false;
      }
      $("action-dialog").showModal();
    } catch (error) {
      notice(error.message);
    } finally {
      state.orderBusy = false;
    }
  }
  function bindActions() {
    $("close-action").onclick = () => {
      if (!state.orderBusy) $("action-dialog").close();
    };
    $("action-dialog").addEventListener("cancel", (e) => {
      if (state.orderBusy) e.preventDefault();
    });
    $("modify-form").onsubmit = (e) => {
      e.preventDefault();
      if (state.orderBusy) return;
      const quantity = Number($("modify-quantity").value),
        price = Number($("modify-price").value),
        old = state.modifyExpected;
      if (
        !Number.isInteger(quantity) ||
        quantity <= old.filled ||
        quantity < old.disclosed ||
        quantity > 10000 ||
        !Number.isFinite(price) ||
        price <= 0 ||
        quantity * price > 1000000
      ) {
        $("action-result").textContent =
          "Use a valid total quantity above filled units, covering disclosed units, and a positive price within ticket limits.";
        return;
      }
      state.actionTicket = {
        request_id: crypto.randomUUID(),
        confirmed: true,
        expected: old,
        quantity,
        limit_price: String(price),
      };
      $("action-summary").textContent =
        `${old.symbol} · ${old.side} ${old.product} · LIMIT DAY\nOrder ${old.order_id}\nTotal units: ${old.quantity} → ${quantity} (filled ${old.filled})\nLimit price: ₹${old.price} → ₹${price}\nSide, instrument, product and validity remain as reviewed. A fresh broker check must match this snapshot before modification.`;
      $("modify-form").hidden = true;
      $("action-review").hidden = false;
      $("confirm-action").textContent = "Confirm modification";
    };
    $("confirm-action").onclick = async () => {
      if (
        state.orderBusy ||
        !state.actionTicket ||
        demo ||
        !state.flags.manual_orders_enabled
      )
        return;
      state.orderBusy = true;
      $("confirm-action").disabled = true;
      $("close-action").disabled = true;
      $("action-result").textContent =
        "Request in progress… Do not close this page.";
      try {
        const result = await api(`manual-order/${state.actionKind}`, {
          method: "POST",
          timeoutMs: state.actionKind === "exit-all" ? 900000 : 30000,
          headers: {
            "Content-Type": "application/json",
            "X-XTS-Manual-Order": "confirmed",
          },
          body: JSON.stringify(state.actionTicket),
        });
        $("action-result").textContent = result.message;
        if (result.data?.results)
          $("action-result").textContent +=
            "\n" +
            result.data.results
              .map((r) => `${r.symbol}: ${r.status}`)
              .join("\n");
      } catch (error) {
        $("action-result").textContent = error.message;
        if (error.data?.results)
          $("action-result").textContent +=
            "\n" +
            error.data.results
              .map((r) => `${r.symbol}: ${r.status}`)
              .join("\n");
      } finally {
        state.orderBusy = false;
        $("close-action").disabled = false;
        $("action-refresh").hidden = false;
        delete state.cache.orders;
        delete state.cache.positions;
      }
    };
    $("action-refresh").onclick = () => {
      $("action-dialog").close();
      loadPage(true);
    };
  }
  async function init() {
    if (!["demo", "local"].includes(window.XTS_MODE)) {
      $("mode-banner").textContent =
        "Startup error: runtime configuration did not load. No account data has been loaded.";
      $("header-source").textContent = "Runtime unavailable";
      notice(
        "Reload the page or restart the local terminal. The app will not assume demo or account mode.",
      );
      $("content").innerHTML = empty(
        "Unable to start the workspace",
        "Runtime configuration is unavailable. No sample or broker account values are shown.",
      );
      return;
    }
    state.watch = readWatch();
    state.selected = state.watch[0] || null;
    if (!demo) {
      $("mode-banner").innerHTML =
        '<span><strong>Local account mode.</strong> Credentials stay in your private backend configuration.</span><a href="guide.html">Setup and limitations</a>';
      $("mode-banner").style.background = "#edf8f3";
      $("mode-banner").style.color = "#468975";
      $("watch-label").textContent = "Broker snapshots";
      $("profile-shortcut").textContent = "XT";
      try {
        await refreshStatus();
      } catch (error) {
        notice(error.message);
      }
    }
    const orderButton = document.createElement("button");
    orderButton.id = "new-order";
    orderButton.className = "button primary";
    orderButton.textContent = "Order ticket";
    orderButton.onclick = () => openTicket();
    $("refresh").before(orderButton);
    if (!demo && state.flags.manual_orders_enabled) {
      const footer = document.querySelector(
        ".workspace-footer span:last-child",
      );
      if (footer)
        footer.textContent =
          "Manual entry, modify and exit controls enabled · Review before confirming";
    }
    const auto = document.createElement("button");
    auto.className = "button subtle";
    auto.id = "auto-refresh";
    auto.textContent = "Auto refresh off";
    $("refresh").before(auto);
    auto.onclick = () => {
      if (demo) {
        notice(
          "The public demo uses fixed synthetic data. Run locally to enable broker refresh.",
        );
        return;
      }
      if (state.auto) {
        stopAuto();
        return;
      }
      state.auto = true;
      state.cycle = 0;
      auto.textContent = "Stop auto refresh";
      autoTick();
    };
    $("watch-search").oninput = renderWatch;
    $("watch-refresh").onclick = async () => {
      try {
        await refreshWatch();
        if (state.page === "watchlist") loadPage();
      } catch (error) {
        notice(error.message);
      }
    };
    $("add-instrument").onclick = openSearch;
    $("close-dialog").onclick = () => $("instrument-dialog").close();
    $("instrument-search").oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(search, 350);
    };
    $("profile-shortcut").onclick = () => (location.hash = "profile");
    $("refresh").onclick = async () => {
      try {
        await refreshStatus();
        await refreshWatch();
        await loadPage(true);
      } catch (error) {
        notice(error.message);
      }
    };
    document.addEventListener("click", (event) => {
      const target = event.target.closest(
        "[data-chart],[data-item],[data-filter],[data-sort],[data-add],[data-remove],[data-open-chart],[data-interval],[data-ticket],[data-modify]",
      );
      if (!target) return;
      if (target.dataset.modify) {
        openModify(target.dataset.modify);
        return;
      }
      if (target.dataset.ticket) {
        openTicket(target.dataset.ticket, target.dataset.orderSide);
        return;
      }
      if (target.dataset.chart) {
        const item = state.watch.find((w) => key(w) === target.dataset.chart);
        if (item) choose(item);
      }
      if (target.dataset.item) {
        try {
          choose(JSON.parse(target.dataset.item));
        } catch {
          notice("Invalid instrument reference.");
        }
      }
      if (target.hasAttribute("data-open-chart"))
        choose(state.selected || state.watch[0]);
      if (target.dataset.filter) {
        state.filter = target.dataset.filter;
        updateTable();
      }
      if (target.dataset.sort) {
        state.descending =
          state.sort === target.dataset.sort ? !state.descending : false;
        state.sort = target.dataset.sort;
        updateTable();
      }
      if (target.dataset.add) {
        try {
          add(JSON.parse(target.dataset.add));
        } catch {
          notice("Invalid instrument reference.");
        }
      }
      if (target.dataset.remove) {
        state.watch = state.watch.filter(
          (w) => key(w) !== target.dataset.remove,
        );
        if (state.selected && key(state.selected) === target.dataset.remove)
          state.selected = state.watch[0] || null;
        persist();
        renderWatch();
        loadPage();
      }
      if (target.dataset.interval) {
        state.interval = target.dataset.interval;
        state.revision++;
        clearChart();
        loadPage();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName,
        )
      ) {
        event.preventDefault();
        if (innerWidth > 960) $("watch-search").focus();
        else openSearch();
      }
    });
    window.addEventListener("hashchange", navigate);
    window.addEventListener("pagehide", stopAuto);
    renderWatch();
    bindOrderTicket();
    bindActions();
    try {
      await refreshWatch();
    } catch (error) {
      notice(error.message);
    }
    await navigate();
  }
  // Expose only pure helpers for consistency and CSV tests, never configuration or sessions.
  globalThis.XTSTerminalUtils = {
    csv,
    validItem,
    normalizeInstrument,
    segmentId,
  };
  init();
})();
