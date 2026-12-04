import json
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx
import pytest
from symphony_xts_mcp.config import Config
from symphony_xts_mcp.service import Service


@pytest.fixture
def mock_service():
    config = Config(
        marketdata_url="https://broker.example/apibinarymarketdata",
        marketdata_token="example-market-session-not-real",
        interactive_url="https://broker.example/interactive",
        interactive_token="example-account-session-not-real",
        client_id="EXAMPLE-CLIENT",
    )
    calls = []

    def handle(request):
        calls.append(request)
        path = request.url.path
        if path.endswith("/search/instruments"):
            result = [dict(ExchangeSegment=1, ExchangeInstrumentID=2885, Description="EXAMPLE-EQ")]
        elif path.endswith("/instruments/quotes"):
            result = {
                "listQuotes": [
                    json.dumps(
                        {
                            "ExchangeSegment": 1,
                            "ExchangeInstrumentID": 2885,
                            "Touchline": {"LastTradedPrice": 123.5, "PercentChange": 1.2},
                        }
                    )
                ]
            }
        elif path.endswith("/instruments/ohlc"):
            end = int(
                datetime.strptime(request.url.params["endTime"], "%b %d %Y %H%M%S")
                .replace(tzinfo=ZoneInfo("Asia/Kolkata"))
                .timestamp()
            )
            result = {
                "dataReponse": ",".join(
                    f"{end - (100 - i) * 300}|{100 + i}|{101 + i}|{99 + i}|{100 + i}|100|0|" for i in range(100)
                )
            }
        elif path.endswith("/portfolio/holdings"):
            result = {
                "RMSHoldings": {
                    "Holdings": {
                        "TEST-ISIN": {
                            "Symbol": "EXAMPLE",
                            "ExchangeNSEInstrumentId": 2885,
                            "Quantity": 10,
                            "BuyAvgPrice": 100,
                        }
                    }
                }
            }
        elif path.endswith("/portfolio/positions"):
            result = {
                "positionList": [
                    dict(
                        TradingSymbol="EXAMPLE",
                        ExchangeSegment="NSECM",
                        ExchangeInstrumentId="2885",
                        Quantity=10,
                        ProductType="CNC",
                        BuyAveragePrice=100,
                    )
                ]
            }
        elif path.endswith("/user/balance"):
            result = {
                "BalanceList": {
                    "limitHeader": "ALL|ALL|ALL",
                    "limitObject": {
                        "RMSSubLimits": {
                            "cashAvailable": 50000,
                            "marginUtilized": 10000,
                            "netMarginAvailable": 40000,
                            "collateral": 0,
                        }
                    },
                }
            }
        elif path.endswith("/user/profile"):
            result = {
                "ClientID": "EXAMPLE-CLIENT",
                "EmailId": "private@example.invalid",
                "Name": "Example Investor",
                "nested": {"access_token": config.interactive_token},
            }
        elif path.endswith("/orders/trades"):
            result = [
                dict(
                    TradingSymbol="EXAMPLE",
                    ExchangeSegment=1,
                    ExchangeInstrumentID=2885,
                    OrderSide="BUY",
                    LastTradedQuantity=10,
                    LastTradedPrice=100,
                    ExecutionID="TEST-FILL",
                )
            ]
        else:
            result = [
                dict(
                    TradingSymbol="EXAMPLE",
                    ExchangeSegment=1,
                    ExchangeInstrumentID=2885,
                    OrderSide="BUY",
                    OrderQuantity=10,
                    OrderStatus="Filled",
                    OrderPrice=100,
                    AppOrderID="TEST-ORDER",
                )
            ]
        return httpx.Response(200, json={"type": "success", "result": result})

    return Service(lambda: config, httpx.MockTransport(handle)), calls
