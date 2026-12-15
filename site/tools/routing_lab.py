#!/usr/bin/env python3
"""A two-worker routing experiment. Python 3.8+, standard library only.

Timing constants are assumptions for a teaching model. No model or GPU is used.
"""

import argparse
import http.client
import http.server
import math
import time


PROMPT_TOKENS = 1000
FIXED_MS = 20
TOKENS_PER_MS = 10
HOST = "127.0.0.1"


def first_token_ms(wait, cached):
    return wait + FIXED_MS + (PROMPT_TOKENS - cached) / TOKENS_PER_MS


def choose(policy, waits, hints):
    """Use only the information a router has. Break ties by shortest wait, then A."""
    if policy == "queue":
        scores = waits
    elif policy == "prefix":
        scores = [-hint for hint in hints]
    elif policy == "estimate":
        scores = [first_token_ms(wait, hint) for wait, hint in zip(waits, hints)]
    else:
        raise ValueError("Unknown policy")
    return min(range(2), key=lambda i: (scores[i], waits[i], i))


def predict(args):
    waits = [args.wait, 0]
    hints = [args.cached, 0]
    hits = [0, 0] if args.evicted else hints
    picked = choose(args.policy, waits, hints)
    print("One simulated request, 1,000 prompt tokens. All times in ms.")
    print("Worker   Wait   Reported KV   Actual KV   Predicted TTFT   Actual TTFT")
    actual = []
    for i, name in enumerate("AB"):
        expected = first_token_ms(waits[i], hints[i])
        actual.append(first_token_ms(waits[i], hits[i]))
        print(f"{name:6} {waits[i]:6} {hints[i]:13} {hits[i]:11} "
              f"{expected:16.1f} {actual[i]:13.1f}")
    regret = actual[picked] - min(actual)
    print(f"Policy {args.policy} chose {'AB'[picked]}. Extra delay vs fastest: {regret:g} ms.")
    return actual[picked]


def replay(policy, gap, cached, evicted):
    """Replay 200 identical arrival times per policy. One request per worker at once.

    Every fourth prompt is unique. A has the shared prefix pinned unless
    eviction was injected. B never retains it. No rewarming or batching.
    The worker is released after a single output token. No requests are dropped.
    """
    free_at = [0.0, 0.0]
    delays = []
    hits = 0
    for request in range(200):
        arrival = request * gap
        waits = [max(0, t - arrival) for t in free_at]
        hints = [cached if request % 4 != 3 else 0, 0]
        worker = choose(policy, waits, hints)
        reused = 0 if evicted else hints[worker]
        hits += int(reused > 0)
        delay = first_token_ms(waits[worker], reused)
        free_at[worker] = arrival + delay
        delays.append(delay)
    delays.sort()

    def percentile(p):
        return delays[math.ceil(p * len(delays)) - 1]

    return hits, percentile(.50), percentile(.95), sum(d <= 150 for d in delays)


def show_replay(args):
    print(f"Simulation: 200 requests, arrivals every {args.gap} ms. "
          "One output token. No drops.")
    print("Policy       Hits   p50 ms   p95 ms    Within 150 ms")
    for policy in ("queue", "prefix", "estimate"):
        hits, p50, p95, within = replay(policy, args.gap, args.cached, args.evicted)
        print(f"{policy:<10} {hits:6} {p50:8.1f} {p95:8.1f} {within:12}/200")


def serve_once(args):
    """A single-use, loopback-only demonstration of streaming HTTP."""
    delay = predict(args)

    class Handler(http.server.BaseHTTPRequestHandler):
        timeout = 5

        def do_GET(self):
            if self.path != "/stream":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            for i, token in enumerate((b"one", b"two", b"three")):
                time.sleep(delay / 1000 if i == 0 else .04)
                self.wfile.write(token + b"\n")
                self.wfile.flush()

    with http.server.HTTPServer((HOST, args.port), Handler) as server:
        server.timeout = 120
        print(f"Ready at http://{HOST}:{args.port}/stream for one request or 120 seconds.", flush=True)
        server.handle_request()


def measure(port):
    connection = http.client.HTTPConnection(HOST, port, timeout=10)
    try:
        connection.connect()
        start = time.perf_counter()
        connection.request("GET", "/stream")
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Unexpected HTTP status {response.status}")
        print(f"Headers arrived after {1000 * (time.perf_counter() - start):.1f} ms")
        for token in ("one", "two", "three"):
            line = response.readline(64).strip()
            stamp = 1000 * (time.perf_counter() - start)
            if line != token.encode():
                raise RuntimeError("Unexpected stream. Check the lab port and server.")
            print(f"{token} arrived after {stamp:.1f} ms")
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--replay", action="store_true", help="Compare three policies over 200 arrivals")
    mode.add_argument("--serve-once", action="store_true", help="Simulate one HTTP stream, then exit")
    mode.add_argument("--measure", action="store_true", help="Time the local HTTP stream")
    parser.add_argument("--port", type=int, default=18080, help="Loopback port, default 18080")
    parser.add_argument("--wait", type=int, default=40, help="A's queue delay for one request in ms")
    parser.add_argument("--cached", type=int, default=800, help="Prefix tokens reported on A")
    parser.add_argument("--evicted", action="store_true", help="A lost its prefix. The router missed the event.")
    parser.add_argument("--policy", choices=["queue", "prefix", "estimate"], default="estimate")
    parser.add_argument("--gap", type=int, default=60, help="Time between arrivals for replay in ms")
    args = parser.parse_args()
    if not (0 <= args.wait <= 5000 and 0 <= args.cached < PROMPT_TOKENS
            and 1 <= args.gap <= 10000 and 1024 <= args.port <= 65535):
        parser.error("Use wait 0–5000, cached 0–999, gap 1–10000, and port 1024–65535.")
    if args.measure:
        measure(args.port)
    elif args.serve_once:
        serve_once(args)
    elif args.replay:
        show_replay(args)
    else:
        predict(args)


if __name__ == "__main__":
    main()
