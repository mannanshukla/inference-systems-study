# Inference benchmark

## Claim

- What changed between baseline and candidate?
- What outcome would disprove the claim?
- Which measurements come from simulation, a local mock or a real model? Use a separate table for each.

## Reproduction

- Record public code and model revisions, precision, engine flags and hardware class.
- Provide a synthetic input generator with its seed, prompt and output length distributions, template, stop conditions and decoding settings.
- State the arrival process, offered rate, maximum outstanding requests, queue limit, timeout and retry policy.
- Describe warmup, cache state, test duration, run order and number of repetitions.
- Specify the deadline and quality rubric before running the test.
- Explain the timing boundary. For a streaming API, distinguish first content from response headers and server-side first token.
- Include runnable commands using loopback addresses or placeholders. Exclude keys, account names, hostnames, network details, home directories and private data.

## Results

Use milliseconds for latency. Include a count per metric. State the percentile method and how timeouts were counted. Mark unavailable measurements as N/A.

| Metric | Baseline | Candidate |
| --- | --- | --- |
| Offered / admitted / completed | | |
| Errors / rejected / timed out / cancelled | | |
| Peak outstanding requests / active sequences | | |
| Queue depth p50 / p95 / p99 | | |
| First content p50 / p95 / p99 | | |
| Server TTFT p50 / p95 / p99 | | |
| Inter-token latency p50 / p95 / p99 | | |
| End-to-end latency p50 / p95 / p99 | | |
| Output tokens per second | | |
| Deadline and quality passes per second | | |
| Quality passes / evaluated | | |
| Total cost / useful responses | | |

## Interpretation

- Why did the result change? Show the measurement that supports the explanation.
- How much did repeated trials vary? When did the change hurt?
- What is the main limitation? What would trigger a rollback?
- Reproduce from a clean checkout using synthetic inputs. Review all attachments for private details before sharing.
