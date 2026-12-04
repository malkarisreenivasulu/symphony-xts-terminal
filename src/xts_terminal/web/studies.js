/* Pure chart calculations mirroring the shared core's explicitly seeded studies. */
(() => {
  function smooth(a, n, alpha = 1 / n) {
    const out = Array(a.length).fill(null);
    if (a.length >= n) {
      let value = a.slice(0, n).reduce((s, v) => s + v, 0) / n;
      out[n - 1] = value;
      for (let i = n; i < a.length; i++) {
        value += alpha * (a[i] - value);
        out[i] = value;
      }
    }
    return out;
  }
  function calculate(bars, options = {}) {
    const o = {
      adx_period: 14,
      adx_threshold: 25,
      rsi_period: 14,
      ma_fast: 20,
      ma_slow: 50,
      ma_type: "ema",
      supertrend_period: 10,
      supertrend_multiplier: 3,
      ...options,
    };
    if (!bars.length)
      return {
        bars: [],
        series: {},
        latest: {},
        trend: { state: "insufficient_data", checks: {} },
        warnings: ["No candles."],
      };
    const close = bars.map((b) => b.close),
      tr = [],
      pos = [],
      neg = [],
      gains = [],
      losses = [];
    for (let i = 1; i < bars.length; i++) {
      const b = bars[i],
        p = bars[i - 1],
        up = b.high - p.high,
        down = p.low - b.low;
      tr.push(
        Math.max(
          b.high - b.low,
          Math.abs(b.high - p.close),
          Math.abs(b.low - p.close),
        ),
      );
      pos.push(up > down && up > 0 ? up : 0);
      neg.push(down > up && down > 0 ? down : 0);
      gains.push(Math.max(b.close - p.close, 0));
      losses.push(Math.max(p.close - b.close, 0));
    }
    const atr = smooth(tr, o.adx_period),
      up = smooth(pos, o.adx_period),
      down = smooth(neg, o.adx_period),
      plus = [null],
      minus = [null],
      dx = [];
    atr.forEach((a, i) => {
      if (a === null) {
        plus.push(null);
        minus.push(null);
      } else {
        const p = a ? (100 * up[i]) / a : 0,
          m = a ? (100 * down[i]) / a : 0;
        plus.push(p);
        minus.push(m);
        dx.push(p + m ? (100 * Math.abs(p - m)) / (p + m) : 0);
      }
    });
    const adx = Array(Math.min(o.adx_period, bars.length))
      .fill(null)
      .concat(smooth(dx, o.adx_period));
    const g = smooth(gains, o.rsi_period),
      l = smooth(losses, o.rsi_period),
      rsi = [
        null,
        ...g.map((v, i) =>
          v === null
            ? null
            : !v && !l[i]
              ? 50
              : !l[i]
                ? 100
                : 100 - 100 / (1 + v / l[i]),
        ),
      ];
    const stATR = smooth(
        [bars[0].high - bars[0].low, ...tr],
        o.supertrend_period,
      ),
      st = Array(bars.length).fill(null),
      dir = Array(bars.length).fill(null);
    let upper = null,
      lower = null,
      previous = null;
    bars.forEach((b, i) => {
      if (stATR[i] === null) return;
      const mid = (b.high + b.low) / 2,
        bu = mid + o.supertrend_multiplier * stATR[i],
        bl = mid - o.supertrend_multiplier * stATR[i];
      if (upper === null) {
        upper = bu;
        lower = bl;
        previous = bu;
        dir[i] = -1;
        st[i] = upper;
        return;
      }
      const old = upper;
      upper = bu < upper || bars[i - 1].close > upper ? bu : upper;
      lower = bl > lower || bars[i - 1].close < lower ? bl : lower;
      const bull = previous === old ? b.close > upper : b.close >= lower;
      previous = bull ? lower : upper;
      st[i] = previous;
      dir[i] = bull ? 1 : -1;
    });
    const ma = (n) =>
      o.ma_type === "sma"
        ? close.map((_, i) =>
            i + 1 < n
              ? null
              : close.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n,
          )
        : smooth(close, n, 2 / (n + 1));
    let day = "",
      volume = 0,
      value = 0;
    const vwap = bars.map((b) => {
      const d = new Date((b.time + 19800) * 1000).toISOString().slice(0, 10);
      if (day !== d) {
        day = d;
        volume = 0;
        value = 0;
      }
      volume += b.volume || 0;
      value += ((b.high + b.low + b.close) / 3) * (b.volume || 0);
      return volume ? value / volume : null;
    });
    const raw = {
      ma_fast: ma(o.ma_fast),
      ma_slow: ma(o.ma_slow),
      rsi,
      adx,
      di_plus: plus,
      di_minus: minus,
      supertrend: st,
      supertrend_direction: dir,
      vwap:
        options.interval === "1d" || bars.some((b) => b.volume == null)
          ? Array(bars.length).fill(null)
          : vwap,
    };
    const series = Object.fromEntries(
      Object.entries(raw).map(([k, a]) => [
        k,
        a.map((v) => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null)),
      ]),
    );
    const latest = Object.fromEntries(
      Object.entries(series).map(([k, a]) => [k, a.at(-1)]),
    );
    let state = "insufficient_data",
      checks = {};
    const c = close.at(-1);
    if (
      [
        "ma_fast",
        "ma_slow",
        "rsi",
        "adx",
        "di_plus",
        "di_minus",
        "supertrend_direction",
      ].every((k) => latest[k] != null)
    ) {
      checks = {
        ma:
          c > latest.ma_fast && latest.ma_fast > latest.ma_slow
            ? "bullish"
            : c < latest.ma_fast && latest.ma_fast < latest.ma_slow
              ? "bearish"
              : "neutral",
        dmi:
          latest.di_plus > latest.di_minus
            ? "bullish"
            : latest.di_plus < latest.di_minus
              ? "bearish"
              : "neutral",
        rsi:
          latest.rsi >= 55
            ? "bullish"
            : latest.rsi <= 45
              ? "bearish"
              : "neutral",
        supertrend: latest.supertrend_direction > 0 ? "bullish" : "bearish",
      };
      if (latest.vwap != null)
        checks.vwap =
          c > latest.vwap ? "bullish" : c < latest.vwap ? "bearish" : "neutral";
      state =
        latest.adx < o.adx_threshold
          ? "ranging"
          : Object.values(checks).every((v) => v === "bullish")
            ? "bullish"
            : Object.values(checks).every((v) => v === "bearish")
              ? "bearish"
              : "mixed";
    }
    return {
      bars,
      series,
      latest,
      trend: { state, checks, adx_threshold: o.adx_threshold },
      warnings: [
        "Synthetic demo candles. No actual market prices or account data.",
        "Trend studies describe completed candles and can lag or whipsaw.",
        "VWAP is a candle-based approximation over supplied IST session coverage.",
      ],
    };
  }
  globalThis.XTSStudies = { calculate };
})();
