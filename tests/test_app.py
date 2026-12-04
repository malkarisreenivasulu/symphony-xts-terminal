import httpx
import pytest
from starlette.testclient import TestClient
from symphony_xts_mcp.config import Config
from symphony_xts_mcp.service import Service

from xts_terminal.app import create_app


def test_startup_and_static_assets_make_no_broker_calls(mock_service):
    service, calls = mock_service
    client = TestClient(create_app(service))
    assert client.get("/").status_code == 200
    assert 'window.XTS_MODE="local"' in client.get("/runtime.js").text
    for path in ("/terminal.js", "/terminal.css", "/guide.html", "/vendor/openalgo-charts.widget.standalone.js"):
        assert client.get(path).status_code == 200
    assert calls == []
    assert client.get("/credentials.json").status_code == 404
    assert client.get("/../config.py").status_code == 404


@pytest.mark.parametrize("section", ["orders", "trades", "positions", "holdings", "funds", "profile"])
def test_every_account_section_is_a_read_with_private_fields_redacted(mock_service, section):
    service, calls = mock_service
    response = TestClient(create_app(service)).get("/api/account/" + section)
    data = response.json()
    assert response.status_code == 200 and data["ok"] and data["view"]["supported"]
    assert calls[-1].method == "GET"
    assert response.headers["cache-control"] == "no-store"
    assert "example-account-session-not-real" not in response.text
    assert "private@example.invalid" not in response.text
    assert "EXAMPLE-CLIENT" not in response.text


def test_missing_config_never_becomes_demo_data():
    client = TestClient(create_app(Service(lambda: Config())))
    result = client.get("/api/account/positions").json()
    assert result["ok"] is False and result["error"] == "NOT_CONFIGURED"
    assert "Sample Investor" not in str(result)


def test_partial_overview_does_not_discard_successful_sections(mock_service):
    service, _ = mock_service
    original = service.account
    service.account = lambda operation, day="NetWise": (
        {"ok": False, "error": "TEST_ERROR", "message": "Unavailable"}
        if operation == "positions"
        else original(operation, day)
    )
    result = TestClient(create_app(service)).get("/api/overview").json()
    assert not result["sections"]["positions"]["ok"]
    assert result["sections"]["holdings"]["ok"] and result["sections"]["funds"]["ok"]


def test_quotes_search_history_and_analysis(mock_service):
    service, calls = mock_service
    client = TestClient(create_app(service))
    assert client.get("/api/search?q=EXAMPLE").json()["ok"]
    assert client.post("/api/quotes", json=[{"exchangeSegment": 1, "exchangeInstrumentID": 2885}]).json()["ok"]
    result = client.get("/api/history?segment=1&instrument=2885&interval=5m&days=10").json()
    assert result["ok"] and len(result["analysis"]["bars"]) == 100
    analysis = client.post(
        "/api/analyze", json={"bars": result["analysis"]["bars"], "interval": "5m", "ma_fast": 10}
    ).json()
    assert analysis["ok"] and analysis["data"]["latest"]["ma_fast"] is not None
    assert client.get("/api/history?segment=1&instrument=2885&days=100").status_code == 422
    assert client.post("/api/quotes", json=[]).status_code == 422
    assert (
        client.post(
            "/api/quotes", json=[{"exchangeSegment": 1, "exchangeInstrumentID": 2885, "orderSide": "BUY"}]
        ).status_code
        == 422
    )
    assert client.post("/api/analyze", json={"bars": []}).status_code == 422


@pytest.mark.parametrize(
    "method,path",
    [
        ("post", "/api/account/orders"),
        ("delete", "/api/account/positions"),
        ("put", "/api/account/holdings"),
        ("post", "/api/placeorder"),
    ],
)
def test_no_execution_routes(mock_service, method, path):
    service, calls = mock_service
    response = getattr(TestClient(create_app(service)), method)(path)
    assert response.status_code in (404, 405)
    assert calls == []


def test_http_errors_are_safe(mock_service):
    service, _ = mock_service
    service.transport = httpx.MockTransport(
        lambda request: httpx.Response(401, json={"description": "example-account-session-not-real"})
    )
    result = TestClient(create_app(service)).get("/api/account/profile")
    assert result.json()["error"] == "SESSION_OR_PERMISSION"
    assert "example-account-session-not-real" not in result.text


def test_non_finite_broker_values_fail_safely(mock_service):
    service, _ = mock_service
    service.account = lambda *args: {"ok": True, "data": {"bad_value": float("nan")}}
    result = TestClient(create_app(service)).get("/api/account/funds")
    assert result.status_code == 502
    assert result.json()["error"] == "INVALID_BROKER_DATA"
