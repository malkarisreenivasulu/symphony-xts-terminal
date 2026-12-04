# Security and privacy

The package uses the pinned read-only Symphony XTS MCP core. No execution, order
mutation, funds transfer, position conversion or broker login/logout is exposed.
The underlying API token may have broader authority outside this application.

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
