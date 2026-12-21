# Raman deployment lab

This is a reconstruction of the starter referenced by the 90-day course. Its exercises use local CPU fixtures. No weights, Kubernetes credentials or cluster clients are included. Only the optional stream_probe.py talks to a real model on the specified loopback port.

## Day 1

Use Python 3.9 or newer. Run `python3 -m unittest -v`. Three of four tests should pass at first. Edit `chat()` in worker.py to reject missing, non-list and empty messages with a 400 JSON error. Leave the original tests in place.

Start `python3 worker.py` in one terminal. From the same directory in another terminal run

```sh
curl -i -H 'Content-Type: application/json' --data-binary @request.json http://127.0.0.1:19101/v1/chat/completions
python3 probe.py -n 30 > baseline.csv
```

Stop your mock with Ctrl+C and restart it after edits. Try `--revision v2`, `--revision broken`, `--delay-ms 500` and `--port 19104` separately. The mock binds to 127.0.0.1 unless you explicitly use `--container` inside an isolated lab Pod. Keep it private.

## Day 22

Use Go 1.22 or newer. In planner/, run `go test -v ./...`. Three of twelve cases pass initially. Implement a pure Plan function one transition at a time. The controller you write later is responsible for applying each decision safely, persisting status before side effects and rechecking current state.

## Day 71

Run `python3 replicas.py --write AB --read C` and repeat with `--read BC`. This toy register immediately exposes partial writes.

## The GPU labs

Use the BYOM tab for the optional NVIDIA Dynamo and vLLM work. Keep the mock catalog out of GPU admission. Its memory numbers are examples. Do not mix mock runs with real GPU results. For the first exercise, use `python3 stream_probe.py --on-host` only when the host service on port 8000 advertises the alias lab and can accept a request.
