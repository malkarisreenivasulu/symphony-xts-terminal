# Launch copy

The following is copy ready for the maintainer to review/share. No social posts or
messages are automatically sent by the project.

## Short announcement

**Your XTS API account, finally in view.**

I built XTS Terminal, an independent read-only browser workspace for Symphony XTS
and Jainam XTS API users. It brings marketwatch, existing order and trade books,
positions, holdings, funds, profile and trend charts into one interface.

Explore a synthetic demo, then run it locally with your own broker endpoints and
sessions. Credentials stay in your private backend configuration. No buy/sell,
modify, cancel or square-off controls are included.

Demo: https://malkarisreenivasulu.github.io/symphony-xts-terminal/
Guide: https://malkarisreenivasulu.github.io/symphony-xts-terminal/guide.html
Code: https://github.com/malkarisreenivasulu/symphony-xts-terminal

This is a community preview, not an official Symphony or broker product. REST
snapshot refresh is supported; Socket.IO/TBT and every broker variant are not
verified. Contributions with sanitized response fixtures are welcome.

## Screenshot captions

- Overview: A synthetic account snapshot with marketwatch, chart and recent orders.
- Order book: Search, status filters and CSV export for existing orders.
- Positions: Broker-reported quantities and available MTM, with missing values explicit.
- Charts: Closed-candle ADX/DMI, RSI, Supertrend, moving averages and candle VWAP.
- Funds: Separate limit groups for cash, collateral, utilization and available margin.

Use the actual files in `src/xts_terminal/web/shots`; retain the synthetic-demo banner
when sharing. Never substitute a real user's account screenshot without consent.
