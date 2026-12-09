# XTS Terminal

### Your API account, finally in view.

An independent browser terminal for Symphony XTS and Jainam XTS API users.
**Read-only by default, with optional user-confirmed manual LIMIT orders.**
Marketwatch, order book, trade book, positions, holdings, funds, profile and trend charts—in one local workspace.

**[Explore the interactive demo](https://malkarisreenivasulu.github.io/symphony-xts-terminal/)** ·
**[Visual setup guide](https://malkarisreenivasulu.github.io/symphony-xts-terminal/guide.html)** ·
**[Download](https://github.com/malkarisreenivasulu/symphony-xts-terminal/releases)**

![XTS Terminal overview — actual application screenshot with synthetic sample data](src/xts_terminal/web/shots/overview.png)

Developed by **Sreenivasulu Malkari**. Independent community software, not an official
Symphony, Jainam, Zerodha or Groww product. The interface is inspired by familiar
terminal navigation patterns; its implementation and branding are original.

## What you can check

| View | What it does |
| --- | --- |
| Overview | Account snapshots, reported position MTM, mapped holdings value and recent orders |
| Marketwatch | Search the current broker master, watch up to 50 instruments and open linked charts |
| Order book | Read existing orders, filter statuses, search, sort and export the current table |
| Trade book | Inspect existing fills, quantities and execution prices |
| Positions | Read DayWise/NetWise exposure, available broker prices and reported P&L |
| Holdings | Map regular RMS holdings by ISIN/instrument and show supplied quantities/prices |
| Funds | Inspect each limit group separately; do not combine overlapping balances |
| Profile | Inspect sanitized account details with common identifiers/contact fields redacted |
| Charts | Completed-candle ADX/DMI, RSI, Supertrend, EMA/SMA, candle VWAP and drawing tools |

Default local mode is read-only. To explicitly enable manual LIMIT DAY entries:

```sh
python -m xts_terminal run --history-clock ist-wall --enable-manual-orders
```

Use Buy/Sell beside a watched symbol or **Order ticket**, enter units/price/product,
then **Review → Confirm live order**. MIS, CNC and NRML are supported. No order is
sent by startup, search, chart actions, preview or auto refresh. The public demo
only previews tickets. Eligible open normal LIMIT DAY orders have a **Modify** action for price/total
quantity. Positions provides **Exit all positions** with a reviewed NetWise
snapshot and separate confirmation. Cancellation, position conversion and fund
transfers are not exposed. No automatic stop-loss/trailing exits are attached to
these web tickets. See [manual order details](docs/USER_GUIDE.md#manual-limit-orders).

## Demo versus your account

**GitHub Pages is a synthetic demo.** Every public price, balance, position, trade
and screenshot is illustrative. The demo makes no broker API requests, stores no
credentials and does not connect to a maintainer account.

**Real account access runs on your own computer.** The local Python backend keeps
broker endpoints and sessions in your private per-user configuration. The browser
gets sanitized read responses, not session tokens. Account payloads are not persisted
by the app; only watchlist names and IDs are saved in browser storage.

The existing [Symphony XTS MCP Agent](https://github.com/malkarisreenivasulu/symphony-xts-mcp-agent)
provides the shared, fixed read-only broker client. This project pins its reviewed
release commit and reuses its configuration. It does not rotate tokens or create
competing broker logins. No KuberaOS, Redis, Kafka or multicast server is required.

## Get started

Requirements: Python 3.11+, Git, your own API-enabled XTS broker account, exact HTTPS
base URLs, and valid existing sessions. Marketdata and Interactive use different
tokens; an app key/secret is not a session. Obtain sessions through your broker's
approved flow. Check [compatibility and limitations](docs/COMPATIBILITY.md).

```sh
git clone --branch v0.1.1 https://github.com/malkarisreenivasulu/symphony-xts-terminal.git
cd symphony-xts-terminal
python3 -m venv .venv
source .venv/bin/activate
python -m pip install .
python -m xts_terminal configure
python -m xts_terminal doctor
python -m xts_terminal run
```

On Windows PowerShell, create the environment with `py -3 -m venv .venv`, then use
`.venv\Scripts\Activate.ps1` instead of `source`. Use `python` after activation.
Git is needed to install the pinned shared core. Release wheels also retain this
pinned dependency; they are not a standalone executable or a PyPI publication.

Open **http://127.0.0.1:8770**. No session yet? The local app shows setup and unavailable
states; it never replaces a failed account request with demo data. Existing MCP
users can reuse their private configuration without entering sessions again.

For Jainam deployments with IST wall-clock candle epochs, start with
`python -m xts_terminal run --history-clock ist-wall`; see
[broker compatibility](docs/COMPATIBILITY.md#jainam-candle-clock-and-instrument-variants).
The default candle clock remains strict UTC.

Full instructions: **[step-by-step setup](docs/GETTING_STARTED.md)**.

## Screenshots from the working demo

All screenshots below show this actual application with synthetic data.

| Order book | Positions |
| --- | --- |
| ![Synthetic order book](src/xts_terminal/web/shots/orders.png) | ![Synthetic positions](src/xts_terminal/web/shots/positions.png) |

| Trend chart | Funds |
| --- | --- |
| ![Synthetic chart and studies](src/xts_terminal/web/shots/charts.png) | ![Synthetic funds](src/xts_terminal/web/shots/funds.png) |

[Holdings screenshot](src/xts_terminal/web/shots/holdings.png) ·
[Mobile screenshot](src/xts_terminal/web/shots/mobile.png)

## Data you can trust only as far as its source

- Broker data is read as REST snapshots. Optional auto refresh updates watched quotes
  about every 5 seconds and the active account/chart view about every 30 seconds,
  while the page is visible. Calls do not overlap within an auto-refresh cycle; a
  rate-limit response stops auto refresh. This is not Socket.IO or exchange TBT.
- Receipt timestamps do not prove exchange freshness. Broker timestamp conventions,
  price units, contract IDs, history retention and entitlements must be verified.
- Missing prices, quantities and MTM stay unknown. Position P&L is shown only when
  supplied; contract multipliers and missing realized profit/charges are not guessed.
- Unsupported table shapes keep the sanitized raw response available for inspection.
  An unsupported shape is not reported as an empty account.
- Charts use completed candles. VWAP is a candle-based approximation and can cover
  a partial session; it is unavailable on daily bars or with missing volume.
  Trend agreement is descriptive, not a probability, forecast or trade instruction.
- Common secret/contact fields are redacted, but remaining financial data is still
  private. Do not expose your personal localhost backend publicly.

## Documentation

[Setup](docs/GETTING_STARTED.md) · [Compatibility](docs/COMPATIBILITY.md) ·
[User guide](docs/USER_GUIDE.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) ·
[Validation](docs/VALIDATION.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Launch copy](docs/LAUNCH.md) · [Security](SECURITY.md)

## Development

```sh
python -m pip install -e '.[dev]'
npm ci --ignore-scripts
python -m pytest -q
python -m ruff check .
python scripts/scan_secrets.py
python -m build
python scripts/smoke_install.py dist/symphony_xts_terminal-0.1.1-py3-none-any.whl
```

Browser check: start a static server on port 8792 for `src/xts_terminal/web`, install
Playwright Chromium with `npx playwright install chromium`, then `npm run test:browser`.
Add `--screenshots` directly to `node scripts/browser_smoke.cjs` to regenerate actual
demo screenshots. No screenshot is generated from a real account.

MIT licensed. Bundled OpenAlgo Charts 2.7.5 retains its Apache-2.0 LICENSE/NOTICE.
No trade-tier bundle or order callback is loaded.
