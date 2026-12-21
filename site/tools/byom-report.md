# BYOM lab report

Record observations from a private, single-GPU lab. Delete any example rows you did not run. Exclude credentials, hostnames, raw prompts, IP addresses and private logs.

## Reproduce the setup

- My repository and commit, exact reproduction steps
- Code I wrote, supplied probe, upstream examples and changes
- Host GPU and available VRAM, driver, runtime, Kubernetes, device plugin
- Dynamo operator, chart, CRD version, runtime digest, vLLM, Go and Kubebuilder versions
- Approved model IDs, immutable revisions, tokenizer, precision, context, memory limit, sequence cap and cache settings
- Client location, transport, request shape, prompt and output lengths, sampling settings, timeout and warmup

## Admission and reconciliation

| Profile | Estimate and assumptions | Reported KV capacity | Peak VRAM | Decision and reason | Evidence type |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

- Which tests used pure Go, envtest, fake upstreams or real GPU workers?
- Show idempotency, stale status handling and child ownership after restart.
- Show the oversized profile leaves a healthy graph serving.

## Serving

Save the probe's JSON lines per trial. Retain individual trials and compare ranges across repetitions. Count HTTP errors, timeouts and incomplete streams in the denominator. Quantiles below use successful requests only. Mark missing usage as unavailable.

| Path | Revision | Trial | Concurrency | Attempted | Completed | Errors by type | First content p50 / p95 ms | Completion p95 ms | Output tokens/s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | |

- Compare direct vLLM, the Dynamo frontend and the gateway. Report any changes to runtime version, caching, transport or request limits.
- For cold start, warm restart and model replacement, report the start event, time to ready and time to first completed request. Separate model download and image pull costs.

## Failure timeline

| Event | Active → requested → restored revision | Last good | Event time | First good after | Attempts / failures | Who recovered it? |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

- Exercise worker loss, controller restart, insufficient capacity and a failed model replacement separately.
- Use a shared clock. Each completion time is unix_ms + elapsed_ms. Record sampling interval and timeout. Compare event-to-first-good with the observed gap between good completions. Report unknown bounds when either side is missing.
- Record the old and new graph IDs, when the only slot was released, the saved failed digest and what happens on the next reconcile.
- Include sanitized dashboard panels, a limitation, a failed prediction and one follow-up experiment.
