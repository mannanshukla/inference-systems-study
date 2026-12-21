"""Send serial requests to your loopback mock or gateway. Print one row per attempt."""
import argparse
import csv
import http.client
import json
from pathlib import Path
import sys
import time


def probe(port, count, timeout):
    payload = Path(__file__).with_name("request.json").read_bytes()
    csvout = csv.writer(sys.stdout)
    csvout.writerow(["attempt", "status", "latency_ms", "revision", "error"])
    for index in range(1, count + 1):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
        status, revision, error = 0, "", ""
        start = time.perf_counter()
        try:
            conn.request("POST", "/v1/chat/completions", payload, {"Content-Type": "application/json"})
            res = conn.getresponse()
            status = res.status
            revision = json.load(res).get("revision", "")
        except (OSError, http.client.HTTPException, ValueError, AttributeError) as exc:
            error = type(exc).__name__
        finally:
            conn.close()
        csvout.writerow([index, status, round(1000 * (time.perf_counter() - start), 3), revision, error])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=19101)
    parser.add_argument("-n", type=int, default=1)
    parser.add_argument("--timeout", type=float, default=5)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535 or not 1 <= args.n <= 2000 or not 0 < args.timeout <= 60:
        parser.error("Check port, count and timeout.")
    probe(args.port, args.n, args.timeout)
