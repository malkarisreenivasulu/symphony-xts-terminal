import json
import shutil
import subprocess
from pathlib import Path

import pytest
from symphony_xts_mcp.models import TrendRequest
from symphony_xts_mcp.trend import analyze

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(
    not shutil.which("node"), reason="Node is a development-only requirement for browser study consistency"
)
@pytest.mark.parametrize("slope", [1, -1, 0])
def test_browser_demo_and_backend_studies_agree(slope):
    bars = [
        dict(
            time=1700000000 + i * 300,
            open=500 + i * slope,
            high=501 + i * slope,
            low=499 + i * slope,
            close=500 + i * slope,
            volume=100,
        )
        for i in range(100)
    ]
    expected = analyze(TrendRequest(bars=bars, interval="5m"))
    script = "require('./src/xts_terminal/web/studies.js');const fs=require('fs');const bars=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(globalThis.XTSStudies.calculate(bars,{interval:'5m'})));"
    completed = subprocess.run(
        ["node", "-e", script], input=json.dumps(bars), capture_output=True, text=True, cwd=ROOT, check=True
    )
    actual = json.loads(completed.stdout)
    assert actual["trend"]["state"] == expected["trend"]["state"]
    for key, values in expected["series"].items():
        for a, b in zip(actual["series"][key], values):
            if b is None:
                assert a is None
            else:
                assert a == pytest.approx(b, abs=1e-6)
