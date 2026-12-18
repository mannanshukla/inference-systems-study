"""Fixed-work, closed-loop benchmark. Each line is an aggregate for one trial."""
import argparse
import hashlib
import json
import random
import sys
from time import perf_counter

CAPS = [2048, 64, 128, 256, 512]
SEED = 23


def fixture(smoke):
    rng = random.Random(SEED)
    old, new = (4, 16) if smoke else (32, 2048)
    ids = lambda n: [rng.randrange(100, 8000) for _ in range(n)]
    return [(ids(old), 12 if smoke else 128) for _ in range(4)] + [(ids(new), 4 if smoke else 32)]


def trial(cap, args, w, c, cache):
    import torch
    from runtime import Request, Pool, tick, metrics
    smoke = args.device == "cpu"
    lead = 2 if smoke else 8
    requests = [Request(ids, limit) for ids, limit in fixture(smoke)]
    old, new = requests[:-1], requests[-1]
    pool = Pool(8, 0, 32 if smoke else 4096)
    times = {r: [] for r in requests}

    def stamp():
        if not smoke:
            torch.cuda.synchronize()
        return perf_counter()

    def submit(r):
        if not pool.submit(r):
            raise RuntimeError("unexpected rejection")

    def step():
        emitted = tick(pool, w, c, cache, 4096, cap)
        end = stamp()  # release all groups together at the end of this tick
        if len(emitted) != len(set(emitted)):
            raise RuntimeError("duplicate emission")
        for r in emitted:
            times[r].append(end)
        return end

    begin = stamp()
    for r in old:
        submit(r)
    for _ in range(lead + 1):
        step()
    if any(len(times[r]) != lead + 1 for r in old):
        raise RuntimeError("streams did not reach the injection boundary")
    arrival = stamp()
    submit(new)
    steps = 0
    while pool.active:
        end = step()
        steps += 1
        if steps > 256:
            raise RuntimeError("scheduler stalled")
    for r in requests:
        if len(times[r]) != r.limit or len(r.output) != r.limit:
            raise RuntimeError("lost or extra output")
    gaps = []
    for r in old:
        window = [t for t in times[r][lead:] if t <= times[new][0]]
        if len(window) != 1 + len(new.prompt) // cap or window[-1] != times[new][0]:
            raise RuntimeError("expected one decode per stream per mixed step")
        gaps.append(1000 * metrics(window[0], window)[1])
    pairs = [metrics(arrival if r is new else begin, times[r]) for r in requests]
    met = sum(t * 1000 <= args.ttft_ms and g * 1000 <= args.gap_ms for t, g in pairs)
    elapsed = end - begin
    digest = hashlib.sha256(json.dumps([r.output for r in requests]).encode()).hexdigest()
    return dict(mode="smoke" if smoke else "gpu", cap=cap, mixed_steps=len(window)-1,
                injection_gaps_ms=gaps, worst_ms=max(gaps), ttft_ms=pairs[-1][0]*1000,
                elapsed_s=elapsed, output_tps=sum(r.limit for r in requests)/elapsed,
                met=met, goodput_rps=met/elapsed, ttft_target_ms=args.ttft_ms,
                gap_target_ms=args.gap_ms, output_sha256=digest)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    cli.add_argument("--trials", type=int, default=1)
    cli.add_argument("--ttft-ms", type=float, default=500)
    cli.add_argument("--gap-ms", type=float, default=50)
    cli.add_argument("--dry-run", action="store_true", help="show full workload without loading torch")
    args = cli.parse_args()
    if min(args.trials, args.ttft_ms, args.gap_ms) <= 0:
        cli.error("use positive trials and targets")
    if args.dry_run:
        print(json.dumps(dict(seed=SEED, requests=[(len(p), n) for p, n in fixture(False)],
                              mixed_steps={k: 2048 // k for k in CAPS}, budget=4096)))
        return

    import torch
    import checkpoint as cp
    import model
    gpu = args.device == "cuda"
    if gpu and not torch.cuda.is_available():
        raise SystemExit("CUDA unavailable. Run the CPU smoke check separately.")
    torch.set_num_threads(4)
    torch.manual_seed(SEED)
    c, w = cp.config(), cp.load(args.device)
    caps = CAPS if gpu else [16, 4]
    with torch.inference_mode():
        cache = model.Cache(c, 8, 4096 if gpu else 32, args.device, w["model.embed_tokens.weight"].dtype)
        # Same prefix, two evaluation paths. Check drift before timing.
        ids = torch.tensor([fixture(not gpu)[0][0]], device=args.device)
        full = model.forward(ids, w, c)
        model.forward(ids[:, :-1], w, c, cache, [0], 0)
        last = model.forward(ids[:, -1:], w, c, cache, [0], ids.size(1)-1)
        if not torch.isfinite(full).all() or not torch.isfinite(last).all():
            raise ValueError("Nonfinite logits. Check normalization and attention scaling.")
        torch.testing.assert_close(last.float(), full.float(), atol=.15 if gpu else .001,
                                   rtol=.02 if gpu else .0001)
        torch.testing.assert_close(full.argmax(-1), last.argmax(-1))
        if gpu:
            for cap in caps:
                trial(cap, args, w, c, cache)
            print("Warmups complete. Timed trials follow.", file=sys.stderr)
        for i in range(args.trials):
            k = i % len(caps)
            for cap in caps[k:] + caps[:k]:
                row = trial(cap, args, w, c, cache)
                print(json.dumps(dict(trial=i+1, **row)), flush=True)


if __name__ == "__main__":
    try:
        main()
    except NotImplementedError as todo:
        raise SystemExit(f"Next implementation: {todo}")
