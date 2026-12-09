# Security and privacy

The pinned Symphony XTS MCP core remains read-only. Default local mode exposes no
execution route. Explicit `run --enable-manual-orders` adds a separate fixed
`POST /orders` broker adapter for user-confirmed LIMIT DAY entries only. It does
not expose cancellation, modification, funds transfer, position conversion or
broker login/logout. The underlying API token may have broader authority outside
this application.

The optional order route requires JSON and an explicit confirmation header, and
validates exact fields, supported products/segments, positive quantity/price and
per-ticket caps. A bounded in-memory UUID record prevents repeat submissions for
the same ticket during the process lifetime; it is not persistent recovery.
No automatic write retries or redirects are performed. A network timeout can
still mean the broker received an order. Check the broker order book before a new
ticket, including after browser refresh or server restart. No protective exits
are automatically attached. Tests use fake transports and never submit live
broker orders.

Credentials stay in a private user file/process environment, never GitHub Pages,
source, screenshots, browser storage or a browser form. The public demo is entirely
synthetic. Local mode does not fall back to fake account data after a failure.

The server binds 127.0.0.1 and sends account responses with no-store headers. Do not
expose it directly to the public internet. No multi-user hosting or authentication
platform is provided. TLS checks remain enabled and broker URLs are configured by
the user, not by browser query parameters. Fixed broker routes prevent arbitrary
HTTP requests through the UI.

Common identifiers and secret fields are redacted by the core; redaction is not
complete PII classification. Remaining account data is still private. CSV export
and raw-response inspection are explicit user actions. Only instrument watchlist
names and IDs are saved in local browser storage.

Report security issues privately through GitHub's private reporting feature if
available or the maintainer's GitHub profile. Never attach secrets or unredacted
account data to public issues. Heuristic scans are not proof of secret absence.
