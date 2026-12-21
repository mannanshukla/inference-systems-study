'use strict';

// Positions here match the ten study units. Progress is independent of their 50 task IDs.
const builds = [
  {
    title: 'Predict one token',
    bridge: 'Zoom in on the model box in your request diagram. Turn its final vector into the first token a client could receive.',
    file: 'model.py',
    edit: 'linear · greedy',
    ask: 'A model scores 151,936 possible next tokens. How do you choose one without calculating a single probability?',
    steps: [
      'Run the reference below. Sketch the path from five token IDs to five vectors of 896 values. For the next token, only the final position gets a vote.',
      'Write linear for a batch of input rows. A stored weight has one row per output. Take each input’s dot product with that row, then add the optional bias. Preserve all leading dimensions.',
      'Write greedy to return one integer ID per batch row. For scores [1, 3, 3] choose index 1. Verify why subtracting a common constant or applying softmax leaves the winner unchanged.'
    ],
    test: 'A non-square projection works with and without bias. A tie selects the first maximum. Save the reference shape and decoded piece for Unit 4.',
    hint: 'The checkpoint stores [out, in]. If a batch of 3 × 5 rows meets a 7 × 5 weight, the result ends in 3 × 7. Ask which matrix needs a transpose.',
    evidence: 'Where does the first output come from? Why is there no extra decode call after prompt processing?'
  },
  {
    title: 'Derive the model geometry',
    bridge: 'Replace the estimate from the cache calculator with your own byte count, then build the normalization and rotation used in every layer.',
    file: 'model.py',
    edit: 'kv_bytes · rms · rope',
    ask: 'If 14 query heads share just two sets of keys and values, what exactly do you have to keep for the next token?',
    steps: [
      'Divide 896 features by 14 query heads. Count K and V separately across 24 layers, two KV heads and 64 values per head. Generalize kv_bytes to any slot count, context length and element size. Predict the cost of storing all 14 heads.',
      'Implement RMSNorm. For each token, divide the vector by the square root of its mean square plus epsilon. Square the raw values without centering them. Accumulate in float32, restore the input dtype and apply the learned per-feature scale.',
      'Pair the first and second halves of each head for rotary position embeddings. For pair j, the angle at absolute position p is p × θ^(−2j/D). Rotate (a, b) to (a cos − b sin, b cos + a sin). Use config["rope_theta"] and broadcast across batches and heads.'
    ],
    test: 'At FP16, expect 12 KiB per token, 48 MiB for 4,096 positions and 384 MiB for eight slots. Rotation at position zero is the identity. The reference also checks two nonzero positions.',
    hint: 'At width four, pair features 0 and 2, then 1 and 3. Rotating adjacent pairs preserves the norm too, so a norm test alone can miss a wrong implementation.',
    evidence: 'Record one KV calculation. What else would occupy GPU memory beyond that number?'
  },
  {
    title: 'Make attention causal',
    bridge: 'Your dashboard tells you when a stream slows down. Count the keys a query reads to see one reason a later token can cost more.',
    file: 'model.py',
    edit: 'attend',
    ask: 'Two new tokens arrive after a cached prefix of two. Why may the first new query see three keys?',
    steps: [
      'Write the visibility table by hand. Query row i corresponds to absolute position start + i. It can read keys j ≤ start + i. With two cached positions, mark rows [1,1,1,0] and [1,1,1,1].',
      'Match every group of seven query heads to one KV head. Expand only for the attention calculation. Multiply Q by transposed K on the last two axes and divide by √D. Keep batch and head axes separate.',
      'Set hidden scores to negative infinity before softmax over keys. Compute probabilities in float32, cast to V’s dtype, then multiply by V. For zero scores and values [1,2,3,10], predict each visible mean before testing.'
    ],
    test: 'The two answers are 2 and 4. The check also compares nonzero scores against an explicit PyTorch mask. A square mask starting at zero will fail on the offset.',
    hint: 'Try changing the last value from 10 to 1000. The first new query must be unchanged. This gives you a way to catch future-token leakage without a language model.',
    evidence: 'Save the two mask rows and a failing example. Which dimension would you inspect first if attention slowed down with longer prompts?'
  },
  {
    title: 'Run all 24 decoder blocks',
    bridge: 'Remove transport and scheduling from the comparison. Use identical token IDs to compare your forward pass with the reference model.',
    file: 'model.py',
    edit: 'forward',
    ask: 'Can your own tensor operations reproduce the logits of a real pretrained decoder, before adding any optimization?',
    steps: [
      'Start uncached. Look up input IDs in model.embed_tokens.weight. For layer i use the prefix model.layers.{i}. Save the residual, apply input_layernorm, then self_attn.{q,k,v}_proj with weights and biases. Reshape [B,T,H×64] to [B,H,T,64]. Q has 14 heads and K and V have two.',
      'Rotate Q and K at absolute positions. Call attend, transpose heads back and reshape to 896 features. Apply self_attn.o_proj without bias and add the saved residual. Save that sum for the next skip connection.',
      'Apply post_attention_layernorm. In mlp, take SiLU(gate_proj(x)) × up_proj(x) elementwise, then down_proj the 4,864 features back to 896 and add the second residual. These projections have no bias. Repeat for every layer.',
      'Take only the final row, apply model.norm.weight with RMSNorm and use the tied embedding weight for the vocabulary projection. Return raw [B,151936] logits. Keep Transformers inside checkpoint.py as your independent reference.'
    ],
    test: 'On three raw prompts, match every CPU float32 logit within 0.001 absolute plus 0.0001 relative tolerance, with identical greedy IDs. Compare before any sampling or chat formatting.',
    hint: 'Trace shapes and the first mismatched operation on one short prompt. Check q/k/v bias, head order, split-half rotation and the second residual. Use config["rms_norm_eps"] for each normalization.',
    evidence: 'Record the largest error and greedy agreement. What changes if you compare a chat-formatted request with plain token IDs?'
  },
  {
    title: 'Give every request a limit',
    bridge: 'Turn the admission rule from the load test into code. Keep separate counts of waiting, running and rejected requests.',
    file: 'runtime.py',
    edit: 'Pool.submit · Pool.release',
    ask: 'If all KV slots are occupied, where can the next prompt wait without taking someone else’s memory?',
    steps: [
      'Draw three states for an accepted request. It waits with no slot, runs with exactly one slot, then leaves. Reject empty prompts, nonpositive output limits, duplicate live objects and prompt + limit above context. Rejection must leave both lists unchanged.',
      'Give an admitted request the lowest free slot and append it to active. Otherwise append to queue in arrival order up to the waiting limit. Return a boolean so the caller can count rejections.',
      'On completion or cancellation, remove the request and clear its slot. Move the oldest waiter into free space immediately. Releasing a waiting request or cancelling twice must never evict the new owner.'
    ],
    test: 'Use two slots and one waiting place. Admit A and B, queue C, reject D. Release A twice. C still owns slot 0 and B owns slot 1.',
    hint: 'Track object identity. Two people can send identical tokens. A free slot is an index absent from active, independent of the queue length.',
    evidence: 'Compare one rejection with one queued request. Which events belong in a latency denominator?'
  },
  {
    title: 'Reuse keys and values',
    bridge: 'Start with one contiguous allocation. Trace what survives between calls before comparing that design with vLLM’s pages.',
    file: 'model.py',
    edit: 'Cache · Cache.append · forward',
    ask: 'A causal prefix cannot see future tokens. Which computations must be identical when one more token arrives?',
    steps: [
      'Use torch.empty once for [layers,2,slots,KV heads,context,head width] on the requested device and dtype. The second axis selects K or V. Keep two KV heads in storage. This is a contiguous baseline you can reason about before studying paging.',
      'Reject invalid or duplicate slots and slices beyond the context. Scatter rotated K and unrotated V into [start,start+T) for each row at its assigned slot. Gather that slot’s visible prefix through start+T. Never read the entire uninitialized buffer.',
      'Inside forward, use the same start for every layer and absolute positions start through start+T−1. Insert append between rotation and attention when cache is present. Preserve the full-recompute branch as a correctness oracle.',
      'Process eight IDs in chunks of 3, 4 and 1. Compare each last logit vector with recomputation from the beginning. Start a shorter request at zero in a reused slot.'
    ],
    test: 'Logits and winners match at every boundary. The data pointer stays fixed, reversed slots stay isolated and invalid writes raise ValueError.',
    hint: 'Writing through an advanced-indexed temporary can silently lose a write. Assign directly into the original tensor. Advance the request cursor once after all layers, never once per layer.',
    evidence: 'Record the first failing boundary or one bug your test would catch. How does this per-request cache differ from cross-request prefix reuse?'
  },
  {
    title: 'Batch without changing the answer',
    bridge: 'Use the same verification habit as in the optimization lab. Compare each batched token with the result of running that request alone.',
    file: 'runtime.py',
    edit: 'execute',
    ask: 'What can two requests share in one matrix multiply when their histories have different lengths?',
    steps: [
      'For each (request, count) in the plan, slice prompt + output from consumed through consumed + count, excluding the end. Group rows by (consumed, count). This simple baseline batches only rows with identical cache offsets and input widths.',
      'For each group, create a long tensor on cache.data.device and collect the corresponding slot IDs in the same order. Call model.forward once per group with ids as the first positional argument. Advance each consumed cursor by count.',
      'A partially processed prompt emits nothing. Upon consuming the last known ID, append exactly one greedy Python integer to output. Return the requests that emitted in original plan order, even if the groups ran in a different order.'
    ],
    test: 'Three requests take two forward calls with shapes [2,2] and [1,1]. The partial row stays silent. Every generated ID agrees with a separate full-prefix run.',
    hint: 'After prefill, consumed equals prompt length and the first generated ID is still outside the cache. That ID becomes the input to the first decode step.',
    evidence: 'Draw the plan order, grouped tensor rows and return order. Give a workload where grouping would save no calls.'
  },
  {
    title: 'Keep the batch moving',
    bridge: 'Shrink the failure domain to one slot. Cancel a request, reuse the slot and prove that its previous owner cannot affect the replacement.',
    file: 'runtime.py',
    edit: 'tick',
    ask: 'A short response finishes while a long one is still streaming. Does the next request need to wait for the whole batch?',
    steps: [
      'Build the budget=None branch first. Snapshot the active list. For each request the available input count is len(prompt) + len(output) − consumed. Plan all available input for this tick.',
      'Call execute once for that plan. When all groups finish, release any request that reached its output limit. Return all emitters, including completed requests. Newly admitted rows first run on the next tick.',
      'Cancel a running request between ticks. Have a shorter prompt reuse that exact slot. Compare it with a fresh run to detect stale context. Fixed output lengths deliberately ignore EOS in this experiment.'
    ],
    test: 'A finishes on tick one. Cancel B. The following two ticks emit [D,E] and [D]. The pool drains and B receives no extra token.',
    hint: 'Removing a row from a list while iterating over it can skip the next row. Separate planning, execution and retirement. A request owns a slot only until retirement.',
    evidence: 'Show three snapshots of active, waiting and free slots. What state would be lost if the process died between ticks?'
  },
  {
    title: 'Split prefill across ticks',
    bridge: 'The router allocates work across workers. Your scheduler now allocates the tokens one worker can process in a single step.',
    file: 'runtime.py',
    edit: 'choose · tick',
    ask: 'When four people are reading a response, how much new prompt work should you allow before returning their next tokens?',
    steps: [
      'Add the budgeted branch to tick. Have choose return a plan without changing state. In active order, reserve one token per request with existing output until the global budget runs out.',
      'Visit uncompleted prompts in active order. Allocate the minimum of remaining prompt length, per-prompt chunk cap and unused token budget. Skip zero allocations. Pass the result through the same execute and release logic.',
      'On paper, put a seven-token remainder ahead of a decoder and another six-token prompt. With a budget of 7 and cap of 4, schedule 1, 4 and 2 in priority order. Then predict the effect of the five benchmark caps below.'
    ],
    test: 'Under a three-token budget, a five-token newcomer advances 2, 2, 1 while the incumbent keeps emitting. Both match solo greedy decoding. The benchmark holds the total budget at 4,096 for every cap.',
    hint: 'A cap of 2,048 allows one-shot prefill because the step budget also covers the four decodes. If the budget were four, strict decode priority could starve the newcomer. The cap and budget are different controls.',
    evidence: 'Predict which cap minimizes the worst stream gap and which minimizes the new request’s first-token delay. When could the same cap win both?'
  },
  {
    title: 'Defend a scheduling decision',
    bridge: 'Use the unit’s benchmark method to test one scheduling decision. Keep the engine timing and full-service measurements in separate tables.',
    file: 'runtime.py',
    edit: 'metrics · REPORT.md',
    ask: 'Does protecting active streams delay new arrivals enough to make the service less useful?',
    steps: [
      'Implement metrics in seconds. Subtract arrival from the first emission. Take the largest adjacent emission gap, using zero for a single token. Reject empty, decreasing or pre-arrival samples. A first token and an inter-token gap answer different questions.',
      'Write the hypothesis and deadlines in REPORT.md before timing. The examples use 500 ms to first token and 50 ms between tokens. Adjust both commands together if you choose other targets.',
      'Run the correctness suite and the tiny CPU replay. Then run the CUDA pilot when the GPU has headroom. Check output hashes and available memory before scaling up. Keep failed runs and record why they failed.',
      'Compare all five caps. Find a cap that improves the worst stream gap but hurts TTFT or goodput, or show why the measurements do not support that prediction. Choose a policy, a counterexample and a condition for rolling it back.'
    ],
    test: 'Finish REPORT.md with the comparison table, a slot trace, accuracy evidence, reproduction steps, limitations and a decision. A null result is useful if the controls and evidence are sound.',
    hint: 'All four streams release together, so four similar gaps are correlated. Take the worst gap per trial and compute percentiles across trials. A small sample gives weak evidence about the tail.',
    evidence: 'State the decision, what you held fixed, one contrary observation and your rollback threshold. Keep raw measurements in the local report.'
  }
];

