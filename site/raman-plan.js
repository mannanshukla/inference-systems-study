'use strict';

// Share the lab content and saved evidence with the previous study-plan page.
// The original 90-day course owns byom-v1-* and its completion meter.
const ramanPlan = (() => {
  const relatedDays = [10, 11, 36, 55, 43, 52, 49, 58, 61, 78];
  const progressKey = 'sys-path-byom';
  const noteKey = i => 'sys-unit-byom-' + i;
  function stored(k, fallback) {
    try { return JSON.parse(read(k)) ?? fallback; } catch { return fallback; }
  }
  function complete() {
    const list = stored(progressKey, []);
    return new Set(Array.isArray(list) ? list.filter(i => Number.isInteger(i) && byomLabs[i]) : []);
  }
  const evidence = i => {
    const value = stored(noteKey(i), '');
    return typeof value === 'string' ? value : '';
  };
  const downloadLink = (file, title) => `<a href="tools/${file}" download>${title} ↓</a>`;

  function index() {
    const finished = complete();
    const current = byomLabs.findIndex((_,i) => !finished.has(i));
    const nextLab = current < 0 ? byomLabs.length : current+1;
    const action = current < 0 ? 'Review the report' : (finished.size ? 'Continue lab ' : 'Start lab ') + pad(nextLab);
    return `<div class="eyebrow">Bring your own model / ${finished.size} of ${byomLabs.length} labs</div>
      <h1>BYOM on Raman</h1>
      <p class="lead">Take your rollout controller from a mock worker to a real model on one RTX 4090. Serve it with NVIDIA Dynamo and vLLM, then recover from a failed update.</p>
      <div class="actions"><a class="btn" href="#byom/${nextLab}">${action} →</a>
        <a href="#project">Project brief →</a>${downloadLink('byom-report.md','Report template')}</div>
      <div class="exit"><div class="eyebrow">How this fits the 90 days</div>
        Start with the <a href="#day/1">Day 1 checkout</a>. Follow these labs over five weeks or alongside the linked course days. The GPU work reuses your Go gateway, planner and ModelDeployment API. Lab checks are separate from your daily progress.</div>
      ${byomWeeks.map((week,w) => `<section class="plan-week">
        <div class="eyebrow">Week ${pad(w+1)}</div><h2>${esc(week)}</h2>
        ${[w*2,w*2+1].map(i => `<a class="row plan-row" href="#byom/${i+1}">
          <small>${finished.has(i)?'✓':pad(i+1)}</small>
          <span>${esc(byomLabs[i].title)}<small>${esc(byomLabs[i].mode)} · ${esc(byomLabs[i].hours)} · Day ${relatedDays[i]}</small></span>
          <span aria-hidden="true">→</span></a>`).join('')}</section>`).join('')}
      <h2>Who owns what?</h2>
      <p>Your Go controller validates a pinned model and writes a DynamoGraphDeployment. The NVIDIA operator creates the frontend and worker. Your gateway drains active requests during swaps.</p>
      <div class="box"><b>Request path</b><p>Client → Go gateway → Dynamo frontend → vLLM worker on the 4090</p>
        <b>Deployment path</b><p>ModelDeployment → Go controller → Dynamo graph → NVIDIA operator</p></div>
      <h2>What counts as done?</h2>
      <p>Show a real completion, reject an oversized profile without stopping the healthy worker, then restore it after a failed swap. Measure the interruption. Restart the controller during recovery and verify that it leaves the rejected revision blocked.</p>
      <p>Keep mock tests and GPU measurements separate. If the card is occupied, work on Labs <a href="#byom/5">05</a> and <a href="#byom/6">06</a> on CPU. The 128 GB of host RAM and 24 GB of GPU memory have separate budgets.</p>
      <div class="actions"><a href="#course">All 90 days →</a><a href="foundations.html#plan">Systems Lab foundations →</a></div>`;
  }

  function readout(context, sequences) {
    const b = byomEstimate(context,sequences);
    return `<b>${b.fits?'Fits estimate':'Over budget'} · ${b.total.toFixed(3)} / ${b.cap.toFixed(1)} GiB</b>
      <meter value="${Math.min(b.total,b.cap)}" min="0" max="${b.cap}" aria-label="Estimated memory used"></meter>
      <small>Fixed allowance ${b.fixed} GiB · KV cache ${b.kv.toFixed(3)} GiB</small>`;
  }
  function budget() {
    return `<div class="box plan-budget"><div class="eyebrow">Simulation / BF16 KV cache</div>
      <p>Qwen2.5 0.5B uses 2 caches × 24 layers × 2 KV heads × 64 dimensions × 2 bytes per token. Try 32,768 tokens and 32 sequences.</p>
      <label>Tokens per sequence <select id="plan-context">${[512,2048,4096,8192,16384,32768].map(n=>`<option${n===4096?' selected':''}>${n}</option>`).join('')}</select></label>
      <label>Concurrent sequences · <output id="plan-count" for="plan-sequences">4</output><input type="range" min="1" max="64" value="4" id="plan-sequences"></label>
      <div id="plan-estimate" aria-live="polite">${readout(4096,4)}</div>
      <p>Example only. Assume 1 GiB of weights, 3 GiB of runtime overhead, a 2 GiB reserve, 16-token blocks and a cap of 70% of 24 GiB. Substitute measured values before admitting real workloads.</p></div>`;
  }

  function lab(i) {
    const item = byomLabs[i], number = i+1, day = relatedDays[i];
    const checked = complete().has(i);
    const downloads = [1,2,10].includes(number) ? downloadLink('byom_probe.py','Local probe')+' '+downloadLink('byom-report.md','Report template') : '';
    return `<div class="eyebrow"><a href="#byom">BYOM</a> / Lab ${pad(number)} of 10 · ${esc(item.mode)} · ${esc(item.hours)}</div>
      <h1>${esc(item.title)}</h1><p class="lead">${esc(item.ask)}</p>
      <div class="actions"><a href="#day/${day}">Day ${day} · ${esc(days[day-1].title)} →</a>${downloads}</div>
      <p>${esc(item.concept)}</p>
      ${number===1 ? '<p>Start with <a href="#setup">Workstation lab</a> if you haven’t set up ~/byom. Keep the CPU exercises in kind-byom and use a separate GPU sandbox for Dynamo.</p>' : ''}
      ${number===6 ? budget() : ''}
      <h2>On Raman</h2><ol class="plan-steps">${item.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
      ${item.blocks.map(([label,code])=>snippet(label,code)).join('')}
      <details><summary>Reading and references</summary>
        <a class="ref" href="foundations.html${item.link[0]}">${esc(item.link[1])} →</a>
        ${item.refs.map(([title,url,why])=>ext([title,url])+`<p>${esc(why)}</p>`).join('')}</details>
      <div class="exit"><div class="eyebrow">Check your work</div>${esc(item.check)}</div>
      <h2>Lab notebook</h2><label for="plan-note">${esc(item.evidence)}</label>
      <textarea id="plan-note" data-plan-note="${i}" placeholder="Save an observation and its limits. Leave out private details.">${esc(evidence(i))}</textarea>
      <div class="actions"><button class="btn" data-plan-finish="${i}" aria-pressed="${checked}">${checked?'✓ Completed · undo':'Mark lab complete'}</button>
        ${number>1?`<a href="#byom/${number-1}">← Previous</a>`:''}
        ${number<10?`<a href="#byom/${number+1}">Next lab →</a>`:'<a href="#notes">Notebook →</a>'}
        <a href="#byom">All labs →</a></div>`;
  }

  function notebook() {
    const finished = complete();
    const entries = byomLabs.map((item,i) => finished.has(i) || evidence(i) ?
      `<div class="box"><a class="row" href="#byom/${i+1}"><small>${finished.has(i)?'✓':pad(i+1)}</small>${esc(item.title)}</a>
      <p class="note">${esc(evidence(i))}</p></div>` : '').join('');
    return entries ? `<h2>BYOM labs</h2><button data-plan-export>Export lab notes ↓</button>${entries}` : '';
  }
  document.addEventListener('input', e => {
    if (e.target.hasAttribute('data-plan-note')) save(noteKey(Number(e.target.dataset.planNote)), JSON.stringify(e.target.value));
    if (e.target.closest('.plan-budget')) {
      const count = Number($('#plan-sequences').value);
      $('#plan-count').value = count;
      $('#plan-estimate').innerHTML = readout(Number($('#plan-context').value),count);
    }
  });
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-plan-finish],[data-plan-export]');
    if (!button) return;
    const finished = complete();
    if (button.hasAttribute('data-plan-export')) {
      const body = byomLabs.map((item,i)=>`## [${finished.has(i)?'x':' '}] ${pad(i+1)} ${item.title}\n\n${evidence(i)}`).join('\n\n');
      download('byom-dynamo-notes.md',body);
      return;
    }
    const i = Number(button.dataset.planFinish);
    if (finished.has(i)) finished.delete(i);
    else finished.add(i);
    save(progressKey,JSON.stringify([...finished].sort((a,b)=>a-b)));
    button.textContent = finished.has(i) ? '✓ Completed · undo' : 'Mark lab complete';
    button.setAttribute('aria-pressed',String(finished.has(i)));
  });
  return {page: n => /^[1-9]$|^10$/.test(n) ? lab(Number(n)-1) : index(), notebook};
})();
