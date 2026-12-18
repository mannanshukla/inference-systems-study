"""CPU checkpoints. Use the number on the corresponding study unit, or 'all'."""
import argparse
from unittest.mock import patch

import torch
import torch.nn.functional as F

import checkpoint as cp
import model as m
import runtime as rt
from runtime import Pool, Request

close = torch.testing.assert_close


def preflight():
    t, net = cp.reference()
    ids = t(cp.SAMPLE, return_tensors="pt", add_special_tokens=False).input_ids
    logits = net(input_ids=ids, use_cache=False).logits
    assert tuple(logits.shape) == (1, 5, 151936)
    word = t.decode(logits[0, -1].argmax().item())
    print("CPU reference", tuple(logits.shape), "next piece", repr(word))
    assert word.strip() == "Paris"


def projection():
    x, w, b = torch.randn(2, 3, 5), torch.randn(7, 5), torch.randn(7)
    close(m.linear(x, w), F.linear(x, w))
    close(m.linear(x, w, b), F.linear(x, w, b))
    close(m.greedy(torch.tensor([[1., 3., 3.], [-1., -4., -2.]])), torch.tensor([1, 0]))


def geometry():
    c = cp.config()
    assert m.kv_bytes(c, 4096, 8, 2) == 384 * 1024**2
    assert m.kv_bytes(dict(c, num_key_value_heads=14), 3, 2, 4) == 1032192
    x, scale = torch.randn(2, 3, 8), torch.randn(8)
    close(m.rms(x, scale, 1e-6), F.rms_norm(x, (8,), scale, 1e-6))
    pos = torch.tensor([0, 1, 10])
    rows = torch.tensor([1., 1., 0., 0.]).expand(2, 2, 3, 4)
    angles = pos[:, None] * torch.tensor([1., .1])
    expected = torch.cat([angles.cos(), angles.sin()], -1)
    close(m.rope(rows, pos, 100.), expected.expand_as(rows))


def causal():
    q = torch.zeros(1, 4, 2, 2)
    k = torch.zeros(1, 2, 4, 2)
    v = torch.tensor([[1., 2., 3., 10.], [2., 4., 6., 20.]])[None, :, :, None].expand_as(k)
    y = m.attend(q, k, v, 2)
    close(y[0, :, :, 0], torch.tensor([[2., 4.], [2., 4.], [4., 8.], [4., 8.]]))
    q, k = torch.randn_like(q), torch.randn_like(k)
    mask = torch.tensor([[True, True, True, False], [True, True, True, True]])
    close(m.attend(q, k, v, 2), F.scaled_dot_product_attention(
        q, k.repeat_interleave(2, 1), v.repeat_interleave(2, 1), attn_mask=mask))


def compare(got, expected):
    close(got, expected, rtol=1e-4, atol=1e-3)
    close(got.argmax(-1), expected.argmax(-1))
    print("max absolute error", f"{(got - expected).abs().max().item():.3g}")


def decoder():
    t, net = cp.reference()
    cases = []
    for phrase in [cp.SAMPLE, "A queue is full when", "2 + 2 ="]:
        ids = t(phrase, return_tensors="pt", add_special_tokens=False).input_ids
        cases.append((ids, net(input_ids=ids, use_cache=False).logits[:, -1].clone()))
    del net
    w, c = cp.load(), cp.config()
    for ids, target in cases:
        compare(m.forward(ids, w, c), target)


def admission():
    p = Pool(2, 1, 8)
    a, b, c, d = [Request([i], 7) for i in range(4)]
    for invalid in [Request([], 1), Request([1], 0), Request([1], 8)]:
        assert p.submit(invalid) is False
    assert p.submit(a) and not p.submit(a) and p.submit(b) and p.submit(c)
    assert not p.submit(d) and [a.slot, b.slot, c.slot] == [0, 1, None]
    p.release(a)
    p.release(a)
    assert p.active == [b, c] and c.slot == 0 and a.slot is None and not p.queue
    assert p.submit(d)
    p.release(d)
    assert p.active == [b, c] and not p.queue


def cache_for(w, c, slots=2, context=16):
    x = w["model.embed_tokens.weight"]
    return m.Cache(c, slots, context, x.device, x.dtype)