const starterSHA = '204a5d1c1667e337ec4a30a6e239d4ccba494163ccddce16cf589bccfcecc8d0';
const installEngine = `(
  set -eu
  cd "$HOME/systems-lab"
  if test -e engine-lab || test -L engine-lab; then
    echo 'Keep your existing engine-lab. Continue with the CPU check.'
    exit 0
  fi
  archive=$(mktemp)
  trap 'rm -f "$archive"' EXIT
  curl -qfsSL --proto '=https' --proto-redir '=https' \\
    https://inference-systems-study.spwt.app/tools/engine-starter.zip -o "$archive"
  printf '%s  %s\\n' '${starterSHA}' "$archive" | sha256sum -c -
  mkdir engine-lab
  .venv/bin/python -I -B -m zipfile -e "$archive" engine-lab
  ls engine-lab
)`;
const engineRun = cmd => `cd "$HOME/systems-lab/engine-lab" &&\n  ../.venv/bin/python -B ${cmd}`;
const inspectGPU = `cd "$HOME/systems-lab" &&
  ./bin/lab status &&
  nvidia-smi --query-gpu=name,memory.used,memory.free,utilization.gpu --format=csv`;
const engineTrials = `(
  set -eu
  cd "$HOME/systems-lab/engine-lab"
  result=$(mktemp ./trials-XXXXXXXX.jsonl)
  echo "Saving trials in $result"
  ../.venv/bin/python -B bench.py --device cuda --trials 20 \\
    --ttft-ms 500 --gap-ms 50 > "$result"
  ../.venv/bin/python -B summarize.py "$result"
)`;

