"""Loopback terminal: fixed reads and explicitly enabled, confirmed manual actions."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pydantic import ValidationError
from starlette.applications import Starlette
from starlette.responses import FileResponse, JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles
from symphony_xts_mcp.config import ConfigError
from symphony_xts_mcp.models import SECONDS, Instrument, TrendRequest
from symphony_xts_mcp.service import Service

from .manual_orders import ManualOrders, ManualTicket
from .normalize import account_view
from .order_actions import ExitTicket, ModifyTicket, OrderActions
from .service import TerminalService

ASSETS = Path(__file__).with_name("web")
SECTIONS = {
    "orders": "orders",
    "trades": "trades",
    "positions": "positions",
    "holdings": "holdings",
    "funds": "balance",
    "profile": "profile",
}


def json_response(value, status_code=200, headers=None):
    response_headers = {"Cache-Control": "no-store", **(headers or {})}
    try:
        json.dumps(value, allow_nan=False)
    except (ValueError, TypeError):
        return JSONResponse(
            {
                "ok": False,
                "error": "INVALID_BROKER_DATA",
                "message": "The broker returned unsupported or non-finite data; no values were substituted.",
            },
            status_code=502,
            headers=response_headers,
        )
    return JSONResponse(value, status_code=status_code, headers=response_headers)


def create_app(service: Service | None = None, *, manual_orders=False):
    service = service or TerminalService()
    order_service = ManualOrders(service.loader, service.transport) if manual_orders else None
    actions = OrderActions(service.loader, service.transport) if manual_orders else None

    def page(request):
        return FileResponse(ASSETS / "index.html")

    def runtime(request):
        return Response('window.XTS_MODE="local";', media_type="text/javascript", headers={"Cache-Control": "no-store"})

    def status(request):
        result = service.status()
        if result.get("ok"):
            result["data"]["manual_orders_enabled"] = bool(manual_orders)
            result["data"]["read_only"] = not manual_orders
            if manual_orders:
                try:
                    cid = service.loader().client_id
                    result["data"]["manual_order_account"] = "•••" + cid[-3:] if len(cid) > 3 else "Configured account"
                except ConfigError:
                    result["data"]["manual_order_account"] = "Check configuration"
        return json_response(result, headers={"Cache-Control": "no-store"})

    def read_account(section, day_or_net="NetWise"):
        result = service.account(SECTIONS[section], day_or_net)
        if result["ok"]:
            result["view"] = account_view(result["data"], section)
        return result

    def account(request):
        section = request.path_params["section"]
        if section not in SECTIONS:
            return json_response(
                {"ok": False, "error": "UNSUPPORTED", "message": "Unknown read-only account section."}, status_code=404
            )
        return json_response(
            read_account(section, request.query_params.get("day_or_net", "NetWise")),
            headers={"Cache-Control": "no-store"},
        )

    def overview(request):
        result = {section: read_account(section) for section in ("positions", "holdings", "funds", "orders")}
        return json_response({"ok": True, "sections": result}, headers={"Cache-Control": "no-store"})

    def search(request):
        return json_response(
            service.search(request.query_params.get("q", ""), 20), headers={"Cache-Control": "no-store"}
        )

    async def quotes(request):
        try:
            body = await request.body()
            if len(body) > 32768:
                raise ValueError
            values = json.loads(body)
            if not isinstance(values, list) or not 1 <= len(values) <= 50:
                raise ValueError
            instruments = [Instrument.model_validate(value).model_dump() for value in values]
            return json_response(service.quotes(instruments), headers={"Cache-Control": "no-store"})
        except (ValueError, TypeError, ValidationError):
            return json_response(
                {"ok": False, "error": "INVALID_INPUT", "message": "Use 1–50 valid segment/instrument pairs."},
                status_code=422,
            )

    def history(request):
        try:
            p = request.query_params
            segment, instrument, days = int(p["segment"]), int(p["instrument"]), int(p.get("days", "10"))
            interval = p.get("interval", "5m")
            if interval not in SECONDS or not 1 <= days <= 31:
                raise ValueError
            now = datetime.now(timezone.utc)
            result = service.history(
                segment, instrument, int((now - timedelta(days=days)).timestamp()), int(now.timestamp()), interval
            )
            if result["ok"] and result["data"]["bars"]:
                analysis = service.analyze(dict(bars=result["data"]["bars"], interval=interval))
                if analysis["ok"]:
                    result["analysis"] = analysis["data"]
                else:
                    return json_response(analysis, status_code=422)
            return json_response(result, headers={"Cache-Control": "no-store"})
        except (ValueError, KeyError):
            return json_response(
                {
                    "ok": False,
                    "error": "INVALID_INPUT",
                    "message": "Use a valid segment, ID, timeframe and 1–31 history days.",
                },
                status_code=422,
            )

    async def analyze(request):
        try:
            body = await request.body()
            if len(body) > 4 * 1024 * 1024:
                raise ValueError
            payload = TrendRequest.model_validate_json(body)
            return json_response(service.analyze(payload.model_dump()), headers={"Cache-Control": "no-store"})
        except ValueError:
            return json_response(
                {"ok": False, "error": "INVALID_INPUT", "message": "Invalid candle data or study settings."},
                status_code=422,
            )

    async def manual_order(request):
        if (
            request.headers.get("content-type", "").split(";")[0] != "application/json"
            or request.headers.get("x-xts-manual-order") != "confirmed"
        ):
            return json_response(
                {"ok": False, "error": "INVALID_CONFIRMATION", "message": "Review and confirm the manual ticket."},
                status_code=422,
            )
        try:
            body = await request.body()
            if len(body) > 8192:
                raise ValueError
            ticket = ManualTicket.model_validate_json(body)
        except ValueError:
            return json_response(
                {
                    "ok": False,
                    "error": "INVALID_ORDER",
                    "message": "Use a confirmed LIMIT DAY ticket with positive units/price and supported product/segment.",
                },
                status_code=422,
            )
        from starlette.concurrency import run_in_threadpool

        result = await run_in_threadpool(order_service.place, ticket)
        return json_response(result, status_code=200 if result["ok"] else 409)

    async def modify_or_exit(request):
        from starlette.concurrency import run_in_threadpool

        if request.method == "GET":
            result = await run_in_threadpool(actions.preview_exits)
            return json_response(result, status_code=200 if result["ok"] else 409)
        if (
            request.headers.get("content-type", "").split(";")[0] != "application/json"
            or request.headers.get("x-xts-manual-order") != "confirmed"
        ):
            return json_response(
                {"ok": False, "error": "INVALID_CONFIRMATION", "message": "Review and confirm this action."},
                status_code=422,
            )
        try:
            body = await request.body()
            if len(body) > 32768:
                raise ValueError
            modify = request.url.path.endswith("/modify")
            ticket = (ModifyTicket if modify else ExitTicket).model_validate_json(body)
        except ValueError:
            return json_response(
                {
                    "ok": False,
                    "error": "INVALID_ACTION",
                    "message": "Invalid or unconfirmed action. Refresh and review exact order/position details.",
                },
                status_code=422,
            )
        result = await run_in_threadpool(actions.modify if modify else actions.exit_all, ticket)
        return json_response(result, status_code=200 if result["ok"] else 409)

    return Starlette(
        routes=(
            [
                Route("/api/manual-order", manual_order, methods=["POST"]),
                Route("/api/manual-order/modify", modify_or_exit, methods=["POST"]),
                Route("/api/manual-order/exit-all", modify_or_exit, methods=["GET", "POST"]),
            ]
            if manual_orders
            else []
        )
        + [
            Route("/", page),
            Route("/runtime.js", runtime),
            Route("/api/status", status),
            Route("/api/overview", overview),
            Route("/api/account/{section}", account),
            Route("/api/search", search),
            Route("/api/quotes", quotes, methods=["POST"]),
            Route("/api/history", history),
            Route("/api/analyze", analyze, methods=["POST"]),
            Mount("/", app=StaticFiles(directory=ASSETS, html=True)),
        ]
    )
