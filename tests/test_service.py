from datetime import datetime, timezone

import httpx
import pytest
from starlette.testclient import TestClient
from symphony_xts_mcp.config import Config

from xts_terminal.app import create_app
from xts_terminal.service import TerminalService, instrument_row


@pytest.mark.parametrize("segment", ["NSECM", "nsecm", "1", 1])
def test_instrument_case_and_string_ids(segment):
    row = instrument_row({"exchangeSegment": segment, "ExchangeInstrumentId": "14977", "TradingSymbol": "EXAMPLE"})
    assert row["ExchangeSegment"] == 1
    assert row["ExchangeInstrumentID"] == 14977
    assert row["DisplayName"] == "EXAMPLE"


@pytest.mark.parametrize("token", [None, "", "bad", "1.5", 0, -1, True, 2147483648])
def test_invalid_instrument_ids_not_offered(token):
    assert instrument_row({"ExchangeSegment": "NSECM", "ExchangeInstrumentID": token}) is None


def service_with(result, clock="utc"):
    config = Config(marketdata_url="https://broker.example/marketdata", marketdata_token="synthetic-session")
    return TerminalService(
        lambda: config,
        httpx.MockTransport(lambda request: httpx.Response(200, json={"type": "success", "result": result})),
        history_clock=clock,
    )


def test_exact_equity_match_survives_search_limit():
    rows = [
        {
            "ExchangeSegment": 2,
            "ExchangeInstrumentID": n + 1,
            "Name": "EXAMPLE",
            "DisplayName": f"EXAMPLE FUT {n}",
            "Series": "FUTSTK",
        }
        for n in range(30)
    ]
    rows.append({"ExchangeSegment": "NSECM", "ExchangeInstrumentId": "14977", "Name": "EXAMPLE", "Series": "EQ"})
    result = service_with(rows).search("example", limit=20)
    assert result["ok"]
    assert result["data"]["instruments"][0]["ExchangeInstrumentID"] == 14977
    assert result["data"]["truncated"]


def test_unmappable_search_is_not_an_empty_account():
    result = service_with([{"Name": "EXAMPLE"}]).search("example")
    assert not result["ok"] and result["error"] == "SEARCH_FORMAT"


def history_case(offset, clock):
    end = int(datetime(2026, 12, 9, 5, 0, tzinfo=timezone.utc).timestamp())
    start = end - 3600
    raw = {"dataReponse": ",".join(f"{start + n * 300 + offset}|100|101|99|100|25|0|" for n in range(1, 11))}
    return service_with(raw, clock).history(1, 14977, start, end, "5m"), start


def test_explicit_jainam_clock_converts_once():
    result, start = history_case(19800, "ist-wall")
    assert result["ok"]
    assert result["data"]["bars"][0]["time"] == start + 300
    assert result["data"]["bars"][0]["close"] == 100
    assert result["data"]["history_clock"] == "ist-wall"


def test_default_utc_clock_preserved():
    result, start = history_case(0, "utc")
    assert result["ok"] and result["data"]["bars"][0]["time"] == start + 300


@pytest.mark.parametrize("offset,clock", [(19800, "utc"), (0, "ist-wall"), (25000, "ist-wall")])
def test_clock_mismatch_stays_an_error(offset, clock):
    result, _ = history_case(offset, clock)
    assert not result["ok"] and result["error"] == "TIMESTAMP_MISMATCH"


def test_empty_jainam_history_remains_empty():
    result = service_with({"dataReponse": ""}, "ist-wall").history(1, 1, 100000, 101000)
    assert result["ok"] and result["data"]["bars"] == []


def test_unsupported_clock_rejected():
    with pytest.raises(ValueError):
        TerminalService(history_clock="guess")


def test_service_adapter_used_by_http_search():
    service = service_with([{"exchangeSegment": "NSECM", "exchangeInstrumentId": "14977", "Name": "EXAMPLE"}])
    result = TestClient(create_app(service)).get("/api/search?q=EXAMPLE").json()
    assert result["ok"] and result["data"]["instruments"][0]["ExchangeSegment"] == 1
