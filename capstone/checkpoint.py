"""Provided local loader. No network, chat template, server or model download."""
import json
from pathlib import Path

import torch
from safetensors.torch import load_file

ROOT = Path(__file__).resolve().parent.parent / "models" / "qwen"
SAMPLE = "The capital of France is"


def config():
    if not (ROOT / "config.json").is_file() or not (ROOT / "model.safetensors").is_file():
        raise SystemExit("Expected models/qwen beside engine-lab. Check the workstation setup.")
    c = json.loads((ROOT / "config.json").read_text())
    if (c["model_type"], c["hidden_size"], c["num_hidden_layers"], c["num_attention_heads"],
        c["num_key_value_heads"], c["vocab_size"], c["tie_word_embeddings"]) != (
            "qwen2", 896, 24, 14, 2, 151936, True):
        raise SystemExit("This lab expects the tied Qwen2.5-0.5B-Instruct checkpoint.")
    return c


def load(device="cpu"):
    config()
    dtype = torch.float16 if device == "cuda" else torch.float32
    weights = load_file(str(ROOT / "model.safetensors"), device="cpu")
    for name in weights:
        weights[name] = weights[name].to(device=device, dtype=dtype)
    return weights


def reference():
    from transformers import AutoModelForCausalLM, AutoTokenizer
    config()
    tokenizer = AutoTokenizer.from_pretrained(ROOT, local_files_only=True)
    network = AutoModelForCausalLM.from_pretrained(
        ROOT, local_files_only=True, dtype=torch.float32, attn_implementation="eager"
    ).eval()
    return tokenizer, network
