import math

from xts_terminal.normalize import account_view, normalized_rows, number


def test_positions_missing_mtm_is_not_zero_or_inferred():
    result = normalized_rows(
        {
            "positionList": [
                {
                    "TradingSymbol": "TEST",
                    "ExchangeSegment": "NSEFO",
                    "ExchangeInstrumentId": "123",
                    "Quantity": "-50",
                    "BuyAveragePrice": 100,
                    "SellAveragePrice": 105,
                }
            ]
        },
        "positions",
    )
    assert result["supported"]
    row = result["rows"][0]
    assert row["quantity"] == -50
    assert row["pnl"] is None and row["ltp"] is None
    assert row["segment"] == 2 and row["instrument"] == 123


def test_nested_isin_holdings_and_buy_average_are_preserved():
    result = account_view(
        {
            "RMSHoldings": {
                "Holdings": {
                    "TEST-ISIN": {
                        "Symbol": "TEST",
                        "ExchangeNSEInstrumentId": 2885,
                        "HoldingQuantity": 5,
                        "BuyAvgPrice": 200,
                    }
                }
            }
        },
        "holdings",
    )
    row = result["rows"][0]
    assert result["supported"] and len(result["rows"]) == 1
    assert row["symbol"] == "TEST" and row["average"] == 200 and row["quantity"] == 5
    assert row["ltp"] is None


def test_balance_groups_stay_separate_without_missing_zeroes():
    data = {
        "BalanceList": [
            {
                "limitHeader": "GROUP-A",
                "limitObject": {"RMSSubLimits": {"cashAvailable": 100, "netMarginAvailable": 80}},
            },
            {"limitHeader": "GROUP-B", "limitObject": {"RMSSubLimits": {"cashAvailable": 200, "marginUtilized": 0}}},
        ]
    }
    result = account_view(data, "funds")
    assert len(result["limits"]) == 2
    assert result["limits"][0]["cash"] == 100
    assert result["limits"][0]["margin_used"] is None
    assert result["limits"][1]["margin_used"] == 0
    assert result["limits"][1]["available"] is None


def test_unsupported_response_is_distinct_from_empty_account():
    unknown = account_view({"unexpected": "not an empty book"}, "orders")
    empty = account_view([], "orders")
    assert unknown["supported"] is False and unknown["warnings"]
    assert empty["supported"] is True and empty["rows"] == []


def test_invalid_numbers_stay_unknown():
    for value in (None, "", False, float("nan"), float("inf"), "not-a-number"):
        assert number(value) is None
    assert number("0") == 0
    assert math.isfinite(number("-4"))


def test_large_order_ids_remain_strings_and_modify_fields_preserved():
    oid = 12345678901234567890
    row = normalized_rows(
        [{"AppOrderID": oid, "TimeInForce": "DAY", "OrderCategoryType": "NORMAL", "OrderDisclosedQuantity": 0}],
        "orders",
    )["rows"][0]
    assert row["order_id"] == "12345678901234567890"
    assert row["validity"] == "DAY" and row["category"] == "NORMAL" and row["disclosed"] == 0
