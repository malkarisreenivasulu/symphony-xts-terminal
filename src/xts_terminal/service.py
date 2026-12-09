"""Terminal-specific broker compatibility; fixed read routes remain in the shared core."""

from datetime import datetime
from zoneinfo import ZoneInfo

from symphony_xts_mcp.client import BrokerError
from symphony_xts_mcp.models import Instrument
from symphony_xts_mcp.service import Service, parse_ohlc

SEGMENTS = {"NSECM": 1, "NSEFO": 2, "NSECD": 3, "BSECM": 11, "BSEFO": 12, "MCXFO": 51}


def field(row, *names):
    values = {str(k).lower(): v for k, v in row.items()}
    return next((values[n.lower()] for n in names if values.get(n.lower()) is not None), None)


def instrument_row(row):
    if not isinstance(row, dict):
        return None
    segment = field(row, "ExchangeSegment")
    segment = SEGMENTS.get(str(segment).strip().upper(), segment)
    token = field(row, "ExchangeInstrumentID")
    if isinstance(segment, str) and segment.strip().isdigit():
        segment = int(segment)
    if isinstance(token, str) and token.strip().isdigit():
        token = int(token)
    if isinstance(segment, bool) or isinstance(token, bool):
        return None
    try:
        ref = Instrument(exchangeSegment=segment, exchangeInstrumentID=token)
    except (ValueError, TypeError):
        return None
    return {
        **row,
        "ExchangeSegment": ref.exchangeSegment,
        "ExchangeInstrumentID": ref.exchangeInstrumentID,
        "Name": str(field(row, "Name", "TradingSymbol") or ""),
        "DisplayName": str(field(row, "DisplayName", "NameWithSeries", "TradingSymbol", "Name") or token),
        "Description": str(field(row, "Description", "Name") or ""),
        "Series": str(field(row, "Series") or ""),
    }


class TerminalService(Service):
    def __init__(self, *args, history_clock="utc", **kwargs):
        super().__init__(*args, **kwargs)
        if history_clock not in ("utc", "ist-wall"):
            raise ValueError("Choose utc or ist-wall for history_clock.")
        self.history_clock = history_clock

    def search(self, query, limit=20):
        def read(client):
            if not isinstance(query, str) or not 1 <= len(query.strip()) <= 80 or not 1 <= limit <= 50:
                raise ValueError
            raw = client.read("search", params={"searchString": query.strip()})
            if not isinstance(raw, list):
                raise BrokerError("SEARCH_FORMAT", "Instrument search did not return a list.")
            rows = [item for row in raw if (item := instrument_row(row)) is not None]
            if raw and not rows:
                raise BrokerError("SEARCH_FORMAT", "Broker search returned no valid exchange/instrument IDs.")
            q = query.strip().casefold()
            rows.sort(
                key=lambda r: (r["Name"].casefold() != q, r["Series"].upper() != "EQ", r["DisplayName"].casefold())
            )
            return {
                "instruments": rows[:limit],
                "truncated": len(rows) > limit,
                "unsupported_rows": len(raw) - len(rows),
            }

        return self._call(read)

    def history(self, segment, instrument_id, start_seconds, end_seconds, interval="5m"):
        if self.history_clock == "utc":
            return super().history(segment, instrument_id, start_seconds, end_seconds, interval)

        def read(client):
            Instrument(exchangeSegment=segment, exchangeInstrumentID=instrument_id)
            compression = {"1m": "60", "5m": "300", "15m": "900", "30m": "1800", "1h": "3600", "1d": "D"}
            if (
                interval not in compression
                or not isinstance(start_seconds, int)
                or not isinstance(end_seconds, int)
                or not 0 <= start_seconds < end_seconds <= 4102444800
                or end_seconds - start_seconds > 31 * 86400
            ):
                raise ValueError

            def formatted(seconds):
                d = datetime.fromtimestamp(seconds, ZoneInfo("Asia/Kolkata"))
                month = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")[
                    d.month - 1
                ]
                return f"{month} {d.day:02d} {d.year:04d} {d:%H%M%S}"

            raw = client.read(
                "ohlc",
                params={
                    "exchangeSegment": segment,
                    "exchangeInstrumentID": instrument_id,
                    "startTime": formatted(start_seconds),
                    "endTime": formatted(end_seconds),
                    "compressionValue": compression[interval],
                },
            )
            bars = parse_ohlc(raw)
            # Explicit deployment convention, never inferred by fitting a requested window.
            for bar in bars:
                bar["time"] -= 19800
            if any(b["time"] < start_seconds or b["time"] > end_seconds for b in bars):
                raise BrokerError(
                    "TIMESTAMP_MISMATCH", "Converted broker candles fall outside the requested UTC range."
                )
            return {
                "bars": bars,
                "interval": interval,
                "exchange_segment": segment,
                "instrument_id": instrument_id,
                "available": bool(bars),
                "price_units": "Broker JSON price units retained.",
                "history_clock": "ist-wall",
                "warnings": [
                    "Broker IST wall-clock candle epochs converted to UTC by subtracting 19,800 seconds.",
                    "History availability and corporate-action adjustments depend on the broker.",
                ],
            }

        return self._call(read)
