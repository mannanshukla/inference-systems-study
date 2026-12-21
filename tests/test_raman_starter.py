"""Check the student-facing ZIP as unpacked, including its intentional first failures."""
import csv
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import zipfile

base = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    with zipfile.ZipFile(base / "site/tools/byom.zip") as bundle:
        assert bundle.testzip() is None
        bundle.extractall(root)

    def run(args, cwd=root, expected=0):
        env = dict(os.environ, GOTOOLCHAIN="local", GOPROXY="off", GOWORK="off")
        result = subprocess.run(args, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                text=True, env=env, timeout=90)
        assert result.returncode == expected, result.stdout
        return result.stdout

    python = [sys.executable, "-B"]
    tests = run(python + ["-m", "unittest", "-v"], expected=1)
    assert "Ran 4 tests" in tests and "FAIL: test_empty_messages" in tests and "failures=1" in tests, tests
    go = run(["go", "test", "-v", "-count=1", "./..."], cwd=root / "planner", expected=1)
    assert go.count("PASS: TestPlan/") == 3 and go.count("FAIL: TestPlan/") == 9, go
    assert "FAIL: TestPlan/oversize" in go
    for readers, version in [("C", "0"), ("BC", "1")]:
        result = run(python + ["replicas.py", "--write", "AB", "--read", readers])
        assert "Write acknowledged." in result and "version " + version in result

    spec = importlib.util.spec_from_file_location("worker", root / "worker.py")
    worker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(worker)
    with ThreadingHTTPServer(("127.0.0.1", 0), worker.Worker) as mock:
        mock.revision, mock.delay_ms = "v1", 0
        threading.Thread(target=mock.serve_forever, daemon=True).start()
        for revision, status in [("v1", 200), ("v2", 200), ("broken", 503)]:
            mock.revision = revision
            http = HTTPConnection("127.0.0.1", mock.server_port, timeout=3)
            http.request("GET", "/ready")
            response = http.getresponse()
            assert response.status == status and json.load(response)["revision"] == revision
            http.close()
            results = run(python + ["probe.py", "--port", str(mock.server_port), "-n", "2"])
            rows = list(csv.DictReader(io.StringIO(results)))
            assert len(rows) == 2 and all(row["status"] == str(status) for row in rows)
            if status == 200:
                assert all(row["revision"] == revision for row in rows)
        mock.shutdown()
