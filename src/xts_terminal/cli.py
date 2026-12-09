"""Run the terminal locally, reusing the existing private XTS session configuration."""

import argparse
import sys
from pathlib import Path

import uvicorn
from symphony_xts_mcp.config import load

from . import __version__
from .app import create_app
from .service import TerminalService


def main():
    parser = argparse.ArgumentParser(description="Independent read-only Symphony XTS web terminal")
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("--config", type=Path, help="Existing private Symphony XTS MCP configuration")
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("run", help="Serve the terminal on localhost")
    run.add_argument("--port", type=int, default=8770)
    run.add_argument(
        "--history-clock",
        choices=("utc", "ist-wall"),
        default="utc",
        help="Candle epoch convention: Jainam deployments may require ist-wall; default UTC stays strict.",
    )
    run.add_argument(
        "--enable-manual-orders",
        action="store_true",
        help="Enable confirmed LIMIT entries, open-order modification and native square-off; disabled by default.",
    )
    sub.add_parser("configure", help="Configure your own endpoints/existing tokens in hidden terminal prompts")
    doctor = sub.add_parser("doctor", help="Check configuration without exposing secrets")
    doctor.add_argument("--online", action="store_true")
    args = parser.parse_args()
    if args.command in ("configure", "doctor"):
        from symphony_xts_mcp.cli import main as core_main

        sys.argv = (
            [sys.argv[0]]
            + (["--config", str(args.config)] if args.config else [])
            + [args.command]
            + (["--online"] if getattr(args, "online", False) else [])
        )
        core_main()
        return
    if not 1024 <= args.port <= 65535:
        parser.error("Choose an unprivileged port between 1024 and 65535.")
    print(f"XTS Terminal: http://127.0.0.1:{args.port}", flush=True)
    uvicorn.run(
        create_app(
            TerminalService(loader=lambda: load(args.config), history_clock=args.history_clock),
            manual_orders=args.enable_manual_orders,
        ),
        host="127.0.0.1",
        port=args.port,
        log_level="warning",
        access_log=False,
    )
