# Compatibility and known limits

This is an independent preview for XTS JSON deployments, including Jainam XTS when
its endpoints, entitlement and response schema match. It does not imply every
Symphony broker/version has been tested. ProTrade Open API sessions are different
from XTS sessions. Broker-specific OAuth/trimmed auth flows remain external.

The core dependency is pinned to Symphony XTS MCP Agent commit
`38aabf683bd2ce7adc8500e54c88cb7c666b0ac5` (v0.1.0). Endpoint prefixes are supplied
by each user, not hardcoded to a maintainer broker.

Supported table inputs include direct order/trade arrays, known order/trade wrappers,
`positionList`, holdings arrays, nested `RMSHoldings.Holdings` maps, and balance
`BalanceList` groups with `limitObject.RMSSubLimits`. Profile fields are flattened.
Unknown response shapes show an adapter warning and remain inspectable as sanitized
raw data. Unsupported shape is distinct from a valid empty list.

Not all broker holdings include LTP, average price or regular RMS holdings. Collateral
holdings are not merged into the regular holdings table. Funds keep each returned
group separate; no overlapping balances are summed. The raw view preserves additional
sanitized fields. Position MTM is not guaranteed in XTS REST responses: absent values
are unknown, not computed from assumed derivatives multipliers or zero.

Quotes use numeric XTS segment/ID pairs, not Kite tokens. Search results must supply
usable segment/ID mappings. Quote receipt is not exchange freshness. No epoch or
price-divisor guesses are applied. Confirm returned JSON price units and timestamps
with the broker. Raw quote timestamps remain provider-native in the core response.

History uses XTS `dataReponse`/`dataResponse` pipe-delimited OHLCV, UTC epoch seconds,
a maximum 31-day window / 10,000 candles / 8 MB response, and broker-supported
intervals. The GUI requests 20 days by default. Expired contracts and old candles
may be unavailable. Intraday timestamps are assumed to be candle opens; daily
candles are confirmed conservatively after the IST date ends.

Auto refresh is REST polling. It does not reconstruct a forming candle from snapshots,
subscribe to Socket.IO/binary feeds, consume multicast/TBT, guarantee tick coverage,
backfill gaps, calculate exact trade VWAP or create alerts/orders.

Primary references reviewed 2026-12-04:
- https://developers.symphonyfintech.in/doc/interactive/
- https://developers.symphonyfintech.in/doc/apimarketdata/
- https://kite.trade/docs/kite/
- https://groww.in/charts

Kite/Groww are interaction references, not dependencies or endorsements.