function engineSetup() {
  return `<section class="surface reading-block">
    <div class="block-heading">${iconTile('terminal','violet',true)}<h2>Set up once on Ubuntu</h2></div>
    ${prose('Open Terminal C through your private SSH connection. Keep the running vLLM service intact. The starter uses the existing Python environment and local Qwen2.5-0.5B-Instruct weights. No extra server, installs or open ports are needed.')}
    <div class="study-links">${textLink('#first-token/connect?unit=1','Open the connection guide')}<a class="text-link" href="./tools/engine-starter.zip" download>Download starter ZIP ${icon('down')}</a></div>
    <h3 class="subheading">1. Get the starter on the workstation</h3>
    ${prose('Run this once in Terminal C. It verifies the archive, creates engine-lab beside models/qwen and leaves existing work alone. The browser download above is an alternative if you prefer to inspect the files first.')}
    ${snippet('Ubuntu · install starter',installEngine)}
    <h3 class="subheading">2. Check the reference on CPU</h3>
    ${snippet('Ubuntu · local checkpoint',engineRun('check.py 0'))}
    ${prose('Look for PASS 00, logits shaped (1, 5, 151936) and the next piece “ Paris” for the raw prompt “The capital of France is”. The loader reads local files only.')}
    ${fold('If setup fails',prose('On a checksum error, refresh this page before trying again. If the Python executable or weights are missing, check the existing workstation layout. A missing local tokenizer or a different checkpoint can change the reference. Keep any edited files before replacing an incomplete extraction.') + `<div class="study-links">${textLink('#setup','Review the 4090 setup')}</div>`)}
  </section>`;
}

