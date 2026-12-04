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
Existing orders and fills are read-only; there are no execution buttons.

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
