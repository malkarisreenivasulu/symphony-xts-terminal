"""Fake broker only: no test can modify or exit a real account."""

import json
from uuid import uuid4

import httpx
import pytest
from starlette.testclient import TestClient
from symphony_xts_mcp.config import Config
from symphony_xts_mcp.service import Service

from xts_terminal.app import create_app
from xts_terminal.order_actions import ExitTicket, ModifyTicket, OrderActions, Position, open_order

CONFIG = Config(
    interactive_url="https://broker.example/interactive", interactive_token="synthetic-token", client_id="EXAMPLE"
)
HEADERS = {"X-XTS-Manual-Order": "confirmed"}
OID = "12345678901234567890"


def order(**changes):
    return {
        "AppOrderID": OID,
        "TradingSymbol": "EXAMPLE",
        "ExchangeSegment": "NSECM",
        "ExchangeInstrumentID": 14977,
        "ProductType": "CNC",
        "OrderSide": "BUY",
        "OrderStatus": "New",
        "OrderType": "Limit",
        "TimeInForce": "DAY",
        "OrderCategoryType": "NORMAL",
        "OrderQuantity": 10,
        "CumulativeQuantity": 2,
        "OrderPrice": 100,
        "OrderDisclosedQuantity": 0,
    } | changes


def position(instrument=14977, quantity=5, product="CNC"):
    return {
        "TradingSymbol": "EXAMPLE" + str(instrument),
        "ExchangeSegment": "NSECM",
        "ExchangeInstrumentID": instrument,
        "ProductType": product,
        "Quantity": quantity,
    }


def pos_model(row):
    return Position(
        symbol=row["TradingSymbol"],
        segment=1,
        instrument=row["ExchangeInstrumentID"],
        product=row["ProductType"],
        quantity=row["Quantity"],
    )


def modify(**changes):
    return ModifyTicket.model_validate(
        {
            "request_id": str(uuid4()),
            "confirmed": True,
            "expected": open_order(order()).model_dump(mode="json"),
            "quantity": 8,
            "limit_price": "101",
        }
        | changes
    )


def exits(rows):
    return ExitTicket(request_id=uuid4(), confirmed=True, positions=[pos_model(r) for r in rows])


def actions(orders=None, positions=None, write=None):
    calls = []

    def handle(request):
        calls.append(request)
        if request.method == "GET":
            rows = (
                (positions() if callable(positions) else positions or [])
                if request.url.path.endswith("/positions")
                else (orders() if callable(orders) else orders or [])
            )
            result = {"positionList": rows} if request.url.path.endswith("/positions") else rows
            return httpx.Response(200, json={"type": "success", "result": result})
        if write:
            return write(request)
        return httpx.Response(200, json={"type": "success", "result": {"AppOrderID": OID}})

    transport = httpx.MockTransport(handle)
    return OrderActions(lambda: CONFIG, transport), calls, transport


def writes(calls):
    return [c for c in calls if c.method != "GET"]


def test_modify_preserves_identity_and_exact_large_id():
    service, calls, _ = actions(orders=[order()])
    ticket = modify()
    result = service.modify(ticket)
    assert result["ok"] and result["data"]["order_id"] == OID
    request = writes(calls)[0]
    assert request.method == "PUT" and request.url.path == "/interactive/orders"
    body = json.loads(request.content)
    assert body["appOrderID"] == int(OID)
    assert body["modifiedProductType"] == "CNC"
    assert body["modifiedOrderType"] == "LIMIT"
    assert body["modifiedOrderQuantity"] == 8
    assert body["modifiedLimitPrice"] == 101
    assert body["modifiedDisclosedQuantity"] == 0
    assert body["modifiedTimeInForce"] == "DAY"
    assert body["clientID"] == "EXAMPLE"
    assert service.modify(ticket) == result
    assert len(writes(calls)) == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"OrderStatus": "Filled"},
        {"OrderStatus": "Rejected"},
        {"OrderStatus": "Cancelled"},
        {"OrderType": "StopLimit"},
        {"TimeInForce": "IOC"},
        {"OrderCategoryType": "BO"},
        {"CumulativeQuantity": 3},
        {"OrderPrice": 99},
        {"ProductType": "MIS"},
        {"OrderSide": "SELL"},
        {"ExchangeInstrumentID": 1},
    ],
)
def test_stale_closed_or_unsupported_orders_never_modified(changes):
    service, calls, _ = actions(orders=[order(**changes)])
    result = service.modify(modify())
    assert result["error"] == "ORDER_CHANGED"
    assert not writes(calls)


@pytest.mark.parametrize(
    "changes",
    [
        {"quantity": 2},
        {"quantity": 1},
        {"quantity": 10001},
        {"limit_price": "NaN"},
        {"limit_price": 0},
        {"confirmed": False},
        {"confirmed": 1},
    ],
)
def test_invalid_modify_ticket(changes):
    with pytest.raises(ValueError):
        modify(**changes)


def test_modify_timeout_no_retry():
    def timeout(request):
        raise httpx.ReadTimeout("secret upstream details", request=request)

    service, calls, _ = actions(orders=[order()], write=timeout)
    ticket = modify()
    assert service.modify(ticket)["error"] == "ACTION_UNCONFIRMED"
    assert service.modify(ticket)["error"] == "ACTION_UNCONFIRMED"
    assert len(writes(calls)) == 1


