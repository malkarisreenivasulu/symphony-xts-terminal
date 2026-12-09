# Using the workspace

## Overview

The first broker funds group supplies the available-margin card. Reported position
MTM is summed only if every mapped position has that field; otherwise it stays
unknown. Holdings market value requires complete quantities and LTPs. These are
coverage-aware UI calculations, independent of any trade engine. Different fund
groups are never added together. Partial failures keep other successful sections.

## Marketwatch

Use + to search current broker contracts and add at most 50 instruments. Filter your
list with its search field; `/` focuses search on desktop. Choose a symbol to open
its chart. The full Marketwatch page allows removal and is available on mobile.
Only names/IDs are saved locally, not quotes, account responses or tokens.

## Orders and trades

Order status filters distinguish filled, open and cancelled records. Search by
instrument, click column headings to sort, and Export CSV for the current filtered
rows. Exports are private data on your computer; share only after reviewing them.
Order and fill data remain broker snapshots. With manual mode enabled, eligible
open orders also offer Modify; see below.

## Positions, holdings, funds and profile

Switch DayWise/NetWise positions with the selector. MTM is shown only where supplied.
Holdings retain missing prices as unknown. Funds show separate broker balance groups.
Profile fields have common account/contact identifiers redacted by the shared core.
Use “Inspect sanitized broker response” for fields not mapped by this preview.

## Charts

Choose an instrument, then a timeframe. Candles, line/area views, drawings and an
extra study picker are available. Default studies are computed by the backend in
local mode; synthetic demo calculations use the same seeded conventions and are
cross-checked against the core in tests. Change periods, MA type, ADX threshold or
Supertrend multiplier in Study parameters. Fast MA must be shorter than slow MA.

ADX measures strength, DMI direction. Strong bullish/bearish labels require MA,
RSI, DMI, Supertrend and available VWAP agreement; weak ADX is ranging and strong
conflict is mixed. Warm-up is explicit. VWAP approximates supplied intraday OHLCV,
resets by IST date and can cover a partial session. It is unavailable on daily or
missing-volume data. Optional library studies may use different conventions.

## Refresh and failures

Refresh explicitly reloads the active view. Auto refresh is opt-in: watched quotes
about every five seconds and active account/chart view about every thirty seconds
while visible. Requests can take longer and broker limits may be lower. A 429 stops
auto refresh. On error, a prior chart/table may remain a snapshot, with a visible
error; no synthetic data replaces a failed local read. Confirm timestamps and data
coverage before interpreting any result.

## Manual LIMIT orders

Enabled only by `python -m xts_terminal run --enable-manual-orders`; add
`--history-clock ist-wall` for verified Jainam candle conventions. Without this
flag, tickets can be reviewed but confirmation is disabled. The public demo
cannot send an order.

1. Add a current instrument to Marketwatch. Buy/Sell opens its ticket; **Order
   ticket** in the toolbar opens a ticket for a watched instrument.
2. Select side and MIS/CNC/NRML, quantity in units, and a positive limit price.
   Displayed LTP is a snapshot; receipt time does not prove exchange freshness.
3. Review exact symbol, exchange segment, instrument ID, side, units, product,
   limit price and total value. Nothing is sent yet.
4. Confirm sends one LIMIT DAY request to the configured broker. An acknowledgement
   is not a fill. Inspect Order book for current broker status.

Manual segments: NSECM, NSEFO, NSECD, BSECM, BSEFO and MCXFO. Broker order payloads
use these named segments; the UI/watchlist uses numeric segment IDs.
Maximum per ticket: 10,000 units and ₹10,00,000 limit value. Tick/lot size,
exchange eligibility, margin, freeze quantities and short-sale restrictions are
not inferred; verify them and expect broker rejection where ineligible. These
web tickets do not inherit the separate floating app's stop/trailing settings.
No stop-loss, trailing, target, bracket/OCO or automatic exit is attached.

Duplicate UUIDs are blocked/cached while the backend process runs. An uncertain
result disables repeat confirmation in that dialog, but broker receipt may have
occurred. Check the broker order book before opening a new ticket or reloading.
Do not treat a server/browser restart as proof that an order was not sent. There
is no persistent submission journal or autonomous recovery. No cancellation controls are provided; use the broker terminal for cancellation.
Eligible normal LIMIT DAY orders have the modification flow below.

## LTP refresh

Saved watchlists fetch quotes on startup. Adding a symbol and both Refresh controls
also fetch quotes. Optional auto refresh polls around every five seconds. A quote
failure remains visible in the quote timestamp/status rather than showing zero or
silently presenting an empty price as current. This is REST snapshot data, not
Socket.IO streaming. Historical snapshots can remain visible after a failed read.

## Modify an open order

With `--enable-manual-orders`, the Order book adds **Modify** beside eligible
New/Open/Replaced/PartiallyFilled normal LIMIT DAY orders. Rejected, filled,
cancelled, expired, stop, market, special-category and unmapped orders cannot be
modified here. Change the **total** quantity (including already filled units) and
limit price, review the old → new values, then confirm. Total quantity must be
above filled units and cover disclosed units. Existing side, instrument, product,
validity and disclosed quantity stay fixed. The server rechecks the snapshot;
stale/closed orders require refresh and new review. Modification acknowledgement
is not a fill or final exchange acceptance. Normal ticket quantity/value caps apply.

## Exit all net positions

The Positions page adds **Exit all positions**. It reads current **NetWise**
positions across products regardless of the table filter or DayWise selection,
shows the exact signed quantities, and requires **Confirm exit of N positions**.
Zero positions show a flat/no-action message. This operates on net trading
positions, not a sale of every demat holding.

Up to 50 reviewed positions, each 1–10,000 units, are supported. Any unsupported or
ambiguous position blocks the preview instead of being skipped. Pending/working
orders for reviewed instruments block exit; resolve them in the broker terminal.
The app does not automatically cancel orders. Native square-off uses Netwise /
ExactQty with the reviewed product and absolute units; execution prices and fills
are controlled by the broker. Before each request the account snapshot is checked
again. A changed position or unconfirmed request stops the batch. Earlier
requests may already be active; later positions may remain open. No automatic
retry/resume is sent. Avoid other trading during the batch, and verify both the
order book and Net positions afterward. Acknowledged requests are not a promise
that the account is flat. A batch can continue after the browser closes; inspect
the broker before opening a new review after any interruption.