function engineBenchmark() {
  return `<section class="surface reading-block benchmark">
    <div class="block-heading">${iconTile('experiment','violet',true)}<h2>Run the experiment</h2></div>
    ${prose('Keep measurement inside the engine. The service labs include HTTP and queueing overhead. This comparison isolates one scheduling policy using a shared release time after each mixed tick.')}
    <h3 class="subheading">1. Establish correctness on CPU</h3>
    ${snippet('Ubuntu · regression and smoke test',engineRun('check.py all') + ' &&\n  ../.venv/bin/python -B bench.py')}
    ${prose('Expect PASS 00 through PASS 10 and two smoke rows. The short trace uses 16 prompt tokens in one or four steps. Compare output hashes. CPU smoke timing only checks that the clocks work.')}
    <h3 class="subheading">2. Check the shared GPU</h3>
    ${snippet('Ubuntu · read-only status', inspectGPU)}
    ${prose('The 24 GB RTX 4090 may already host vLLM. Leave that service running. Wait for an idle window with several GiB free for FP16 weights, cache, attention temporaries and the CUDA allocator. If memory is tight or another workload starts, defer the run and record the interference.')}
    ${snippet('Ubuntu · one CUDA pilot per cap',engineRun('bench.py --device cuda --trials 1 --ttft-ms 500 --gap-ms 50'))}
    ${prose('The pilot compares cached and uncached CUDA logits on a short prefix before warming up. A disagreement in winners, nonfinite values or a memory error needs investigation before timing. Inspect the first differing position with full recomputation and float32.')}
    <h3 class="subheading">3. Keep the workload fixed</h3>
    ${prose('Seed 23 creates four distinct 32-token prompts. After all four emit a first token and eight more decode ticks, inject 2,048 uncached tokens. Generate exactly 128 outputs per existing request and 32 for the newcomer. Ignore EOS for this fixed-work experiment. Each trial uses fresh request state and rewrites from offset zero.')}
    ${prose('Use eight 4,096-position slots, a 4,096-token step budget and the same FP16 weights. Vary only the prefill cap. Warm up once per cap, rotate order each trial and synchronize CUDA at the shared emission barrier. Loading and warmup time stay outside the clock.')}
    ${snippet('Ubuntu · 20 paired trials per cap',engineTrials)}
    <h3 class="subheading">4. Interpret the report</h3>
    <ul class="build-list">
      <li><strong>Stream gap.</strong> Include the interval from the last pre-injection emission through the newcomer’s first emission. Take the largest adjacent gap per incumbent, then the worst across the four. Summarize one value per trial.</li>
      <li><strong>New TTFT.</strong> Measure from injection to the newcomer’s first emission. A cap of 64 spreads work over 32 ticks, each with another host and scheduling cost.</li>
      <li><strong>Throughput and goodput.</strong> Divide all 544 output tokens by elapsed seconds. Count responses meeting both deadlines over their full lifetime. Divide total passing responses by total timed seconds to obtain pooled goodput.</li>
      <li><strong>Uncertainty.</strong> With 20 trials, nearest-rank p95 is the 19th sorted value. Inspect individual trials and failed runs. A changed hash warrants checking numerical drift and scheduling before comparing performance.</li>
    </ul>
    ${prose('In REPORT.md include an annotated trace, a table and one decision. Keep the engine code, synthetic workload and aggregate findings together. Exclude credentials, private prompts, host details, raw logs, environment files and model weights.')}
  </section>`;
}

