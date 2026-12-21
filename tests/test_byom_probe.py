"""Exercise the downloadable client against a CPU-only fake HTTP service."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
import threading


class FakeWorker(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert self.path == "/v1/chat/completions"
        assert body["stream"] and body["max_tokens"] == 32
        mode = body["model"]
        self.send_response(429 if mode == "busy" else 200)
        self.end_headers()
        if mode == "busy":
            return
        if mode == "failed":
            self.wfile.write(b'data: {"error":"private server details"}\n\n')
            return
        self.wfile.write(b'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n')
        if mode != "empty":
            self.wfile.write(b'data: {"choices":[{"delta":{"content":"private text"}}]}\n\n')
        if mode == "ok":
            self.wfile.write(b'data: {"choices":[],"usage":{"completion_tokens":2}}\n\n')
        if mode != "partial":
            self.wfile.write(b'data: [DONE]\n\n')


probe = Path(__file__).resolve().parents[1] / "site/tools/byom_probe.py"
with ThreadingHTTPServer(("127.0.0.1", 0), FakeWorker) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    for mode, expected in [("ok", "ok"), ("unmetered", "ok"), ("busy", "http_error"),
                           ("empty", "incomplete"), ("partial", "incomplete"), ("failed", "stream_error")]:
        command = [sys.executable, "-IB", str(probe), "--model", mode, "--port", str(server.server_port),
                   "--requests", "4", "--timeout", "2"]
        command += ["--interval", "0.01"] if mode == "busy" else ["--concurrency", "2"]
        run = subprocess.run(command, capture_output=True, text=True, timeout=5)
        assert run.returncode == (0 if expected == "ok" else 1), run.stderr
        assert "private" not in run.stdout
        rows = [json.loads(line) for line in run.stdout.splitlines()]
        totals = rows.pop()["summary"]
        assert len(rows) == totals["attempts"] == 4
        assert all(row["result"] == expected for row in rows)
        assert totals["successes"] == (4 if expected == "ok" else 0)
        assert totals["failures"] == 4 - totals["successes"]
        assert (totals["output_tokens_per_s"] is not None) == (mode == "ok")
        assert (totals["p95_first_content_ms"] is None) == (expected != "ok")
        if mode == "busy":
            assert all(row["http"] == 429 for row in rows)
            assert rows[-1]["start_s"] - rows[0]["start_s"] >= .029
    server.shutdown()
