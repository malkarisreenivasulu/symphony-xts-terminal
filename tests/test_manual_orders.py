"""All submissions use an in-memory fake transport; never live broker orders."""

import json
from uuid import uuid4

import httpx
import pytest
from starlette.testclient import TestClient
from symphony_xts_mcp.config import Config
from symphony_xts_mcp.service import Service

from xts_terminal.app import create_app
from xts_terminal.manual_orders import ManualOrders, ManualTicket

CONFIG = Config(
    interactive_url="https://broker.example/interactive", interactive_token="synthetic-session", client_id="TEST"
)
HEADERS = {"X-XTS-Manual-Order": "confirmed"}


def ticket(**kwargs):
    return {
        "request_id": str(uuid4()),
        "confirmed": True,
        "symbol": "EXAMPLE",
        "exchange_segment": 1,
        "instrument_id": 14977,
        "side": "BUY",
        "quantity": 1,
        "limit_price": "100.05",
        "product": "MIS",
    } | kwargs


def setup(handler, enabled=True):
    calls = []

    def transport(request):
        calls.append(request)
        return handler(request)

    service = Service(lambda: CONFIG, httpx.MockTransport(transport))
    return TestClient(create_app(service, manual_orders=enabled)), calls


def success(request):
    return httpx.Response(200, json={"type": "success", "result": {"AppOrderID": 12345}})


def test_disabled_by_default_has_no_submission_route():
    client, calls = setup(success, enabled=False)
    assert not client.get("/api/status").json()["data"]["manual_orders_enabled"]
    assert client.post("/api/manual-order", json=ticket(), headers=HEADERS).status_code in (404, 405)
    assert calls == []


def test_reviewed_limit_order_maps_exactly_and_ack_is_not_a_fill():
    client, calls = setup(success)
    assert client.get("/api/status").json()["data"]["read_only"] is False
    value = ticket()
    response = client.post("/api/manual-order", json=value, headers=HEADERS)
    result = response.json()
    assert result["ok"] and result["data"] == {"order_id": "12345", "status": "ACKNOWLEDGED"}
    assert len(calls) == 1 and calls[0].method == "POST"
    assert calls[0].url == "https://broker.example/interactive/orders"
    payload = json.loads(calls[0].content)
    assert payload["exchangeSegment"] == "NSECM"
    assert payload["orderQuantity"] == 1
    assert payload["exchangeInstrumentID"] == 14977
    assert payload["orderSide"] == "BUY"
    assert payload["productType"] == "MIS"
    assert payload["orderType"] == "LIMIT"
    assert payload["limitPrice"] == 100.05
    assert payload["timeInForce"] == "DAY"
    assert payload["clientID"] == "TEST"
    assert "synthetic-session" not in response.text


@pytest.mark.parametrize(
    "changes",
    [
        dict(quantity=0),
        dict(quantity=1.5),
        dict(quantity=True),
        dict(quantity=10001),
        dict(limit_price="NaN"),
        dict(limit_price="Infinity"),
        dict(limit_price=0),
        dict(limit_price=1000001),
        dict(confirmed=False),
        dict(confirmed=1),
        dict(confirmed="true"),
        dict(side="SHORT"),
        dict(product="BO"),
        dict(exchange_segment=True),
        dict(exchange_segment=999),
        dict(instrument_id="14977"),
        dict(stopPrice=99),
        dict(url="https://other.example"),
    ],
)
def test_invalid_ticket_never_reaches_broker(changes):
    client, calls = setup(success)
    assert client.post("/api/manual-order", json=ticket(**changes), headers=HEADERS).status_code == 422
    assert not calls


def test_missing_confirmation_header_rejected():
    client, calls = setup(success)
    assert client.post("/api/manual-order", json=ticket()).status_code == 422
    assert not calls


def test_duplicate_uuid_sends_one_order():
    client, calls = setup(success)
    value = ticket()
    first = client.post("/api/manual-order", json=value, headers=HEADERS).json()
    second = client.post("/api/manual-order", json=value, headers=HEADERS).json()
    assert first == second and first["ok"]
    assert len(calls) == 1
    conflict = client.post("/api/manual-order", json=value | {"quantity": 2}, headers=HEADERS).json()
    assert conflict["error"] == "REQUEST_CONFLICT"
    assert len(calls) == 1


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(400, json={"type": "error", "description": "private upstream response"}),
        httpx.Response(200, json={"type": "error"}),
        httpx.Response(200, json=[]),
        httpx.Response(200, json={"type": "success", "result": {}}),
        httpx.Response(302, headers={"Location": "https://other.example"}),
    ],
)
def test_uncertain_rejected_and_redirect_responses_are_not_retried(response):
    client, calls = setup(lambda request: response)
    value = ticket()
    for _ in range(2):
        result = client.post("/api/manual-order", json=value, headers=HEADERS).json()
        assert result["error"] == "SUBMISSION_UNCONFIRMED"
        assert "private upstream response" not in str(result)
    assert len(calls) == 1


def test_timeout_never_retries():
    def timeout(request):
        raise httpx.ReadTimeout("sensitive upstream details", request=request)

    client, calls = setup(timeout)
    value = ticket()
    for _ in range(2):
        result = client.post("/api/manual-order", json=value, headers=HEADERS).json()
        assert result["error"] == "SUBMISSION_UNCONFIRMED"
        assert "sensitive" not in str(result)
    assert len(calls) == 1


def test_pending_duplicate_does_not_send_second_request():
    import threading

    entered, release = threading.Event(), threading.Event()
    calls = []

    def handler(request):
        calls.append(request)
        entered.set()
        assert release.wait(2)
        return success(request)

    orders = ManualOrders(lambda: CONFIG, httpx.MockTransport(handler))
    value = ManualTicket.model_validate(ticket())
    thread = threading.Thread(target=lambda: orders.place(value))
    thread.start()
    try:
        assert entered.wait(2)
        assert orders.place(value)["error"] == "SUBMISSION_PENDING"
        assert len(calls) == 1
    finally:
        release.set()
        thread.join(2)
