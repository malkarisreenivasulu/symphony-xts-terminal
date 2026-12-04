# Validation and preview boundaries

Automated checks use synthetic credentials and mocked XTS HTTP responses. They cover
fixed read-only routing, nested holdings/positions/balance adapters, separate funds
groups, missing values, redaction, partial failures, strict instruments and candles,
non-finite responses, offline startup, and rejection of mutation methods.

Browser demo studies are cross-checked against the shared Python core for up/down/
flat input and all default arrays. The browser suite covers every account view,
order filters/search/sorting/export, watchlist add/remove, chart timeframes/settings,
mobile layout and absence of API calls or external assets in public demo mode.
Screenshots are captured from the actual interface using synthetic data.

A fresh-wheel smoke check installs outside the checkout and verifies packaged UI,
screenshots, CLI and an unconfigured local backend. CI targets Windows/macOS/Linux
on Python 3.11/3.12/3.13, plus Chromium browser checks and dependency audit. Consult
actual workflow results before claiming those targets passed.

These tests do not establish valid real broker sessions, production entitlements,
compatibility with every XTS deployment, price/timestamp units, rate capacity,
complete ticks, a profitable strategy or Socket.IO/TBT support. The real-account
path requires each user's own supported broker responses and sessions. This preview
makes no claim that all brokers have been tested.

## Local preparation on 2026-12-04

24 Python tests passed. The desktop/mobile browser suite passed all views and
interactions with zero demo API calls or external asset requests. A separate local
mode check confirmed setup/unavailable states rather than demo account substitution.
Seven actual synthetic-demo screenshots are included. Source/static/archive checks
found no credential/key/log artifacts.

The vulnerability audit reported no known issues for auditable registry packages.
The pinned custom Git dependency is not on PyPI and cannot be checked against that
package database by pip-audit; its source and tests remain a separate review scope.
Real-broker compatibility remains unverified for this preview; users must validate
their own deployment, sessions, entitlement and response shapes.
