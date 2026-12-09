"""Opt-in, user-confirmed LIMIT orders. No strategies, polling or automatic retries."""

import threading
from decimal import Decimal
from typing import Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from symphony_xts_mcp.config import ConfigError, load


class ManualTicket(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request_id: UUID
    confirmed: Literal[True]
    symbol: str = Field(min_length=1, max_length=100)
    exchange_segment: Literal[1, 2, 3, 11, 12, 51]
    instrument_id: int = Field(gt=0, le=2147483647, strict=True)
    side: Literal["BUY", "SELL"]
    quantity: int = Field(gt=0, le=10000, strict=True)
    limit_price: Decimal = Field(ge=Decimal("0.000001"))
    product: Literal["MIS", "CNC", "NRML"] = "MIS"

    @field_validator("confirmed", "exchange_segment", mode="before")
    @classmethod
    def strict_confirmation_and_segment(cls, value, info):
        if info.field_name == "confirmed" and value is not True:
            raise ValueError("Explicit confirmation is required.")
        if info.field_name == "exchange_segment" and isinstance(value, bool):
            raise ValueError("Use a numeric exchange segment.")
        return value

    @model_validator(mode="after")
    def value_limit(self):
        if self.limit_price * self.quantity > Decimal("1000000"):
            raise ValueError("Order limit value exceeds 1,000,000 INR.")
        return self


class ManualOrders:
    def __init__(self, loader=load, transport=None):
        self.loader, self.transport = loader, transport
        self.lock = threading.Lock()
        self.requests = {}

    def place(self, ticket):
        try:
            config = self.loader()
        except ConfigError:
            return {"ok": False, "error": "CONFIGURATION", "message": "Check your private broker configuration."}
        if not config.interactive_url or not config.interactive_token or not config.client_id:
            return {
                "ok": False,
                "error": "NOT_CONFIGURED",
                "message": "Configure the Interactive session and client ID.",
            }
        key = str(ticket.request_id)
        # Same UUID cannot represent different orders or a different session/account.
        fingerprint = (ticket.model_dump_json(), config.interactive_url, config.client_id)
        with self.lock:
            prior = self.requests.get(key)
            if prior:
                if prior[0] != fingerprint:
                    return {
                        "ok": False,
                        "error": "REQUEST_CONFLICT",
                        "message": "Review a new ticket; this request ID was already used.",
                    }
                return prior[1].copy()
            if len(self.requests) >= 1000:
                return {
                    "ok": False,
                    "error": "SESSION_LIMIT",
                    "message": "Order-session record limit reached. Reconcile broker orders before restarting.",
                }
            pending = {
                "ok": False,
                "error": "SUBMISSION_PENDING",
                "message": "Submission already started. Check the broker order book; no retry was sent.",
            }
            self.requests[key] = (fingerprint, pending)
        payload = {
            "exchangeSegment": {1: "NSECM", 2: "NSEFO", 3: "NSECD", 11: "BSECM", 12: "BSEFO", 51: "MCXFO"}[
                ticket.exchange_segment
            ],
            "exchangeInstrumentID": ticket.instrument_id,
            "productType": ticket.product,
            "orderType": "LIMIT",
            "orderSide": ticket.side,
            "timeInForce": "DAY",
            "disclosedQuantity": 0,
            "orderQuantity": ticket.quantity,
            "limitPrice": float(ticket.limit_price),
            "stopPrice": 0,
            "orderUniqueIdentifier": ticket.request_id.hex[:20],
            "clientID": config.client_id,
        }
        # Any transport/error result is uncertain: do not claim the broker did not receive it.
        result = {
            "ok": False,
            "error": "SUBMISSION_UNCONFIRMED",
            "message": "Submission unconfirmed or rejected. Check the broker order book before any new order. No automatic retry was sent.",
        }
        try:
            with httpx.Client(timeout=15, follow_redirects=False, transport=self.transport) as client:
                response = client.post(
                    config.interactive_url.rstrip("/") + "/orders",
                    headers={"Authorization": config.interactive_token},
                    json=payload,
                )
                if 200 <= response.status_code < 300 and len(response.content) <= 1024 * 1024:
                    data = response.json()
                    body = data.get("result") if isinstance(data, dict) else None
                    oid = body.get("AppOrderID") if isinstance(body, dict) else None
                    if (
                        isinstance(data, dict)
                        and data.get("type") == "success"
                        and isinstance(oid, (str, int))
                        and not isinstance(oid, bool)
                        and str(oid).strip()
                    ):
                        result = {
                            "ok": True,
                            "data": {"order_id": str(oid), "status": "ACKNOWLEDGED"},
                            "message": "Broker acknowledged the order. Check the order book for rejection, pending status or fills.",
                        }
        except (httpx.HTTPError, ValueError, TypeError):
            pass
        with self.lock:
            self.requests[key] = (fingerprint, result)
        return result.copy()
