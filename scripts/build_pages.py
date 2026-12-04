"""Build only the credential-free static demo for GitHub Pages."""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / "src/xts_terminal/web"
destination = ROOT / "site-dist"
assert "XTS_MODE" in (source / "runtime.js").read_text() and "'demo'" in (source / "runtime.js").read_text()
for shot in ("overview", "orders", "positions", "holdings", "charts", "funds", "mobile"):
    if not (source / "shots" / f"{shot}.png").is_file():
        raise SystemExit(f"Missing actual synthetic-demo screenshot: {shot}.png")
if destination.exists():
    shutil.rmtree(destination)
shutil.copytree(source, destination)
(destination / ".nojekyll").touch()
for path in destination.rglob("*"):
    if path.is_file() and (
        path.name.startswith(".env") or "credentials" in path.name or path.suffix in (".py", ".pem", ".key", ".log")
    ):
        raise SystemExit("Forbidden artifact in static demo (value suppressed).")
print("Static demo ready in site-dist; no backend or private configuration is included.")