function engineDemo(chunked) {
  return `<section class="surface reading-block">
    <div class="block-heading">${iconTile('play','violet',true)}<h2>${chunked ? 'Replay the same prompt' : 'Watch your engine generate text'}</h2></div>
    ${prose(chunked ? 'Repeat Build 8’s input with a two-token cap. Five input IDs now take three prefill ticks. Predict the first piece, then compare the full continuation with the original run.' : 'Press Enter at the prompt to use the example from Build 1, or type a short public example. Your own tick function now drives generation. The wrapper decodes token IDs locally and stops at the end token or 24 outputs.')}
    ${snippet('Terminal C · CPU generation',engineRun('generate.py'+(chunked?' --chunk 2':'')))}
    ${prose(chunked ? 'If the first difference appears at a chunk boundary, check the cache offset, causal mask and any token fed twice.' : 'Expect “ Paris” as the first new piece for the default example. Matching the reference establishes implementation agreement. The model can still make factual mistakes later in the sentence.')}
  </section>`;
}

function capstoneCard() {
  const done = pathDone('engine'), pending = builds.findIndex((_,i) => !done.includes(i));
  return `<article class="surface resume-card build-resume">
    <div class="path-header"><span class="cap-label">${icon('inference')}Engine capstone</span>${mono(done.length + ' / ' + builds.length + ' builds')}</div>
    ${bar(done.length,builds.length)}
    <h2>Build an inference engine</h2>
    <p>Write a PyTorch decoder, reuse the KV cache and schedule concurrent requests on one GPU.</p>
    <div class="up-next"><span>${pending < 0 ? 'Complete' : 'Build ' + pad(pending+1)}</span>${esc(builds[pending]?.title || 'Review your scheduling decision')}</div>
    <div class="study-links">${buttonLink('#engine/' + (pending < 0 ? 10 : pending+1),pending < 0 ? 'View report guide' : done.length ? 'Continue build' : 'Start build 1','terminal',true)}
      ${textLink('#engine','Capstone guide')}</div></article>`;
}

