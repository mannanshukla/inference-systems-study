'use strict';

// Deterministic teaching models. All durations are in milliseconds.
// The first two models use the same assumptions as tools/routing_lab.py.
function chooseWorker(policy, waits, hint) {
  const scores = policy === 'prefix' ? [-hint, 0] :
    policy === 'queue' ? waits : [waits[0] + 120 - hint / 10, waits[1] + 120];
  if (scores[0] === scores[1]) return waits[0] <= waits[1] ? 0 : 1;
  return scores[0] < scores[1] ? 0 : 1;
}

function routeOne(wait, hint, stale) {
  const pick = chooseWorker('estimate', [wait, 0], hint);
  const compute = 100 - (stale ? 0 : hint / 10);
  const actual = [wait + compute + 20, 120];
  return { pick, compute, actual, predicted: wait + 120 - hint / 10,
    regret: actual[pick] - Math.min(...actual) };
}

function replayRoute(policy, gap, stale) {
  const free = [0, 0], delays = [];
  let hits = 0;
  for (let i = 0; i < 200; i++) {
    const arrival = i * gap;
    const waits = free.map(t => Math.max(t - arrival, 0));
    const hint = i % 4 === 3 ? 0 : 800;
    const worker = chooseWorker(policy, waits, hint);
    const reuse = worker === 0 && !stale ? hint : 0;
    if (reuse) hits++;
    const delay = waits[worker] + 120 - reuse / 10;
    free[worker] = arrival + delay;
    delays.push(delay);
  }
  delays.sort((a, b) => a - b);
  return { hits, p50: delays[99], p95: delays[189], p99: delays[197],
    onTime: delays.filter(ms => ms <= 150).length };
}

function burstModel(clients, queue) {
  const slots = 8, admitted = Math.min(clients, queue + slots);
  const finish = rank => Math.ceil(rank / slots) * 120;
  const percentile = fraction => finish(Math.ceil(admitted * fraction));
  return { admitted, rejected: clients - admitted, p50: percentile(.5),
    p95: percentile(.95), p99: percentile(.99), last: finish(admitted) };
}

function splitBudget(cap, active) {
  const decode = Math.min(active, cap);
  const prefill = Math.min(20, cap - decode);
  return { decode, prefill, delayed: active - decode, remaining: 20 - prefill, idle: cap - decode - prefill };
}

function kvBytes(tokens, heads, bytes) {
  return tokens * 2 * 24 * heads * 64 * bytes;
}

function priceRoute(prompt, output, quota, minimum, deadline) {
  const reserve = prompt + output;
  // Synthetic rates in dollars per million input/output tokens.
  const models = [
    { name: 'Small', context: 2048, score: 80, latency: 160, input: 1, output: 3 },
    { name: 'Large', context: 4096, score: 95, latency: 420, input: 4, output: 12 }
  ].map(m => {
    const reasons = [];
    if (reserve > quota) reasons.push('quota');
    if (reserve > m.context) reasons.push('context');
    if (m.score < minimum) reasons.push('quality');
    if (m.latency > deadline) reasons.push('latency');
    return { ...m, reasons, cost: (prompt * m.input + output * m.output) / 1e6 };
  });
  const picked = models.filter(m => !m.reasons.length).sort((a,b) => a.cost - b.cost)[0];
  return { reserve, models, picked };
}
