"""Verify a built wheel in a clean environment outside this checkout."""

import os
import subprocess
import sys
import tempfile
import venv
from pathlib import Path

SMOKE = r"""
import subprocess,sys
from pathlib import Path
from starlette.testclient import TestClient
from symphony_xts_mcp.config import Config
from symphony_xts_mcp.service import Service
from xts_terminal.app import create_app,ASSETS
assert (ASSETS/'shots/overview.png').is_file()
assert (ASSETS/'vendor/LICENSE').is_file()
client=TestClient(create_app(Service(lambda:Config())))
assert client.get('/').status_code==200
assert 'local' in client.get('/runtime.js').text
assert client.get('/api/account/profile').json()['error']=='NOT_CONFIGURED'
assert subprocess.check_output([sys.executable,'-m','xts_terminal','--version'],text=True).strip()=='0.1.0'
print('Fresh-wheel check passed: packaged UI/screenshots, CLI, offline backend and no demo account fallback.')
"""
wheel = Path(sys.argv[1]).resolve(strict=True)
env = {k: v for k, v in os.environ.items() if not k.startswith("XTS_") and k not in ("PYTHONPATH", "PYTHONHOME")}
with tempfile.TemporaryDirectory(prefix="xts-terminal-install-") as temporary:
    folder = Path(temporary)
    venv.create(folder / "venv", with_pip=True)
    python = folder / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    subprocess.run([str(python), "-m", "pip", "install", str(wheel), "--quiet"], check=True, env=env)
    subprocess.run([str(python), "-c", SMOKE], check=True, cwd=folder, env=env, timeout=90)
