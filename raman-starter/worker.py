"""Raman CPU fixture. The empty-message test fails intentionally on Day 1."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import time


CATALOG = json.loads(Path(__file__).with_name("catalog.json").read_text())["lab"]
MAX_BYTES = 16384


def error(status, message):
    return status, {"error": {"message": message}}


def chat(body, revision):
    if not isinstance(body, dict) or body.get("model") != "lab":
        return error(400, "expected model lab")
    # Day 1: validate body.get("messages") here.
    # Day 2: reject streaming and add tests for the other invalid inputs.
    if not CATALOG[revision]["ready"]:
        return error(503, "model unavailable")
    message = {"role": "assistant", "content": "hello from " + revision}
    return 200, {"model": "lab", "revision": revision, "choices": [{"message": message}]}


class Worker(BaseHTTPRequestHandler):
    def send_json(self, status, reply):
        data = json.dumps(reply).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            self.log_message("client disconnected")

    def do_GET(self):
        revision = self.server.revision
        if self.path == "/ready":
            ready = CATALOG[revision]["ready"]
            self.send_json(200 if ready else 503, {"ready": ready, "revision": revision})
        elif self.path == "/v1/models":
            self.send_json(200, {"data": [{"id": "lab", "revision": revision}]})
        else:
            self.send_json(*error(404, "unknown route"))

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            return self.send_json(*error(404, "unknown route"))
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BYTES:
                return self.send_json(*error(413, "missing or invalid length"))
            body = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            return self.send_json(*error(400, "invalid JSON"))
        time.sleep(self.server.delay_ms / 1000)
        self.send_json(*chat(body, self.server.revision))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", choices=CATALOG, default="v1")
    parser.add_argument("--port", type=int, default=19101)
    parser.add_argument("--container", action="store_true")
    parser.add_argument("--delay-ms", type=int, default=0)
    args = parser.parse_args()
    if not 0 <= args.delay_ms <= 60000 or not 1 <= args.port <= 65535:
        parser.error("Check port and delay.")
    address = "0.0.0.0" if args.container else "127.0.0.1"
    with ThreadingHTTPServer((address, args.port), Worker) as server:
        server.revision, server.delay_ms = args.revision, args.delay_ms
        print(f"Mock {args.revision} listening on {address}:{args.port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
