#!/usr/bin/env python3
"""Measure one short, local vLLM stream. Standard library only."""

import argparse
import http.client
import json
import time


def probe(port):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    try:
        connection.request("GET", "/v1/models")
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Model discovery returned HTTP {response.status}")
        if "lab" not in [m.get("id") for m in json.load(response).get("data", [])]:
            raise RuntimeError("Expected the model alias 'lab'. Check the port.")
        body = json.dumps({
            "model": "lab",
            "messages": [{"role": "user", "content": "Count from one to four."}],
            "temperature": 0,
            "max_tokens": 8,
            "stream": True,
            "stream_options": {"include_usage": True},
        })
        start = time.perf_counter()
        connection.request("POST", "/v1/chat/completions", body,
                           {"Content-Type": "application/json"})
        response = connection.getresponse()
        headers = time.perf_counter() - start
        if response.status != 200:
            raise RuntimeError(f"Generation returned HTTP {response.status}. Use the vLLM port.")
        first = None
        tokens = None
        complete = False
        for line in response:
            arrival = time.perf_counter() - start
            if not line.startswith(b"data:"):
                continue
            data = line[5:].strip()
            if data == b"[DONE]":
                complete = True
                break
            event = json.loads(data)
            if event.get("error"):
                raise RuntimeError("Server returned an error during the stream.")
            if event.get("usage"):
                tokens = event["usage"].get("completion_tokens")
            for choice in event.get("choices", []):
                if first is None and choice.get("delta", {}).get("content"):
                    first = arrival
        if first is None or not complete:
            raise RuntimeError("Expected a nonempty content chunk and a complete stream.")
        print(f"Response headers       {headers * 1000:8.1f} ms")
        print(f"First content chunk    {first * 1000:8.1f} ms")
        print(f"End of stream          {arrival * 1000:8.1f} ms")
        if tokens is not None:
            print(f"Reported output tokens {tokens:8d}")
    finally:
        connection.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--on-host", action="store_true",
                        help="Run on Ubuntu using port 8000. The Mac tunnel uses 18000.")
    options = parser.parse_args()
    probe(8000 if options.on_host else 18000)
