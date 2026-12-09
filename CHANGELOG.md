# Changelog

## Unreleased — 2026-12-09

Add user-confirmed modification of eligible open normal LIMIT DAY orders and
reviewed Exit all NetWise positions. Both stay behind --enable-manual-orders.
Modifications preserve identity/product and reject stale snapshots; native exits
block working orders, recheck each position and stop on uncertainty. No automatic
cancellation or write retries. Preserve large order IDs as strings. Extend fake
broker and browser tests; no live modification or square-off is part of testing.


Fetch saved-watchlist LTP on startup and from the main Refresh control; show quote
errors beside quote receipt status. Add manual ticket previews and opt-in
`--enable-manual-orders` for separately confirmed LIMIT DAY submissions. Default
local mode and public demo cannot submit. The isolated adapter validates tickets,
bounds per-ticket quantity/value, prevents duplicate UUID submissions in-process,
and never automatically retries a write. No protective exit is implied. All
submission tests use synthetic fixtures, not live orders.


Fix the local search → add → quote → chart flow. Normalize broker segment names,
instrument-ID casing and numeric strings, rank exact equity matches before
truncating search results, and fetch quotes immediately after adding a symbol.
Add explicit `run --history-clock ist-wall` support for verified Jainam OHLC
wall-clock epochs, with UTC range checks retained and a visible chart warning.
Default UTC behavior and the pinned read-only core remain unchanged. Adds mocked
service and local-mode browser regressions; no broker/account data or secrets are
included in fixtures.

## 0.1.1 preview — 2026-12-04

Require an explicit demo/local runtime flag. If the runtime script fails, show a
startup error with no account/sample data and no API calls. Adds a browser
regression check for this path.

## 0.1.0 preview — 2026-12-04

Initial independent read-only browser terminal: overview, marketwatch, order book,
trade book, positions, holdings, funds, profile, linked charts and trend studies.
Includes a credential-free static demo, real synthetic-demo screenshots, local
backend using the pinned shared XTS core, setup/user/compatibility guides and launch
copy. No order execution, broker login or tick-streaming claims.
