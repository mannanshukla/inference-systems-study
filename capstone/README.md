# Build a single-GPU inference engine

Start at [Unit 1](https://inference-systems-study.spwt.app/#engine/1). Follow the matching build after each study unit. Keep this folder at `~/systems-lab/engine-lab` beside `.venv` and `models/qwen` on Ubuntu. The supplied loader uses local Qwen2.5-0.5B-Instruct files. No service or network connection is needed for the checks.

```sh
cd "$HOME/systems-lab/engine-lab"
../.venv/bin/python -B check.py 0
../.venv/bin/python -B check.py 1
```

The first command that runs a check uses the Transformers CPU reference. The next one points to your first unfinished function. Implement the numbered interfaces in `model.py` and `runtime.py`, then change the number to test each unit. Run `check.py all` for a final CPU regression. Use PyTorch tensor operations and real pretrained weights. Keep Transformers in the reference loader and tokenizer. Leave `check.py` intact.

After Unit 8, run `../.venv/bin/python -B generate.py` to generate a continuation from a raw prompt using your own decoder and scheduler on CPU. After Unit 9, try `generate.py --chunk 2` with the same prompt. The demo stops on EOS or 24 output tokens.

The engine is in-process. Fixed-length greedy output makes benchmark work comparable. A production server would also need network streaming, backpressure and isolation. There is no cross-request prefix reuse.

```sh
../.venv/bin/python -B bench.py --dry-run
../.venv/bin/python -B bench.py
```

The first prints the full trace specification without a model. The second runs a short CPU check once the implementation is complete. Follow [Unit 10](https://inference-systems-study.spwt.app/#engine/10) for the CUDA pilot, trials, interpretation and failure cases. Keep your code and evidence separate from the model, environment and private lab configuration. Never commit the parent directory.