def test_exit_preview_is_read_only_and_preserves_signed_net():
    service, calls, _ = actions(positions=[position(), position(200, -3, "NRML"), position(300, 0)])
    result = service.preview_exits()
    assert result["ok"]
    assert [r["quantity"] for r in result["data"]["positions"]] == [5, -3]
    assert all(c.method == "GET" for c in calls)
    assert any(c.url.params.get("dayOrNet") == "NetWise" for c in calls)


def test_exit_all_uses_native_exact_net_without_cancelling_orders():
    rows = [position(), position(200, -3, "NRML")]
    service, calls, _ = actions(positions=rows)
    ticket = exits(rows)
    result = service.exit_all(ticket)
    assert result["ok"] and result["data"]["status"] == "EXIT_REQUESTS_ACKNOWLEDGED"
    assert len(writes(calls)) == 2
    for request, qty, product in zip(writes(calls), [5, 3], ["CNC", "NRML"]):
        assert request.method == "PUT" and request.url.path == "/interactive/portfolio/squareoff"
        body = json.loads(request.content)
        assert body["squareoffMode"] == "Netwise"
        assert body["positionSquareOffQuantityType"] == "ExactQty"
        assert body["squareOffQtyValue"] == qty
        assert body["productType"] == product
        assert body["cancelOrders"] is False and body["blockOrderSending"] is False
    assert service.exit_all(ticket) == result
    assert len(writes(calls)) == 2


@pytest.mark.parametrize("state", ["New", "PartiallyFilled", "TriggerPending", "Unknown"])
def test_exit_blocks_working_orders(state):
    rows = [position()]
    service, calls, _ = actions(orders=[order(OrderStatus=state)], positions=rows)
    assert not service.preview_exits()["ok"]
    assert service.exit_all(exits(rows))["error"] == "POSITIONS_CHANGED"
    assert not writes(calls)


def test_exit_does_not_touch_orders_already_rejected():
    rows = [position()]
    service, calls, _ = actions(orders=[order(OrderStatus="Rejected")], positions=rows)
    assert service.exit_all(exits(rows))["ok"]
    assert len(writes(calls)) == 1


def test_exit_rejects_changed_net_quantity():
    service, calls, _ = actions(positions=[position(quantity=4)])
    assert service.exit_all(exits([position()]))["error"] == "POSITIONS_CHANGED"
    assert not writes(calls)


def test_partial_exit_stops_and_duplicate_does_not_repeat():
    rows = [position(1), position(2), position(3)]
    count = [0]

    def write(request):
        count[0] += 1
        return (
            httpx.Response(200, json={"type": "success", "result": {}})
            if count[0] == 1
            else httpx.Response(500, json={"type": "error"})
        )

    service, calls, _ = actions(positions=rows, write=write)
    ticket = exits(rows)
    result = service.exit_all(ticket)
    assert result["error"] == "EXIT_PARTIAL_OR_UNCONFIRMED"
    assert len(result["data"]["results"]) == 2 and result["data"]["remaining"] == 1
    assert result["data"]["results"][0]["status"] == "EXIT_REQUEST_ACKNOWLEDGED"
    assert service.exit_all(ticket) == result
    assert len(writes(calls)) == 2


def test_flat_preview_does_not_exit():
    service, calls, _ = actions(positions=[position(quantity=0)])
    assert service.preview_exits()["data"]["positions"] == []
    assert not writes(calls)


def test_duplicate_positions_rejected():
    with pytest.raises(ValueError):
        exits([position(), position()])


@pytest.mark.parametrize("enabled", [False, True])
def test_routes_are_opt_in_and_reject_missing_confirmation(enabled):
    _, calls, transport = actions(orders=[order()])
    client = TestClient(create_app(Service(lambda: CONFIG, transport), manual_orders=enabled))
    response = client.post("/api/manual-order/modify", json=modify().model_dump(mode="json"))
    assert response.status_code == (422 if enabled else 405)
    assert not calls


def test_real_http_modify_route_with_fake_broker():
    _, calls, transport = actions(orders=[order()])
    client = TestClient(create_app(Service(lambda: CONFIG, transport), manual_orders=True))
    result = client.post("/api/manual-order/modify", json=modify().model_dump(mode="json"), headers=HEADERS).json()
    assert result["ok"] and len(writes(calls)) == 1
    assert "synthetic-token" not in str(result)


def test_batch_rechecks_each_position_and_stops_when_it_changes():
    rows = [position(1), position(2)]

    def write(request):
        rows[1] = position(2, quantity=4)
        return httpx.Response(200, json={"type": "success", "result": {}})

    service, calls, _ = actions(positions=rows, write=write)
    ticket = exits(list(rows))
    result = service.exit_all(ticket)
    assert result["error"] == "EXIT_PARTIAL_OR_UNCONFIRMED"
    assert len(writes(calls)) == 1


@pytest.mark.parametrize("qty", [0, 10001, -10001])
def test_exit_quantity_bounds(qty):
    with pytest.raises(ValueError):
        exits([position(quantity=qty)])


def test_unrecognized_positions_do_not_become_flat():
    transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json={"type": "success", "result": {"unexpected": "schema"}})
    )
    service = OrderActions(lambda: CONFIG, transport)
    result = service.preview_exits()
    assert not result["ok"] and result["error"] == "EXIT_PRECHECK"
