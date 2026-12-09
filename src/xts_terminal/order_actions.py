"""User-confirmed modifications and native square-off requests; no autonomous actions."""

import threading
from decimal import Decimal
from typing import Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from symphony_xts_mcp.client import Client
from symphony_xts_mcp.config import load

from .normalize import pick, records

SEGMENTS = {1: "NSECM", 2: "NSEFO", 3: "NSECD", 11: "BSECM", 12: "BSEFO", 51: "MCXFO"}
TERMINAL = {"filled", "complete", "cancelled", "canceled", "rejected", "expired"}
OPEN = {"new", "open", "replaced", "partiallyfilled"}


def status(value):
    return str(value or "").lower().replace(" ", "").replace("_", "").replace("-", "")


def integer(value):
    if isinstance(value, bool):
        raise ValueError("Invalid quantity or identifier.")
    number = Decimal(str(value))
    if not number.is_finite() or number != number.to_integral_value():
        raise ValueError("Invalid quantity or identifier.")
    return int(number)


def segment(value):
    named = {v: k for k, v in SEGMENTS.items()}
    return named.get(str(value).upper()) or integer(value)


class Reference(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    symbol: str = Field(min_length=1, max_length=100)
    segment: Literal[1, 2, 3, 11, 12, 51]
    instrument: int = Field(gt=0, le=2147483647, strict=True)
    product: Literal["MIS", "CNC", "NRML"]

    @field_validator("segment", mode="before")
    @classmethod
    def numeric_segment(cls, value):
        if isinstance(value, bool):
            raise ValueError("Use an exchange segment, not a boolean.")
        return value


class OpenOrder(Reference):
    order_id: str = Field(pattern=r"^[0-9]{1,32}$")
    side: Literal["BUY", "SELL"]
    quantity: int = Field(gt=0, strict=True)
    filled: int = Field(ge=0, strict=True)
    price: Decimal = Field(ge=Decimal("0.000001"))
    disclosed: int = Field(ge=0, strict=True)


class Position(Reference):
    quantity: int = Field(strict=True)

    @field_validator("quantity")
    @classmethod
    def bounded_nonzero(cls, value):
        if value == 0 or abs(value) > 10000:
            raise ValueError("Exit supports 1–10,000 units per position.")
        return value


class Confirmed(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    confirmed: Literal[True]

    @field_validator("confirmed", mode="before")
    @classmethod
    def explicit(cls, value):
        if value is not True:
            raise ValueError("Explicit confirmation required.")
        return value


class ModifyTicket(Confirmed):
    expected: OpenOrder
    quantity: int = Field(gt=0, le=10000, strict=True)
    limit_price: Decimal = Field(ge=Decimal("0.000001"), allow_inf_nan=False)

    @model_validator(mode="after")
    def valid_remaining(self):
        if self.quantity <= self.expected.filled or self.quantity < self.expected.disclosed:
            raise ValueError("Total quantity must exceed filled units and cover disclosed units.")
        if self.limit_price * self.quantity > Decimal("1000000"):
            raise ValueError("Limit value exceeds 1,000,000 INR.")
        return self


class ExitTicket(Confirmed):
    positions: list[Position] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def unique(self):
        keys = [position_key(p) for p in self.positions]
        if len(set(keys)) != len(keys):
            raise ValueError("Duplicate positions require reconciliation.")
        return self


def position_key(row):
    return row.segment, row.instrument, row.product


def open_order(row):
    if (
        status(pick(row, "OrderStatus")) not in OPEN
        or status(pick(row, "OrderType")) != "limit"
        or str(pick(row, "TimeInForce")).upper() != "DAY"
        or str(pick(row, "OrderCategoryType")).upper() != "NORMAL"
    ):
        raise ValueError("Only open normal LIMIT DAY orders can be modified.")
    return OpenOrder(
        order_id=str(pick(row, "AppOrderID")),
        symbol=pick(row, "TradingSymbol", "Symbol"),
        segment=segment(pick(row, "ExchangeSegment")),
        instrument=integer(pick(row, "ExchangeInstrumentID")),
        product=str(pick(row, "ProductType")).upper(),
        side=str(pick(row, "OrderSide")).upper(),
        quantity=integer(pick(row, "OrderQuantity")),
        filled=integer(pick(row, "CumulativeQuantity")),
        price=pick(row, "OrderPrice"),
        disclosed=integer(pick(row, "OrderDisclosedQuantity")),
    )


class OrderActions:
    def __init__(self, loader=load, transport=None):
        self.loader, self.transport = loader, transport
        self.lock = threading.Lock()
        self.requests = {}

    def read(self, config, operation, **params):
        result = Client(config, self.transport).read(operation, params={"clientID": config.client_id, **params})
        rows, supported = records(result, operation)
        if not supported:
            raise ValueError("Unsupported broker snapshot. No changes sent.")
        return rows

    def positions(self, config):
        output = []
        for row in self.read(config, "positions", dayOrNet="NetWise"):
            qty = integer(pick(row, "Quantity"))
            if qty == 0:
                continue
            output.append(
                Position(
                    symbol=pick(row, "TradingSymbol", "Symbol"),
                    segment=segment(pick(row, "ExchangeSegment")),
                    instrument=integer(pick(row, "ExchangeInstrumentID")),
                    product=str(pick(row, "ProductType")).upper(),
                    quantity=qty,
                )
            )
        keys = [position_key(p) for p in output]
        if len(set(keys)) != len(keys) or len(output) > 50:
            raise ValueError("Ambiguous or oversized position snapshot. Use broker terminal.")
        return output

    def no_open_orders(self, config, positions):
        refs = {(p.segment, p.instrument) for p in positions}
        for row in self.read(config, "orders"):
            if status(pick(row, "OrderStatus")) in TERMINAL:
                continue
            ref = segment(pick(row, "ExchangeSegment")), integer(pick(row, "ExchangeInstrumentID"))
            if ref in refs:
                raise ValueError(
                    "Working orders exist for a position. Resolve them in the broker terminal before Exit all; nothing is automatically cancelled."
                )

    def preview_exits(self):
        try:
            config = self.loader()
            positions = self.positions(config)
            self.no_open_orders(config, positions)
            return {"ok": True, "data": {"positions": [p.model_dump() for p in positions], "view": "NetWise"}}
        except Exception:
            return {
                "ok": False,
                "error": "EXIT_PRECHECK",
                "message": "Could not verify eligible net positions without working orders. Refresh Positions and resolve pending orders in the broker terminal. No exit request sent.",
            }

    def once(self, kind, ticket, action):
        try:
            config = self.loader()
        except Exception:
            return {"ok": False, "error": "CONFIGURATION", "message": "Check the private Interactive configuration."}
        if not config.interactive_url or not config.interactive_token or not config.client_id:
            return {
                "ok": False,
                "error": "NOT_CONFIGURED",
                "message": "Configure a current Interactive session and client ID.",
            }
        key = str(ticket.request_id)
        fingerprint = kind, ticket.model_dump_json(), config.interactive_url, config.client_id
        with self.lock:
            prior = self.requests.get(key)
            if prior:
                if prior[0] != fingerprint:
                    return {
                        "ok": False,
                        "error": "REQUEST_CONFLICT",
                        "message": "Request ID already used. Refresh and review again.",
                    }
                return prior[1]
            if len(self.requests) >= 1000:
                return {
                    "ok": False,
                    "error": "SESSION_LIMIT",
                    "message": "Session record limit reached. Reconcile before restarting.",
                }
            self.requests[key] = (
                fingerprint,
                {"ok": False, "error": "ACTION_PENDING", "message": "Action pending. No duplicate request sent."},
            )
        try:
            result = action(config)
        except Exception:
            result = {
                "ok": False,
                "error": "ACTION_UNCONFIRMED",
                "message": "Action unconfirmed or rejected. Check broker orders and positions before any new action. No automatic retry sent.",
            }
        with self.lock:
            self.requests[key] = fingerprint, result
        return result

    def write(self, config, path, payload):
        with httpx.Client(timeout=15, follow_redirects=False, transport=self.transport) as client:
            response = client.put(
                config.interactive_url.rstrip("/") + path,
                headers={"Authorization": config.interactive_token},
                json=payload,
            )
        if not 200 <= response.status_code < 300 or len(response.content) > 1024 * 1024:
            raise ValueError("Unconfirmed broker write.")
        data = response.json()
        if not isinstance(data, dict) or data.get("type") != "success":
            raise ValueError("Unconfirmed broker write.")
        return data.get("result")

    def modify(self, ticket):
        def action(config):
            try:
                matches = [
                    r for r in self.read(config, "orders") if str(pick(r, "AppOrderID")) == ticket.expected.order_id
                ]
                if len(matches) != 1 or open_order(matches[0]) != ticket.expected:
                    raise ValueError("Order changed.")
            except Exception:
                return {
                    "ok": False,
                    "error": "ORDER_CHANGED",
                    "message": "Order changed, filled, closed or is not an eligible normal LIMIT DAY order. Refresh and review again; no modification sent.",
                }
            old = ticket.expected
            result = self.write(
                config,
                "/orders",
                {
                    "appOrderID": int(old.order_id),
                    "modifiedProductType": old.product,
                    "modifiedOrderType": "LIMIT",
                    "modifiedOrderQuantity": ticket.quantity,
                    "modifiedDisclosedQuantity": old.disclosed,
                    "modifiedLimitPrice": float(ticket.limit_price),
                    "modifiedStopPrice": 0,
                    "modifiedTimeInForce": "DAY",
                    "orderUniqueIdentifier": ticket.request_id.hex[:20],
                    "clientID": config.client_id,
                },
            )
            if not isinstance(result, dict) or str(result.get("AppOrderID")) != old.order_id:
                raise ValueError("Modification acknowledgement missing.")
            return {
                "ok": True,
                "data": {"order_id": old.order_id, "status": "MODIFICATION_ACKNOWLEDGED"},
                "message": "Modification acknowledged, not a fill. Refresh the broker order book.",
            }

        return self.once("modify", ticket, action)

    def exit_all(self, ticket):
        def action(config):
            try:
                current = self.positions(config)
                if {position_key(p): p for p in current} != {position_key(p): p for p in ticket.positions}:
                    raise ValueError("Positions changed.")
                self.no_open_orders(config, current)
            except Exception:
                return {
                    "ok": False,
                    "error": "POSITIONS_CHANGED",
                    "message": "Positions changed or working orders exist. Refresh and review again; no exit request sent.",
                }
            results = []
            for position in ticket.positions:
                try:
                    fresh = {position_key(p): p for p in self.positions(config)}
                    if fresh.get(position_key(position)) != position:
                        raise ValueError("Position changed during exit batch.")
                    self.no_open_orders(config, [position])
                    self.write(
                        config,
                        "/portfolio/squareoff",
                        {
                            "exchangeSegment": SEGMENTS[position.segment],
                            "exchangeInstrumentID": position.instrument,
                            "productType": position.product,
                            "squareoffMode": "Netwise",
                            "positionSquareOffQuantityType": "ExactQty",
                            "squareOffQtyValue": abs(position.quantity),
                            "blockOrderSending": False,
                            "cancelOrders": False,
                            "clientID": config.client_id,
                        },
                    )
                    results.append({"symbol": position.symbol, "status": "EXIT_REQUEST_ACKNOWLEDGED"})
                except Exception:
                    results.append({"symbol": position.symbol, "status": "UNCONFIRMED_OR_CHANGED"})
                    return {
                        "ok": False,
                        "error": "EXIT_PARTIAL_OR_UNCONFIRMED",
                        "data": {"results": results, "remaining": len(ticket.positions) - len(results)},
                        "message": "Exit batch stopped. Earlier requests may be active. Reconcile broker orders and net positions; do not repeat the batch.",
                    }
            return {
                "ok": True,
                "data": {"results": results, "status": "EXIT_REQUESTS_ACKNOWLEDGED"},
                "message": "Exit requests acknowledged. This does not confirm fills or a flat account. Refresh net positions and order book.",
            }

        return self.once("exit_all", ticket, action)
