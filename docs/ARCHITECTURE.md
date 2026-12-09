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
Default mode has no execution routes. There is no public shared backend, auth/account platform, DB,
Docker requirement, cloud credential store or broker session publisher.

Local endpoints: `/api/status`, `/api/overview`, `/api/account/{section}` for a fixed
section set, `/api/search`, read-only POST `/api/quotes`, `/api/history`, and offline
POST `/api/analyze`. Account mutation methods are absent. HTTP responses are marked
no-store. Broker requests remain fixed operations in the shared client.

The public build copies only `src/xts_terminal/web` into a static Pages artifact.
It does not package or run the Python backend. The browser test verifies zero API
calls or external asset/tracker requests in public demo mode. Screenshots are actual
captures of that synthetic mode. Chart code and Apache notices are bundled locally.

Optional manual orders are isolated in `manual_orders.py`, outside the pinned
read-only MCP client. The `--enable-manual-orders` run flag registers the fixed local entry route `/api/manual-order` and confirmed action
routes `/api/manual-order/modify` and `/api/manual-order/exit-all` (GET previews
only; POST confirms). It validates a confirmed LIMIT DAY
ticket and calls the fixed broker `/orders` path once. Browser ticket preview is
local; only explicit confirmation invokes this route. The default app and public
demo expose no active submission capability. Fake transports cover all automated
submission tests. No agent/strategy execution or cancellation is introduced. `order_actions.py`
implements broker snapshot validation, in-process action deduplication, fixed
PUT modification/square-off adapters and sequential fail-stop exit batches.