function unitBuild(index) {
  const b = builds[index], done = pathDone('engine').includes(index);
  return `<section class="surface reading-block unit-build">
    <div class="path-header"><span class="cap-label">${icon('inference')}Engine capstone</span>${mono(done ? 'Checked ✓' : 'Build ' + pad(index+1))}</div>
    <h2>${esc(b.title)}</h2>${prose(b.bridge)}
    <div class="study-links">${buttonLink('#engine/' + (index+1),done ? 'Review build' : 'Open build ' + (index+1),'terminal',true)}
    ${textLink('#engine','See all builds')}</div></section>`;
}

function traceState(cap, step) {
  const ticks = Math.ceil(2048 / cap);
  const current = Math.max(1, Math.min(step, ticks));
  const consumed = Math.min(2048, current * cap);
  return { ticks, current, consumed, remaining:2048-consumed, released:consumed === 2048 };
}

function traceGraphic(cap, step) {
  const { ticks, current, consumed, remaining, released } = traceState(cap,step);
  const lane = (label, extra = '') => `<div class="token-lane ${extra}"><span>${label}</span><div style="--ticks:${ticks}">${Array.from({length:ticks},(_,i) => `<i class="${i < current ? 'filled' : ''}"></i>`).join('')}</div></div>`;
  return `<div class="trace-lanes" aria-hidden="true">${['Stream A','Stream B','Stream C','Stream D'].map(name => lane(name)).join('')}${lane('New prompt','prompt')}</div>
    <div class="trace-totals"><div><strong>${current} / ${ticks}</strong>Mixed ticks</div><div><strong>${consumed.toLocaleString('en-US')}</strong>Prompt tokens read</div><div><strong>${current * 4}</strong>Stream tokens sent</div></div>
    <p class="prose">${released ? 'The newcomer emits its first token now.' : `${remaining.toLocaleString('en-US')} prompt tokens remain. The newcomer has yet to emit.`} Each existing stream has received ${current} more ${current === 1 ? 'token' : 'tokens'}.</p>`;
}

