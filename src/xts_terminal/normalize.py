"""Explicit UI adapters; missing fields stay unknown and raw sanitized data remains inspectable."""

from __future__ import annotations

import math

SEGMENTS = {
    "NSECM": 1,
    "NSEFO": 2,
    "NSECD": 3,
    "NSECO": 4,
    "BSECM": 11,
    "BSEFO": 12,
    "BSECD": 13,
    "NCDEX": 21,
    "MCXFO": 51,
}


def pick(row, *names):
    if not isinstance(row, dict):
        return None
    folded = {str(k).lower(): v for k, v in row.items()}
    for name in names:
        value = folded.get(name.lower())
        if value is not None and value != "":
            return value
    return None


def number(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        value = float(value)
        return value if math.isfinite(value) else None
    except (ValueError, TypeError):
        return None


def records(data, section):
    if isinstance(data, list) and all(isinstance(row, dict) for row in data):
        return data, True
    if not isinstance(data, dict):
        return [], False
    aliases = {
        "orders": ["orderList", "orders"],
        "trades": ["tradeList", "trades"],
        "positions": ["positionList", "positions"],
        "holdings": ["holdingList", "holdings"],
    }[section]
    for key in aliases:
        candidate = pick(data, key)
        if isinstance(candidate, list) and all(isinstance(row, dict) for row in candidate):
            return candidate, True
    if section == "holdings":
        candidate = pick(data, "RMSHoldings")
        if isinstance(candidate, dict):
            candidate = pick(candidate, "Holdings")
            if isinstance(candidate, dict) and all(isinstance(row, dict) for row in candidate.values()):
                return [dict(row, reference=key) for key, row in candidate.items()], True
    return [], False


def normalized_rows(data, section):
    source, supported = records(data, section)
    out = []
    for row in source:
        raw_segment = pick(row, "ExchangeSegment")
        segment = SEGMENTS.get(str(raw_segment).upper(), number(raw_segment))
        instrument = number(pick(row, "ExchangeInstrumentID", "ExchangeInstrumentId"))
        if section == "holdings" and instrument is None:
            instrument = number(pick(row, "ExchangeNSEInstrumentId"))
            segment = 1 if instrument is not None else segment
        out.append(
            dict(
                symbol=pick(row, "TradingSymbol", "Symbol", "Name", "Description", "ISIN", "reference"),
                segment=segment,
                instrument=instrument,
                product=pick(row, "ProductType", "Product"),
                side=pick(row, "OrderSide", "TransactionType"),
                status=pick(row, "OrderStatus", "Status"),
                type=pick(row, "OrderType"),
                time=pick(row, "OrderGeneratedDateTime", "ExchangeTransactTime", "LastUpdateDateTime", "TradeTime"),
                order_id=str(pick(row, "AppOrderID", "OrderID"))
                if pick(row, "AppOrderID", "OrderID") is not None
                else None,
                validity=pick(row, "TimeInForce"),
                category=pick(row, "OrderCategoryType"),
                disclosed=number(pick(row, "OrderDisclosedQuantity")),
                trade_id=pick(row, "ExecutionID", "TradeID"),
                quantity=number(pick(row, "Quantity", "OrderQuantity", "LastTradedQuantity", "HoldingQuantity")),
                filled=number(pick(row, "CumulativeQuantity", "TradedQuantity")),
                price=number(pick(row, "OrderPrice", "LastTradedPrice", "TradePrice")),
                average=number(pick(row, "OrderAverageTradedPrice", "BuyAvgPrice", "BuyAveragePrice", "AveragePrice")),
                ltp=number(pick(row, "LastTradedPrice", "LTP", "MarketPrice")),
                buy_average=number(pick(row, "BuyAveragePrice", "BuyAvgPrice")),
                sell_average=number(pick(row, "SellAveragePrice")),
                pnl=number(pick(row, "MTM", "UnrealizedMTM", "UnrealizedPnL")),
                realized=number(pick(row, "RealizedMTM", "RealizedPnL")),
                isin=pick(row, "ISIN"),
            )
        )
    return dict(
        rows=out,
        supported=supported,
        warnings=[]
        if supported
        else [
            "This broker response needs an additional table adapter. Inspect the sanitized raw response; no empty-account conclusion is implied."
        ],
    )


def flatten(value, prefix=""):
    rows = []
    if isinstance(value, dict):
        for key, nested in value.items():
            rows.extend(flatten(nested, f"{prefix}.{key}" if prefix else str(key)))
    elif isinstance(value, list):
        for index, nested in enumerate(value):
            rows.extend(flatten(nested, f"{prefix}[{index}]"))
    else:
        rows.append(dict(field=prefix, value=value))
    return rows


def account_view(data, section):
    if section in ("orders", "trades", "positions", "holdings"):
        return normalized_rows(data, section)
    if section == "profile":
        return dict(
            rows=flatten(data),
            supported=isinstance(data, (dict, list)),
            warnings=["Common identifiers and contact fields are redacted by the shared XTS client."],
        )
    # Limit groups are retained separately; never add cash across overlapping groups.
    groups = pick(data, "BalanceList")
    groups = groups if isinstance(groups, list) else [groups] if isinstance(groups, dict) else []
    limits = []
    for group in groups:
        limit = pick(group, "limitObject")
        sub = pick(limit, "RMSSubLimits")
        sub = sub if isinstance(sub, dict) else {}
        limits.append(
            dict(
                group=pick(group, "limitHeader"),
                cash=number(pick(sub, "cashAvailable")),
                margin_used=number(pick(sub, "marginUtilized")),
                available=number(pick(sub, "netMarginAvailable")),
                collateral=number(pick(sub, "collateral")),
            )
        )
    return dict(
        rows=flatten(data),
        limits=limits,
        supported=bool(groups),
        warnings=["Balance groups may overlap. Values are broker-reported; groups are not summed."]
        if groups
        else ["Unrecognized balance groups. The sanitized raw fields remain available."],
    )
