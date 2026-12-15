'use strict';

function rangeField(key, name, min, max, step, value, unit = '') {
  return `<div class="lab-field"><div><label for="val-${key}">${name}</label>
    <span data-value="${key}" aria-hidden="true"></span></div>
    <input id="val-${key}" name="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}"></div>`;
}

function toggleField(key, name) {
  return `<label class="check-row lab-switch"><input name="${key}" type="checkbox"><span>${name}</span></label>`;
}

function optionField(key, name, options) {
  return `<label class="lab-field">${name}<select name="${key}">${options.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>`;
}

const examples = {
  routing: {
    title: 'Race two workers',
    description: 'A and B receive the same 1,000-token prompt in this comparison. B is idle with an empty cache.',
    fields: () => rangeField('wait','A’s queue delay',0,120,4,40,' ms') +
      rangeField('hint','Reported prefix',0,960,80,800,' tokens') + toggleField('stale','Evict the prefix without telling the router'),
    results: ({wait,hint,stale}) => {
      const {pick, compute, actual, predicted, regret} = routeOne(wait,hint,stale);
      const barRow = (name, delay, prefill, time) => `<div class="worker-line"><strong>${name}</strong>
        <div class="time-track" aria-label="${delay} ms waiting, ${prefill} ms prefill, 20 ms fixed">
          <i class="waiting" style="width:${delay / 2.4}%"></i><i class="prefilling" style="width:${prefill / 2.4}%"></i><i class="overhead" style="width:8.3333%"></i>
        </div><span>${time} ms</span></div>`;
      return `<div class="lab-legend"><span><i class="waiting"></i>Queue</span><span><i class="prefilling"></i>Prefill</span><span><i class="overhead"></i>Fixed</span></div>
        ${barRow('A',wait,compute,actual[0])}${barRow('B',0,100,actual[1])}
        <div class="lab-verdict"><strong>Router picks ${'AB'[pick]} · ${actual[pick]} ms</strong>
        <span class="${regret ? 'costly' : 'ok'}">${regret ? '+' + regret + ' ms extra' : actual[0] === actual[1] ? 'Tie' : 'Fastest route'}</span></div>
        <p>Predicted time for A is ${predicted} ms. ${stale && hint ? 'The prefix is gone, so A must process all 1,000 tokens.' : `Reusing ${hint} tokens saves ${hint / 10} ms.${predicted === 120 ? ' Ties favor the shorter queue, then A.' : ''}`}
        Actual time on A is ${wait} + ${compute} + 20 = ${actual[0]} ms.</p>`;
    }
  },
  replay: {
    title: 'Replay a fixed trace',
    description: '200 requests · 800 shared tokens · 150 ms deadline',
    fields: () => rangeField('gap','Time between arrivals',20,120,5,60,' ms') + toggleField('stale','Keep sending stale cache hints'),
    results: ({gap,stale}) => {
      const rows = ['queue','prefix','estimate'].map(name => ({name, ...replayRoute(name, gap, stale)}));
      return `<div class="results-table"><table><caption>First token in milliseconds</caption>
        <thead><tr><th>Policy</th><th>Hits</th><th>p50</th><th>p95</th><th>p99</th><th>On time</th></tr></thead>
        <tbody>${rows.map(r => `<tr><th scope="row">${r.name}</th><td>${r.hits}</td><td>${r.p50}</td><td>${r.p95}</td><td>${r.p99}</td><td>${r.onTime}/200</td></tr>`).join('')}</tbody></table></div>
        <p>${stale ? 'A reported match no longer saves any work. Watch how fast the queue grows on A.' : 'A hit counts reused work. Compare it with the number of people who actually met the deadline.'}</p>`;
    }
  },
  memory: {
    title: 'Size the KV cache',
    description: 'One sequence · 24 layers · 64 values per head',
    fields: () => rangeField('tokens','Context length',128,16384,128,4096,' tokens') +
      optionField('heads','KV heads',[[2,'2 · GQA'],[1,'1 · MQA'],[14,'14 · MHA']]) +
      optionField('bytes','Bytes per value',[[2,'2 · 16-bit'],[1,'1 · 8-bit']]),
    results: ({tokens,heads,bytes}) => {
      const size = kvBytes(1, heads, bytes);
      return labStats([['Per token',size / 1024 + ' KiB'],['Total cache',size * tokens / 2**20 + ' MiB']]) +
        `<p>2 × 24 × ${heads} × 64 × ${bytes} = ${size.toLocaleString('en-US')} bytes per token. ${tokens > 4096 ? 'This exceeds the 4,096-token lab limit. ' : ''}This is a capacity estimate. It excludes scale metadata, allocator padding and weights.</p>`;
    }
  },
  budget: {
    title: 'Spend one scheduler step',
    description: 'Give active streams one token each, then fit as much of a 20-token prompt as possible.',
    fields: () => rangeField('active','Active streams',0,12,1,4) + rangeField('cap','Step budget',1,32,1,12,' tokens'),
    results: ({active,cap}) => {
      const {decode,prefill,delayed,remaining,idle} = splitBudget(cap,active);
      return `<div class="token-slots" aria-hidden="true">${Array.from({length:cap}, (_,i) => `<i class="${i < decode ? 'waiting' : i < decode + prefill ? 'prefilling' : ''}"></i>`).join('')}</div>
        <div class="lab-legend"><span><i class="waiting"></i>${decode} decode</span><span><i class="prefilling"></i>${prefill} prefill</span><span>${idle} unused</span></div>
        <p>${remaining} prompt tokens remain. ${delayed ? `${delayed} active streams miss this step. Repeating the same priority order can starve them.` : 'Every active stream can advance.'}</p>`;
    }
  },
  draft: {
    title: 'Verify a greedy draft',
    description: 'The draft proposes “red”, “green”, “blue”. Change how many leading tokens the target confirms.',
    fields: () => rangeField('accepted','Matching prefix',0,3,1,1,' tokens'),
    results: ({accepted}) => `<div class="draft-row">${['red','green','blue'].map((v,i) => i < accepted ? `<span>${v}</span>` : `<del>${v}</del>`).join('')}<strong>+ ${accepted === 3 ? 'bonus' : 'correction'}</strong></div>
      ${labStats([['Tokens emitted',accepted + 1],['Draft slots discarded',3 - accepted]])}
      <p>${accepted < 3 ? `Discard the suffix starting at proposal ${accepted + 1}. Continue from the target’s correction.` : 'All proposals match. The target supplies the next token.'} The next step must use the committed sequence length.</p>`
  },
  offload: {
    title: 'Time a cache transfer',
    description: 'One serial transfer with 0.5 ms of startup. Vary the size and the effective bandwidth.',
    fields: () => rangeField('size','Transfer size',4,256,4,64,' MiB') + rangeField('bandwidth','Effective bandwidth',1,64,1,16,' GiB/s') + rangeField('recompute','Recompute time',1,30,1,6,' ms'),
    results: ({size, bandwidth, recompute}) => {
      const transfer = 0.5 + 1000 * size / (1024 * bandwidth);
      return labStats([['Transfer',transfer.toFixed(2) + ' ms'],['Recompute',recompute + ' ms']]) +
        `<p>${transfer === recompute ? 'Both take the same time.' : `${transfer < recompute ? 'Transfer' : 'Recompute'} saves ${Math.abs(transfer - recompute).toFixed(2)} ms.`} Divide ${size} MiB by ${bandwidth * 1024} MiB/s, convert seconds to milliseconds and add startup.</p>`;
    }
  },
  burst: {
    title: 'Bound the queue',
    description: 'All clients arrive together. Eight slots each finish one job every 120 ms. Excess requests are rejected immediately. No traffic is generated.',
    fields: () => rangeField('clients','Virtual clients',16,1200,16,1024) + rangeField('queue','Waiting room',0,1200,8,256),
    results: ({clients,queue}) => {
      const r = burstModel(clients,queue);
      return `<div class="lab-verdict"><strong>${r.admitted} completed</strong><span class="${r.rejected ? 'costly' : 'ok'}">${r.rejected} rejected</span></div>` +
        labStats([['p50',r.p50 + ' ms'],['p95',r.p95 + ' ms'],['p99',r.p99 + ' ms']]) +
        `<p>Only admitted jobs count toward these percentiles. The last one finishes at ${r.last} ms. A shorter queue can improve the reported tail while refusing more users.</p>`;
    }
  },
  cost: {
    title: 'Choose an eligible model',
    description: 'These fictional models have fixed scores and latency estimates. Assume both tokenizers give the same counts. Rates are dollars per million input / output tokens.',
    fields: () => rangeField('prompt','Input',128,4096,128,1024,' tokens') + rangeField('output','Output limit',128,2048,128,512,' tokens') +
      rangeField('quota','User quota left',128,6144,128,2048) + rangeField('minimum','Quality floor',60,100,5,80,' / 100') +
      rangeField('deadline','p95 deadline',100,700,20,500,' ms'),
    results: ({prompt, output, quota, minimum, deadline}) => {
      const {reserve,models,picked} = priceRoute(prompt, output, quota, minimum, deadline);
      return `<div class="lab-verdict"><strong>${picked ? 'Choose ' + picked.name : 'Decline request'}</strong>
        <span>${picked ? 'Reserve ' + reserve + ' tokens' : 'No eligible model'}</span></div>
        ${models.map(m => `<p><strong>${m.name} · $${m.cost.toFixed(6)} maximum</strong> · ${m.reasons.length ? 'Fails ' + m.reasons.join(', ') : 'Eligible'}<br>
          ${m.context} context · ${m.score}/100 · ${m.latency} ms · $${m.input} / $${m.output}</p>`).join('')}
        <p>${prompt} input + ${output} output = ${reserve} tokens requested. ${picked ? 'Release unused output allowance once, even if the stream ends early.' : 'Keep the quota unchanged.'}</p>`;
    }
  }
};