function engineTrace() {
  return `<section class="surface reading-block engine-trace">
    <div class="block-heading">${iconTile('experiment','violet',true)}<h2>Four streams, one long prompt</h2></div>
    ${prose('Four people are already reading. A new request arrives with 2,048 tokens. Reserve one decode per stream on every tick and vary the new prompt’s share. Each column is one tick. Its duration depends on the GPU.')}
    <div class="trace-controls"><label>Prefill cap<select id="engine-cap">${[2048,512,256,128,64].map(n => `<option value="${n}" ${n===256?'selected':''}>${n===2048?'One shot · ':''}${n} tokens</option>`).join('')}</select></label>
      <label>Step through the schedule<input id="engine-step" type="range" min="1" max="8" step="1" value="1"></label></div>
    <div id="engine-state" aria-live="polite">${traceGraphic(256,1)}</div>
    <p class="plan-note">Token counts only. Use Build 10 to measure latency and goodput.</p></section>`;
}

function updateEngineTrace(input) {
  const cap = Number($('#engine-cap').value), slider = $('#engine-step');
  slider.max = Math.ceil(2048 / cap);
  if (input.id === 'engine-cap') slider.value = 1;
  $('#engine-state').innerHTML = traceGraphic(cap,Number(slider.value));
}

function engineIndex() {
  const done = pathDone('engine'), next = builds.findIndex((_,i) => !done.includes(i));
  const cloud = course.overview.capstone.text, split = cloud.indexOf('. ');
  return `<div class="reading">
    ${pageHead('Build an inference engine','How much prompt work can you fit between streamed tokens? Build a real PyTorch decoder and scheduler, then test your answer on one RTX 4090.',`<div class="lesson-meta">${textLink('#plan','Study plan')}<i></i>10 builds<i></i>Qwen2.5 · 0.5B</div>`)}
    <section class="surface resume-card build-resume">
      <div class="path-header"><span class="cap-label">${icon('inference')}Engine capstone</span>${mono(done.length+' / '+builds.length+' builds')}</div>
      ${bar(done.length,builds.length)}
      <h2>${next < 0 ? 'Review the final experiment' : esc(builds[next].title)}</h2>
      <p>After each unit’s five tasks, do its matching build in the same folder. The starter loads the weights and supplies tests and a benchmark. You implement the model, KV cache, queue and scheduling loop. Your checks and notes stay on this device.</p>
      <div class="study-links">${buttonLink('#engine/'+(next<0?10:next+1),next<0?'Open report guide':(done.length?'Continue build ':'Start build ')+(next+1),'play')}
        <a class="text-link" href="./tools/engine-starter.zip" download>Download starter ZIP ${icon('down')}</a></div>
      ${fold('Scope and prerequisites',prose('Use the existing Ubuntu environment and local checkpoint. Start on CPU. The final performance experiment uses CUDA. The model runs in one Python process with PyTorch operations and pre-trained weights. Use Transformers for reference checks only. Custom kernels, distributed inference, a new HTTP service and training are outside this project.') + `<div class="study-links">${textLink('#engine/1','Setup instructions')}${textLink('#first-token/connect','Connect to Ubuntu')}</div>`)}
    </section>
    <section class="page-section">${sectionHead('Build sequence',textLink('#plan','Study units'))}
      <nav class="unit-list list-surface" aria-label="Engine builds">${builds.map((b,i) =>
        `<a href="#engine/${i+1}" class="unit-row${done.includes(i)?' completed':''}"><span class="unit-number">${pad(i+1)}</span>
        <span class="row-copy"><strong>${esc(b.title)}</strong><span>${esc(b.ask)}</span></span>
        <span class="task-count">${done.includes(i)?'Checked ✓':esc(b.file)}</span>${icon('chevron')}</a>`).join('')}</nav>
    </section>
    ${engineTrace()}
    ${sources([
      {title:'Qwen2.5-0.5B-Instruct configuration',url:'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/7ae557604adf67be50417f59c2c2f167def9a775/config.json',description:'Check the head counts, layer count and tied embedding before deriving the memory footprint.'},
      {title:'PyTorch attention reference',url:'https://docs.pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html',description:'Compare your explicit rectangular mask with the reference convention on non-square inputs.'},
      {title:'Transformers Qwen2 implementation',url:'https://github.com/huggingface/transformers/blob/main/src/transformers/models/qwen2/modeling_qwen2.py',description:'After writing your decoder, compare the order of rotation, normalization and residual additions. Your installed version is the numerical reference.'}
    ],'Check your reasoning')}
    <section class="surface capstone"><div class="cap-label">${icon('layers')}Companion project</div><h3>A private inference cloud</h3>
      <ol class="topology" aria-label="Cloud architecture">${cloud.slice(0,split).split(' → ').map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
      <p>${esc(cloud.slice(split+2))}</p><p>Use the cloud labs to study the full service. Use the engine to isolate what happens between admission and the next token.</p>
      ${textLink('#first-token/connect','Connect to the workstation')}</section>
  </div>`;
}

