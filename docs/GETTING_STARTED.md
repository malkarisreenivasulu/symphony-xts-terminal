# First session: step by step

## Before installation

Have Python 3.11 or newer and Git available in your terminal. You need your own
XTS broker API access and valid sessions. This terminal is not an authentication
service and does not provide shared credentials or access to another user's account.

Ask your broker for the exact full HTTPS Marketdata and Interactive base URLs.
Typical path suffixes are `/apimarketdata` or `/apibinarymarketdata`, and
`/interactive` or `/1interactive`. A website/developer portal URL is not necessarily
an API base URL. Marketdata is for quotes/history; Interactive is for account reads.
Obtain sessions using your broker's approved flow/SDK. Renew them outside this app.

## Install on macOS or Linux

```sh
git clone --branch v0.1.1 https://github.com/malkarisreenivasulu/symphony-xts-terminal.git
cd symphony-xts-terminal
python3 -m venv .venv
source .venv/bin/activate
python -m pip install .
```

## Install on Windows PowerShell

```powershell
git clone --branch v0.1.1 https://github.com/malkarisreenivasulu/symphony-xts-terminal.git
cd symphony-xts-terminal
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install .
```

If activation is restricted by your local policy, use `.venv\Scripts\python.exe`
in place of `python` for the following commands; no system policy change is required.
Install requirements are Python and Git; Node/npm are development-only and are not
needed to use the local terminal.

## Save your own settings privately

```sh
python -m xts_terminal configure
python -m xts_terminal doctor
```

Enter the complete broker base URLs and existing tokens in your own terminal.
Tokens and the optional client ID are hidden prompts. No secrets belong in chat,
GitHub issues, screenshots or browser storage. Blank inputs retain saved values.

The shared configuration is `~/.config/symphony-xts-mcp/credentials.json`, or
`%APPDATA%\symphony-xts-mcp\credentials.json` on Windows. POSIX files are written as
0600; on Windows keep the user profile folder private with normal ACLs.
Existing Symphony XTS MCP Agent users reuse this configuration directly.

An explicit terminal `--config PATH` option can select a different private file:

```sh
python -m xts_terminal --config /absolute/private/path/credentials.json run
```

Environment overrides: `XTS_MARKETDATA_URL`, `XTS_MARKETDATA_TOKEN`,
`XTS_INTERACTIVE_URL`, `XTS_INTERACTIVE_TOKEN`, `XTS_CLIENT_ID`; `XTS_MCP_CONFIG`
selects the file. Matching environment values override file fields. No project
`.env` is discovered. A separate existing publisher may update the private session
file atomically; the backend reloads it per operation.

Optionally run `python -m xts_terminal doctor --online`. It performs bounded
search/profile reads for configured services, printing status rather than private
account payloads. It never logs in, changes a session or places orders.

## Start and use

```sh
python -m xts_terminal run
```

Open **http://127.0.0.1:8770** on the same computer. Keep the terminal process running.
Use `--port 8771` if needed. Ctrl+C stops only this process. The server binds loopback;
there is no hosted shared broker service or multi-user account system.

Use + in Marketwatch to search your broker's current contract master. Verify the
exchange, instrument ID and derivative expiry before adding. Click a symbol to
open its chart. Select account sections from the left navigation. On mobile, the
navigation scrolls horizontally and Marketwatch has its own full-page view.

Enable auto refresh explicitly if wanted; otherwise data refreshes on navigation
or Refresh. Read the received-at timestamp, warnings and missing-data indicators.
Default local mode permits ticket previews only. To enable user-confirmed LIMIT
DAY orders, explicitly add `--enable-manual-orders` to the run command. See
[manual tickets](USER_GUIDE.md#manual-limit-orders). Manual mode also permits reviewed open-LIMIT modifications and native NetWise
square-off. No cancellation/transfer controls or automatic protective exits are provided.

The public GitHub Pages demo is separate and always synthetic. It cannot connect
your account. Use the local app for real data and never expose it directly online.

### Jainam charts reject candle timestamps

If verified Jainam candles encode IST wall-clock epochs, start with:

```sh
python -m xts_terminal run --history-clock ist-wall
```

See [broker compatibility](COMPATIBILITY.md#jainam-candle-clock-and-instrument-variants).
The default UTC clock is unchanged. This is not automatic timezone guessing.
