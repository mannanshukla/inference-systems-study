# How much prompt work fits between streamed tokens?

## Prediction and decision
- Before timing, choose a first-token and an inter-token deadline. Predict the direction of change. What would disprove it?
- Choose a cap or keep the one-shot baseline. Give one observed counterexample, a confound and a rollback condition.

## Reproduction
- Record the engine revision, public model ID and revision, precision, GPU class, framework versions, warmups, timed trials and background load.
- Draw the loop from admission to logits, KV append and step release. Include the KV byte derivation and a trace of slot reuse.
- Show the maximum logit error, greedy agreement, split vs full-prefix checks, cancellation and budget tests. Investigate divergent output hashes.
- Four streams start with 32 tokens each. After the first output and eight decode ticks, inject 2,048 tokens. Fixed outputs are 128 each plus 32. Seed 23, eight slots, 4,096 context per request, 4,096 input tokens per tick. Record changes to this protocol.

## Measurements
Use one worst injection gap per trial and the newcomer's TTFT. Report nearest-rank percentiles across trials, deadline passes over five responses per trial, and total passes divided by total elapsed seconds. Include aborted trials and the reason separately.

| Cap | Trials | Worst gap p50 / p95 ms | TTFT p50 / p95 ms | Output tokens/s p50 | Met / total | Goodput req/s |
| --- | --- | --- | --- | --- | --- | --- |
| 2048 | | | | | | |
| 64 | | | | | | |
| 128 | | | | | | |
| 256 | | | | | | |
| 512 | | | | | | |

## Limits
Explain why a shared release barrier makes the four gaps correlated, how a growing KV prefix affects work, and why HTTP timings include different costs. Separate CPU smoke results from GPU trials. Share only reviewed source, synthetic inputs, aggregate measurements and reproduction steps. Exclude network identifiers, logs, secrets, model files and private prompts.
