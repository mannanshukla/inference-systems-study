"""Summarize complete, paired GPU trials only. Usage: python summarize.py trials.jsonl"""
import argparse
import json
import math
from pathlib import Path

from bench import CAPS


def summarize(rows):
    if not rows or any(r["mode"] != "gpu" for r in rows):
        raise ValueError("Expected GPU trials. CPU smoke runs are for correctness only.")
    pairs = {(r["trial"], r["cap"]) for r in rows}
    n = max(r["trial"] for r in rows)
    if len(pairs) != len(rows) or pairs != {(i, k) for k in CAPS for i in range(1, n+1)}:
        raise ValueError("Incomplete or duplicate trials. Retain failures in your report.")
    targets = {(r["ttft_target_ms"], r["gap_target_ms"]) for r in rows}
    if len(targets) != 1:
        raise ValueError("Run with the same deadlines throughout.")
    print(f"{n} trials per cap. TTFT and gap targets (ms): {targets.pop()}")
    if n < 20:
        print("Pilot only. With fewer than 20 trials, nearest-rank p95 is the maximum.")
    if len({r["output_sha256"] for r in rows}) > 1:
        print("Output mismatch. Diagnose the first divergent token before claiming a win.")
    print("cap   worst gap ms   new TTFT ms   output tok/s   goodput req/s   met/total")
    print("       p50    p95     p50    p95     p50     p95    pooled")
    for k in CAPS:
        group = [r for r in rows if r["cap"] == k]
        fields = []
        for name in ["worst_ms", "ttft_ms", "output_tps"]:
            values = sorted(r[name] for r in group)
            fields.extend(values[math.ceil(n*q)-1] for q in [.5, .95])
        met = sum(r["met"] for r in group)
        rate = met / sum(r["elapsed_s"] for r in group)
        print(f"{k:4}", *(f"{v:7.1f}" for v in fields), f"{rate:8.2f}       {met}/{5*n}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("filename", type=Path)
    args = parser.parse_args()
    summarize([json.loads(line) for line in args.filename.read_text().splitlines()])
