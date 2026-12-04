/* All prices, balances, holdings and executions here are synthetic product examples. */
(() => {
  const watch = [
    {
      symbol: "RELIANCE",
      name: "Reliance Industries",
      segment: 1,
      instrument: 2885,
      price: 1482.35,
      change: 1.28,
      base: 1463.61,
    },
    {
      symbol: "HDFCBANK",
      name: "HDFC Bank",
      segment: 1,
      instrument: 1333,
      price: 1754.8,
      change: -0.42,
      base: 1762.2,
    },
    {
      symbol: "INFY",
      name: "Infosys",
      segment: 1,
      instrument: 1594,
      price: 1876.25,
      change: 0.84,
      base: 1860.62,
    },
    {
      symbol: "TCS",
      name: "Tata Consultancy Services",
      segment: 1,
      instrument: 11536,
      price: 4128.6,
      change: 0.56,
      base: 4105.61,
    },
    {
      symbol: "ICICIBANK",
      name: "ICICI Bank",
      segment: 1,
      instrument: 4963,
      price: 1296.45,
      change: 1.12,
      base: 1282.09,
    },
    {
      symbol: "SBIN",
      name: "State Bank of India",
      segment: 1,
      instrument: 3045,
      price: 842.7,
      change: -0.31,
      base: 845.32,
    },
    {
      symbol: "TATAMOTORS",
      name: "Tata Motors",
      segment: 1,
      instrument: 3456,
      price: 786.4,
      change: 2.16,
      base: 769.77,
    },
    {
      symbol: "ITC",
      name: "ITC Limited",
      segment: 1,
      instrument: 1660,
      price: 468.15,
      change: 0.38,
      base: 466.38,
    },
  ];
  const orders = [
    {
      time: "10:42:18",
      symbol: "RELIANCE",
      segment: 1,
      instrument: 2885,
      side: "BUY",
      type: "Limit",
      product: "CNC",
      quantity: 10,
      filled: 10,
      price: 1468.2,
      average: 1468.2,
      status: "Filled",
      order_id: "DEMO-1008",
    },
    {
      time: "10:31:04",
      symbol: "INFY",
      segment: 1,
      instrument: 1594,
      side: "BUY",
      type: "Limit",
      product: "CNC",
      quantity: 15,
      filled: 15,
      price: 1858.5,
      average: 1858.5,
      status: "Filled",
      order_id: "DEMO-1007",
    },
    {
      time: "10:18:32",
      symbol: "HDFCBANK",
      segment: 1,
      instrument: 1333,
      side: "SELL",
      type: "Limit",
      product: "MIS",
      quantity: 20,
      filled: 0,
      price: 1778.0,
      average: null,
      status: "New",
      order_id: "DEMO-1006",
    },
    {
      time: "09:58:41",
      symbol: "TCS",
      segment: 1,
      instrument: 11536,
      side: "BUY",
      type: "Limit",
      product: "CNC",
      quantity: 5,
      filled: 5,
      price: 4092.0,
      average: 4092.0,
      status: "Filled",
      order_id: "DEMO-1005",
    },
    {
      time: "09:47:22",
      symbol: "SBIN",
      segment: 1,
      instrument: 3045,
      side: "BUY",
      type: "Limit",
      product: "MIS",
      quantity: 25,
      filled: 0,
      price: 830.0,
      average: null,
      status: "Cancelled",
      order_id: "DEMO-1004",
    },
    {
      time: "09:39:06",
      symbol: "ICICIBANK",
      segment: 1,
      instrument: 4963,
      side: "BUY",
      type: "Limit",
      product: "CNC",
      quantity: 12,
      filled: 12,
      price: 1280.0,
      average: 1280.0,
      status: "Filled",
      order_id: "DEMO-1003",
    },
  ];
  const trades = orders
    .filter((o) => o.status === "Filled")
    .map((o, i) => ({
      ...o,
      quantity: o.filled,
      price: o.average,
      trade_id: `DEMO-FILL-${i + 1}`,
    }));
  const positions = [
    {
      symbol: "RELIANCE",
      segment: 1,
      instrument: 2885,
      product: "CNC",
      quantity: 10,
      buy_average: 1468.2,
      sell_average: 0,
      ltp: 1482.35,
      pnl: 141.5,
      realized: 0,
    },
    {
      symbol: "INFY",
      segment: 1,
      instrument: 1594,
      product: "CNC",
      quantity: 15,
      buy_average: 1858.5,
      sell_average: 0,
      ltp: 1876.25,
      pnl: 266.25,
      realized: 0,
    },
    {
      symbol: "TCS",
      segment: 1,
      instrument: 11536,
      product: "CNC",
      quantity: 5,
      buy_average: 4092.0,
      sell_average: 0,
      ltp: 4128.6,
      pnl: 183.0,
      realized: 0,
    },
    {
      symbol: "ICICIBANK",
      segment: 1,
      instrument: 4963,
      product: "CNC",
      quantity: 12,
      buy_average: 1280.0,
      sell_average: 0,
      ltp: 1296.45,
      pnl: 197.4,
      realized: 0,
    },
  ];
  const holdings = [
    {
      symbol: "RELIANCE",
      segment: 1,
      instrument: 2885,
      quantity: 80,
      average: 1332.0,
      ltp: 1482.35,
      isin: "DEMO-ISIN-01",
    },
    {
      symbol: "HDFCBANK",
      segment: 1,
      instrument: 1333,
      quantity: 60,
      average: 1680.0,
      ltp: 1754.8,
      isin: "DEMO-ISIN-02",
    },
    {
      symbol: "INFY",
      segment: 1,
      instrument: 1594,
      quantity: 45,
      average: 1710.0,
      ltp: 1876.25,
      isin: "DEMO-ISIN-03",
    },
    {
      symbol: "TCS",
      segment: 1,
      instrument: 11536,
      quantity: 20,
      average: 3890.0,
      ltp: 4128.6,
      isin: "DEMO-ISIN-04",
    },
    {
      symbol: "ICICIBANK",
      segment: 1,
      instrument: 4963,
      quantity: 50,
      average: 1180.0,
      ltp: 1296.45,
      isin: "DEMO-ISIN-05",
    },
  ];
  const funds = {
    limits: [
      {
        group: "ALL | ALL | ALL",
        cash: 245680.5,
        margin_used: 54780.0,
        available: 190900.5,
        collateral: 125000,
      },
    ],
    rows: [
      { field: "BalanceList.limitHeader", value: "ALL | ALL | ALL" },
      { field: "cashAvailable", value: 245680.5 },
      { field: "marginUtilized", value: 54780.0 },
      { field: "netMarginAvailable", value: 190900.5 },
      { field: "collateral", value: 125000 },
    ],
    supported: true,
    warnings: [
      "Illustrative balances, not a real account. Balance groups are not summed.",
    ],
  };
  const profile = {
    rows: [
      { field: "Name", value: "Sample Investor" },
      { field: "ClientID", value: "[redacted]" },
      { field: "Broker", value: "Example XTS broker" },
      { field: "Account type", value: "Investor" },
      { field: "Segments", value: "NSE cash · NSE F&O · MCX" },
      { field: "Email", value: "[redacted]" },
      { field: "Session", value: "Demo only · No broker connection" },
    ],
    supported: true,
    warnings: [
      "Synthetic profile for demonstration. No real account is connected.",
    ],
  };
  function account(section) {
    const value = { orders, trades, positions, holdings }[section];
    return {
      ok: true,
      fetched_at: "2026-12-04T09:42:00Z",
      data: { demo: true, section, records: value },
      view: value
        ? { rows: value, supported: true, warnings: [] }
        : section === "funds"
          ? funds
          : profile,
    };
  }
  function bars(instrument = 2885, interval = "5m") {
    const step = {
      "1m": 60,
      "5m": 300,
      "15m": 900,
      "30m": 1800,
      "1h": 3600,
      "1d": 86400,
    }[interval];
    const target = (watch.find((x) => x.instrument === instrument) || watch[0])
      .price;
    const count = interval === "1d" ? 260 : 225;
    return Array.from({ length: count }, (_, i) => {
      const perSession = Math.max(1, Math.floor(22500 / step));
      const sessions = Math.ceil(count / perSession);
      const first =
        Date.parse("2026-12-04T09:15:00+05:30") / 1000 - (sessions - 1) * 86400;
      const t =
        interval === "1d"
          ? Date.parse("2026-12-03T00:00:00+05:30") / 1000 -
            (count - 1 - i) * 86400
          : first +
            Math.floor(i / perSession) * 86400 +
            (i % perSession) * step;
      const center =
        target *
        (0.967 +
          0.00015 * i +
          0.0037 * Math.sin(i / 9) +
          0.0012 * Math.cos(i / 2.7));
      const open = center + Math.sin(i * 1.7) * target * 0.0007;
      const close = center + Math.cos(i * 2.2) * target * 0.0009;
      return {
        time: t,
        open,
        high:
          Math.max(open, close) +
          target * (0.0005 + Math.abs(Math.sin(i)) * 0.0007),
        low:
          Math.min(open, close) -
          target * (0.0004 + Math.abs(Math.cos(i)) * 0.0008),
        close,
        volume: Math.round(
          12000 + 18000 * Math.abs(Math.sin(i / 5)) + 3000 * (i % 7),
        ),
      };
    });
  }
  window.XTSDemo = { watch, account, bars };
})();
