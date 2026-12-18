"""Read a raw prompt locally and watch your own scheduler generate a continuation."""
import argparse

import torch
from transformers import AutoTokenizer

import checkpoint as cp
import model
from runtime import Pool, Request, tick


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chunk", type=int, help="enable budgeted scheduling from Unit 9")
    args = parser.parse_args()
    if args.chunk is not None and args.chunk <= 0:
        parser.error("choose a positive chunk size")
    torch.set_num_threads(4)
    c = cp.config()
    tokenizer = AutoTokenizer.from_pretrained(cp.ROOT, local_files_only=True)
    prompt = input("Raw prompt (Enter for the example): ") or cp.SAMPLE
    ids = tokenizer.encode(prompt, add_special_tokens=False)
    request = Request(ids, 24)
    pool = Pool(1, 0, 512)
    if not pool.submit(request):
        raise SystemExit("Use 1 to 488 input tokens for this CPU demo.")
    w = cp.load()
    cache = model.Cache(c, 1, 512, "cpu", torch.float32)
    print(prompt, end="", flush=True)
    printed = ""
    with torch.inference_mode():
        for _ in range(512):
            if not pool.active:
                break
            ready = tick(pool, w, c, cache, 4096 if args.chunk else None, args.chunk)
            if request in ready:
                if request.output[-1] == tokenizer.eos_token_id:
                    pool.release(request)
                    break
                text = tokenizer.decode(request.output, skip_special_tokens=True,
                                        clean_up_tokenization_spaces=False)
                if not text.endswith("\ufffd"):
                    print(text[len(printed):], end="", flush=True)
                    printed = text
        if pool.active:
            raise RuntimeError("No completion within the context limit")
    print()


if __name__ == "__main__":
    try:
        main()
    except NotImplementedError as todo:
        raise SystemExit(f"Next implementation: {todo}")
