'use strict';

const ramanPlan = (() => {
  // A former lab can span several daily tasks. Display its evidence once
  // without changing the learner's day marks or the original storage keys.
  function stored(k, fallback) {
    try { return JSON.parse(read(k)) ?? fallback; } catch { return fallback; }
  }
  function prior(d) {
    const i = formerLabDays.indexOf(d);
    if (i < 0) return '';
    const marks = stored('sys-path-byom', []);
    const checked = Array.isArray(marks) && marks.includes(i);
    const raw = stored('sys-unit-byom-' + i, '');
    const note = typeof raw === 'string' ? raw : '';
    if (!checked && !note) return '';
    return 'Earlier BYOM lab ' + pad(i+1) + (checked ? ' · completed' : '') + (note ? '\n'+note : '');
  }
  function previousEntry(d) {
    const text = prior(d);
    return text ? `<details><summary>Earlier BYOM evidence</summary><p class="note">${esc(text)}</p></details>` : '';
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

  function readings(d, week) {
    const sources = (servingDays[d]?.sources || []).map(i => servingSources[i]);
    const refs = new Map(week.refs.map(([title,url]) => [url, [title,'']]));
    for (const source of sources) {
      for (const [title,url,why] of source.refs) refs.set(url,[title,why]);
    }
    const links = sources.map(({link:[path,title]}) =>
      `<a class="ref" href="foundations.html${path}">${esc(title)} →</a>`);
    const external = Array.from(refs, ([url,[title,why]]) => ext([title,url]) +
      (why ? `<p>${esc(why)}</p>` : ''));
    return `<details><summary>Reading and references · ${links.length+refs.size} sources</summary>
      ${links.join('')}${external.join('')}</details>`;
  }

  function practice(i,d) {
    const task = servingDays[d];
    const steps = task?.guide || [];
    const commands = task?.blocks || [];
    const downloads = [];
    if ([10,11,13,41,56,57,63,79,80,82].includes(d))
      downloads.push('<a href="tools/byom_probe.py" download>Streaming client ↓</a>');
    if (d>=78 && d<=84)
      downloads.push('<a href="tools/byom-report.md" download>Report template ↓</a>');
    const links = {
      13: [10,11], 40: [11,13], 41: [40], 46: [40], 52: [11],
      55: [40,44,53], 56: [41,55], 57: [18,56], 61: [59,60],
      63: [57,61], 76: [61,62], 80: [13,41,56,57], 82: [61,76]
    };
    const earlier = (links[d] || []).map(day =>
      `<a href="#day/${day}">Day ${day} · ${esc(days[day-1].title)}</a>`);
    const weekly = !task || [18,21,36,37,38,39,41,42,45,46,47,48,49,57,61,65,76,79].includes(d);
    const label = d===1 ? 'Set up your first session' : task ? 'CPU practice · week '+(i+1) : 'Lab commands and prerequisites';
    return `${steps.length===1 ? '<p>'+esc(steps[0])+'</p>' : steps.length ?
        '<ol class="plan-steps">'+steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol>' : ''}
      ${d===52 ? budget() : ''}
      ${downloads.length ? '<div class="actions">'+downloads.join('')+'</div>' : ''}
      ${commands.length ? `<details open><summary>Day ${d} · commands and examples</summary>
        ${commands.map(([label,code])=>snippet(label,code)).join('')}</details>` : ''}
      ${weekly ? `<details ${d===1?'open':''}><summary>${label}</summary>${infraLab(i,d)}</details>` : ''}
      ${earlier.length ? `<details><summary>Revisit earlier steps</summary><div class="related-days">${earlier.join('')}</div></details>` : ''}`;
  }

  document.addEventListener('input', e => {
    if (!e.target.closest('.plan-budget')) return;
    const count = Number($('#plan-sequences').value);
    $('#plan-count').value = count;
    $('#plan-estimate').innerHTML = readout(Number($('#plan-context').value),count);
  });
  return {readings,practice,prior,previousEntry};
})();
