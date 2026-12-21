#!/usr/bin/env python3
"""Probe a loopback OpenAI chat stream with synthetic requests. Python 3.10+."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import math
import sys
import time


def attempt(args, index, start):
    body = json.dumps({
        "model": args.model,
        "messages": [{"role": "user", "content": "Count from one to twenty in words."}],
        "temperature": 0, "max_tokens": 32, "stream": True,
        "stream_options": {"include_usage": True},
    })
    connection = http.client.HTTPConnection("127.0.0.1", args.port, timeout=args.timeout)
    before = time.perf_counter()
    row = dict(attempt=index, start_s=round(before - start, 6), unix_ms=time.time_ns() // 1_000_000,
               http=None, first_content_ms=None, output_tokens=None, result="incomplete")
    try:
        connection.request("POST", "/v1/chat/completions", body, {"Content-Type": "application/json"})
        response = connection.getresponse()
        row["http"] = response.status
        if response.status != 200:
            row["result"] = "http_error"
            return row
        for line in response:
            if not line.startswith(b"data:"):
                continue
            data = line[5:].strip()
            if data == b"[DONE]":
                if row["first_content_ms"] is not None:
                    row["result"] = "ok"
                break
            event = json.loads(data)
            if event.get("error"):
                row["result"] = "stream_error"
                break
            if row["first_content_ms"] is None and any(
                    (c.get("delta") or {}).get("content") for c in event.get("choices", [])):
                row["first_content_ms"] = round(1000 * (time.perf_counter() - before), 3)
            count = (event.get("usage") or {}).get("completion_tokens")
            if type(count) is int and count >= 0:
                row["output_tokens"] = count
    except (OSError, http.client.HTTPException, ValueError, AttributeError, TypeError) as error:
        row["result"] = type(error).__name__
    finally:
        connection.close()
        row["elapsed_ms"] = round(1000 * (time.perf_counter() - before), 3)
    return row


def summarize(rows, seconds):
    good = [r for r in rows if r["result"] == "ok"]

    def percentile(field, quantile):
        values = sorted(r[field] for r in good)
        return values[math.ceil(len(values) * quantile) - 1] if values else None

    tokens = [r["output_tokens"] for r in good]
    return dict(attempts=len(rows), successes=len(good), failures=len(rows) - len(good),
                wall_s=round(seconds, 6), p50_first_content_ms=percentile("first_content_ms", .50),
                p95_first_content_ms=percentile("first_content_ms", .95),
                p95_elapsed_ms=percentile("elapsed_ms", .95),
                output_tokens_per_s=round(sum(tokens) / seconds, 3) if tokens and None not in tokens else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True, type=int, help="Local HTTP port")
    parser.add_argument("--model", default="lab", help="Exact served name from /v1/models")
    parser.add_argument("--requests", type=int, default=1)
    parser.add_argument("--concurrency", type=int, default=1)
    parser.add_argument("--interval", type=float, default=0, help="Minimum seconds between serial starts")
    parser.add_argument("--timeout", type=float, default=30, help="Socket timeout in seconds")
    args = parser.parse_args()
    if not (1 <= args.port <= 65535 and 1 <= args.requests <= 2000
            and 1 <= args.concurrency <= min(args.requests, 16)
            and 0 <= args.interval <= 60 and 0 < args.timeout <= 180):
        parser.error("Check port, requests (1-2000), concurrency (1-16), interval (0-60) and timeout (0-180).")
    if args.interval and args.concurrency != 1:
        parser.error("Interval sampling requires concurrency 1.")
    start = time.perf_counter()
    rows = []

    def run(index):
        if rows and args.interval:
            wait = rows[-1]["start_s"] + args.interval - (time.perf_counter() - start)
            if wait > 0:
                time.sleep(wait)
        return attempt(args, index, start)

    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        indices = range(1, args.requests + 1)
        for row in (map(run, indices) if args.interval else pool.map(run, indices)):
            rows.append(row)
            print(json.dumps(row), flush=True)
    summary = summarize(rows, time.perf_counter() - start)
    print(json.dumps({"settings": vars(args), "summary": summary}))
    return 1 if summary["failures"] else 0


if __name__ == "__main__":
    sys.exit(main())