function engineUnit(index) {
  const b = builds[index], n = index+1;
  const run = engineRun('check.py '+n) + (n===9?' &&\n  ../.venv/bin/python -B bench.py --dry-run':'');
  return `<div class="reading">
    ${pathNav('engine',builds.map((_,i)=>[i+1,pad(i+1)]),index)}
    ${pageHead(b.title,b.ask,`<div class="lesson-meta">${textLink('#engine','All builds')}<i></i>${mono('Build '+pad(n)+' / '+builds.length)}<i></i>${textLink('#plan/'+n,'Unit '+pad(n)+' · '+workbook.units[index].title)}</div>`)}
    ${n===1 ? engineSetup() : ''}
    <section class="surface reading-block build-guide">
      <div class="block-heading">${iconTile('pencil','violet',true)}<h2>Edit ${esc(b.file)}</h2></div>
      <div class="build-files">${mono(b.edit)}<span>~/systems-lab/engine-lab</span></div>
      ${n===1?prose('Open model.py in your editor on Ubuntu. Replace the two Unit 01 placeholders with your own PyTorch operations. Leave the later placeholders for their units.'):''}
      <ol class="build-list">${b.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
      ${fold('Need a hint?',prose(b.hint))}
      ${n>1?`<div class="study-links">${textLink('#engine/'+index,'Previous build')}${textLink('#engine/1','Starter and setup')}</div>`:''}
    </section>
    ${n===9 ? engineTrace() : ''}
    <section class="surface reading-block">
      <div class="block-heading">${iconTile('terminal','violet',true)}<h2>Check your work</h2></div>
      ${snippet('Terminal C · CPU check '+pad(n),run)}
      ${prose('Look for PASS '+pad(n)+'. '+(n===10?'That checks the timing function. The experiment below completes the build.':b.test))}
      ${n===1 ? prose('“Next implementation” points to the first missing function. A failing assertion shows which contract to revisit. Keep the checks unchanged so each unit can test your work.'):''}
    </section>
    ${n===8 || n===9 ? engineDemo(n===9) : ''}
    ${n===10 ? engineBenchmark() : ''}
    <section class="surface reading-block">
      ${n===10 ? prose(b.test) : ''}
      ${noteBox('sys-unit-engine-'+index,'Build '+pad(n)+' evidence',b.evidence)}
      ${pathMark('engine',index,n===10?'I verified the implementation and wrote the benchmark report':'I passed the check and can explain the result')}
      <div class="study-links">${textLink('#plan/'+n,'Return to unit '+n)}${n<10?textLink('#engine/'+(n+1),'Next build'):textLink('#engine','Review all builds')}</div>
    </section>
    <div class="return-line">${buttonLink(n<10?'#plan/'+(n+1):'#progress',n<10?'Continue to unit '+(n+1):'Review your progress',n<10?'layers':'progress',true)}</div>
  </div>`;
}