function labStats(pairs) {
  return `<dl class="lab-stats">${pairs.map(([key,value]) => `<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}

function experimentPanel(name) {
  if (!name) return '';
  if (name === 'connection') {
    const ports = [['vLLM',18000,8000],['Gateway',18081,8080],['Grafana',13000,3000],['Prometheus',19090,9090]];
    return `<section class="surface reading-block port-map"><div class="block-heading">${iconTile('lock','violet',true)}<h2>Private SSH tunnel</h2></div>
      <table><thead><tr><th>Service</th><th>Mac</th><th aria-label="to"></th><th>Ubuntu</th></tr></thead>
      <tbody>${ports.map(([label,left,right]) => `<tr><th scope="row">${label}</th><td>${left}</td><td>→</td><td>${right}</td></tr>`).join('')}</tbody></table>
      <p class="muted">Both ends use 127.0.0.1. SSH links each pair of ports. The website never opens the connection.</p></section>`;
  }
  if (name === 'stream') {
    return `<section class="surface reading-block"><div class="block-heading">${iconTile('clock','violet',true)}<h2>Client timeline</h2></div>
      <ol class="stream-steps">${[['Send','Start the clock'],['Headers','Status available'],['First text','Content is visible'],['Done','Stream complete']].map(([label,caption]) => `<li><strong>${label}</strong><span>${caption}</span></li>`).join('')}</ol></section>`;
  }
  const model = examples[name];
  return `<section class="surface reading-block simulation" data-sim="${name}">
    <div class="block-heading">${iconTile('experiment','violet',true)}<h2>${model.title}</h2><span class="block-count">Simulation</span></div>
    <p class="sim-intro">${model.description}</p><div class="sim-fields">${model.fields()}</div>
    <div class="sim-result" aria-live="polite" aria-atomic="true"></div></section>`;
}

function updateExperiment(panel) {
  const params = {};
  panel.querySelectorAll('input, select').forEach(field => {
    params[field.name] = field.type === 'checkbox' ? field.checked : Number(field.value);
    if (field.type !== 'range') return;
    const display = params[field.name].toLocaleString('en-US') + field.dataset.unit;
    panel.querySelector(`[data-value="${field.name}"]`).textContent = display;
    field.setAttribute('aria-valuetext', display);
    field.style.setProperty('--level', 100 * (field.value - field.min) / (field.max - field.min) + '%');
  });
  panel.querySelector('.sim-result').innerHTML = examples[panel.dataset.sim].results(params);
}