def cached():
    c, w = cp.config(), cp.load()
    cache = cache_for(w, c)
    assert tuple(cache.data.shape) == (24, 2, 2, 2, 16, 64)
    ptr = cache.data.data_ptr()
    ids = torch.randint(20, 5000, (2, 8))
    for start, end in [(0, 3), (3, 7), (7, 8)]:
        compare(m.forward(ids[:, start:end], w, c, cache, [1, 0], start),
                m.forward(ids[:, :end], w, c))
    compare(m.forward(ids[0:1, :2], w, c, cache, [0], 0), m.forward(ids[0:1, :2], w, c))
    assert ptr == cache.data.data_ptr()
    k = torch.zeros(2, 2, 2, 64)
    for slots, start in [([0, 1], 15), ([0, 0], 1), ([-1, 1], 1), ([0, 1], -1), ([0, 2], 0)]:
        try:
            cache.append(0, slots, start, k, k)
        except ValueError:
            continue
        raise AssertionError("cache must reject invalid writes")


def batching():
    c, w = cp.config(), cp.load()
    cache = cache_for(w, c, 3)
    a, b, d = [Request(ids, 3, slot=i) for i, ids in enumerate([[4, 8], [9, 2, 5], [6, 2]])]
    with patch.object(m, "forward", wraps=m.forward) as spy:
        assert rt.execute([(a, 2), (b, 1), (d, 2)], w, c, cache) == [a, d]
        assert sorted(tuple(call.args[0].shape) for call in spy.call_args_list) == [(1, 1), (2, 2)]
    assert not b.output and b.consumed == 1
    assert rt.execute([(a, 1), (b, 2), (d, 1)], w, c, cache) == [a, b, d]
    for r in [a, b, d]:
        assert r.consumed == 3
        for j, token in enumerate(r.output):
            ids = torch.tensor([r.prompt + r.output[:j]])
            assert token == int(m.forward(ids, w, c).argmax(-1).item())


def turnover():
    c, w = cp.config(), cp.load()
    cache, pool = cache_for(w, c), Pool(2, 2, 16)
    a, b, d, e = [Request(ids, length) for ids, length in [
        ([1, 2, 3], 1), ([3, 4, 5], 4), ([8], 2), ([6, 7], 1)]]
    for req in [a, b, d, e]:
        assert pool.submit(req)
    step = lambda: rt.tick(pool, w, c, cache, None, None)
    assert step() == [a, b] and d.slot == 0 and not d.output
    pool.release(b)
    assert step() == [d, e] and e.slot is None
    assert step() == [d] and not pool.active and not pool.queue
    assert len(b.output) == 1
    for req in [d, e]:
        assert req.output[0] == int(m.forward(torch.tensor([req.prompt]), w, c).argmax().item())


def scheduling():
    a = Request([4] * 10, 3, consumed=3)
    b = Request([5], 3, output=[1], consumed=1)
    d = Request([6] * 6, 3)
    assert rt.choose([a, b, d], 7, 4) == [(b, 1), (a, 4), (d, 2)]
    assert rt.choose([a, b, d], 1, 4) == [(b, 1)]
    assert rt.choose([a, b, d], 20, 8) == [(b, 1), (a, 7), (d, 6)]
    assert (a.consumed, b.consumed, d.consumed) == (3, 1, 0)
    c, w = cp.config(), cp.load()
    cache, pool = cache_for(w, c), Pool(2, 0, 16)
    old, new = Request([4, 8], 5), Request([1, 6, 2, 3, 7], 2)
    assert pool.submit(old)
    step = lambda: rt.tick(pool, w, c, cache, 3, 2)
    assert step() == [old] and pool.submit(new)
    assert step() == [old] and new.consumed == 2
    assert step() == [old] and new.consumed == 4
    assert step() == [old, new] and step() == [old, new]
    assert not pool.active
    for req in [old, new]:
        for j, token in enumerate(req.output):
            assert token == m.forward(torch.tensor([req.prompt + req.output[:j]]), w, c).argmax().item()


def clocks():
    assert rt.metrics(2, [5, 7, 8, 13]) == (3, 5)
    assert rt.metrics(2, [2]) == (0, 0)
    assert rt.metrics(1, [3, 3]) == (2, 0)
    for bad in [[], [2, 1], [0]]:
        try:
            rt.metrics(1, bad)
        except ValueError:
            continue
        raise AssertionError("metrics must reject invalid timestamps")


if __name__ == "__main__":
    steps = [preflight, projection, geometry, causal, decoder, admission, cached,
             batching, turnover, scheduling, clocks]
    cli = argparse.ArgumentParser()
    cli.add_argument("unit", choices=[str(i) for i in range(len(steps))] + ["all"])
    unit = cli.parse_args().unit
    if not __debug__:
        raise SystemExit("Run without -O so checks are enabled.")
    torch.set_num_threads(4)
    torch.manual_seed(23)
    with torch.inference_mode():
        for i, fn in enumerate(steps):
            if unit in ("all", str(i)):
                try:
                    fn()
                except NotImplementedError as todo:
                    raise SystemExit(f"Next implementation: {todo}")
                print(f"PASS {i:02} · {fn.__name__}", flush=True)
