# Changelog

## Unreleased — 2026-12-09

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
