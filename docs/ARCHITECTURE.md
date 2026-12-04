# Architecture

The same buildless HTML/CSS/JavaScript interface supports two explicit modes.

```text
GitHub Pages -> static runtime.js: demo -> fixed synthetic fixtures + local studies

localhost browser -> local runtime.js -> fixed read API routes -> pinned XTS core
                                                      -> user's broker HTTPS APIs
```

The local server overrides `runtime.js` with a mode flag only. Broker credentials
remain in the existing private core configuration. No API credential or endpoint
configuration is accepted from a browser form. Account APIs return sanitized data
and explicit UI adapters, with raw sanitized responses available for inspection.
There are no execution routes, public shared backend, auth/account platform, DB,
Docker requirement, cloud credential store or broker session publisher.

Local endpoints: `/api/status`, `/api/overview`, `/api/account/{section}` for a fixed
section set, `/api/search`, read-only POST `/api/quotes`, `/api/history`, and offline
POST `/api/analyze`. Account mutation methods are absent. HTTP responses are marked
no-store. Broker requests remain fixed operations in the shared client.

The public build copies only `src/xts_terminal/web` into a static Pages artifact.
It does not package or run the Python backend. The browser test verifies zero API
calls or external asset/tracker requests in public demo mode. Screenshots are actual
captures of that synthetic mode. Chart code and Apache notices are bundled locally.
