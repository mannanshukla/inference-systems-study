'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');

const site = join(__dirname, '..', 'site');
const file = name => readFileSync(join(site, name), 'utf8');
const library = JSON.parse(file('library.json'));
const workbook = JSON.parse(file('workbench.json'));
const lessons = library.curriculum.lessons;
const questions = library.interview.questions;
const models = vm.createContext({});
vm.runInContext(file('models.js'), models);

test('original storage indices stay aligned with their lessons and interview prompts', () => {
  assert.equal(lessons.length, 16);
  lessons.forEach((lesson, i) => {
    assert.equal(lesson.id, i + 1);
    for (const field of ['question','reason','example','predict','answer','terminal','code','observe']) {
      assert.ok(lesson.guide[field], `${i+1} missing ${field}`);
    }
    for (const n of lesson.guide.practice) assert.equal(questions[n - 1].id, n);
    if (lesson.guide.link) assert.ok(workbook.paths['first-token'].units.some(unit => unit.id === lesson.guide.link));
  });
  questions.forEach((q, i) => {
    assert.equal(q.id, i + 1);
    assert.ok(lessons.some(l => l.guide.practice.includes(q.id)));
  });
});

test('every session, lab step, simulation and download resolves', () => {
  assert.equal(workbook.units.length, 10);
  const routes = new Set(['#stories','#setup']);
  lessons.forEach(l => {
    routes.add('#lesson/' + l.id);
    routes.add('#lab/' + l.id);
  });
  questions.forEach(q => routes.add('#question/' + q.id));
  const blocks = [];
  for (const [key,path] of Object.entries(workbook.paths)) {
    for (const unit of path.units) {
      const link = '#' + key + '/' + unit.id;
      assert.ok(!routes.has(link));
      routes.add(link);
      assert.ok(lessons[unit.lesson - 1] && questions[unit.q - 1]);
      blocks.push(...unit.blocks);
    }
  }
  const simulations = vm.runInNewContext(file('experiments.js') + '\nObject.keys(examples)');
  for (const unit of workbook.units) {
    assert.equal(unit.sessions.length, 5);
    assert.ok(unit.question && unit.outcome);
    for (const n of unit.lessons) assert.equal(lessons[n - 1].id,n);
    for (const n of unit.questions) assert.equal(questions[n - 1].id,n);
    for (const link of unit.practice) assert.ok(routes.has(link),link);
    for (const [, , link] of unit.sessions) assert.ok(routes.has(link), link);
    blocks.push(...(unit.blocks || []));
  }
  assert.deepEqual(new Set(workbook.units.flatMap(u => u.lessons)),new Set(lessons.map(l => l.id)));
  for (const {experiment} of [...workbook.units, ...Object.values(workbook.paths).flatMap(p => p.units)]) {
    if (experiment) assert.ok(['connection','stream',...simulations].includes(experiment),experiment);
  }
  for (const block of blocks) {
    if (block.download) assert.ok(statSync(join(site,'tools',block.download)).size > 0);
    for (const [url] of block.links || []) assert.ok(routes.has(url), url);
  }
});

test('task progress still resumes the first incomplete unit across all 50 saved slots', () => {
  const saved = [];
  const plan = vm.runInNewContext(file('workbench.js') + '\n({unitsComplete,nextStudyIndex,pathTotal})',
    { workbook, indices: key => key === 'sys-path-plan' ? saved : [] });
  assert.equal(plan.pathTotal('plan'), 50);
  for (let i=0; i<50; i++) {
    assert.equal(plan.nextStudyIndex(), Math.floor(i/5));
    assert.equal(plan.unitsComplete(), Math.floor(i/5));
    saved.push(i);
  }
  assert.equal(plan.nextStudyIndex(), -1);
  assert.equal(plan.unitsComplete(), 10);
  saved.splice(8,1);
  assert.equal(plan.nextStudyIndex(), 1);
  assert.equal(plan.unitsComplete(), 9);
});

test('all workstation snippets parse without executing lab commands', () => {
  const snippets = library.workstation.commands.map(c => c.code);
  for (const {guide} of lessons) {
    assert.ok(guide.checks.length);
    snippets.push(guide.code,...guide.checks.map(c => c.code));
  }
  const pages = [...workbook.units, ...Object.values(workbook.paths).flatMap(p => p.units)];
  for (const page of pages) for (const block of page.blocks || []) {
    for (const [label,code] of block.commands || []) if (!label.startsWith('PromQL')) snippets.push(code);
  }
  const python = [];
  for (const input of snippets) {
    assert.ok(input.trim());
    execFileSync('bash',['-n'],{input});
    for (const match of input.matchAll(/<<'PY'\n([\s\S]*?)\nPY(?:\n|$)/g)) python.push(match[1]);
  }
  assert.ok(python.length >= 10);
  execFileSync('python3',['-I','-B','-c','import ast,json,sys; list(map(ast.parse,json.load(sys.stdin)))'],
    { input: JSON.stringify(python) });
});

test('reported hits and actual first-token time can diverge', () => {
  assert.equal(models.routeOne(40,800,false).actual[0],80);
  assert.equal(models.routeOne(80,800,false).pick,1);
  assert.equal(models.routeOne(100,800,false).pick,1);
  assert.equal(models.routeOne(40,800,true).regret,40);
  assert.equal(models.routeOne(0,0,false).pick,0);
});

test('browser and downloadable Python replays agree for fresh and stale traces', () => {
  for (const gap of [20,45,60,100,120]) {
    for (const stale of [false,true]) {
      const output = execFileSync('python3',['-I','-B',join(site,'tools/routing_lab.py'),'--replay',
        '--gap',String(gap),...(stale ? ['--evicted'] : [])],{encoding:'utf8'});
      const rows = output.trim().split('\n').slice(2);
      assert.equal(rows.length,3);
      for (const line of rows) {
        const [policy,hits,p50,p95,onTime] = line.trim().split(/\s+/);
        const result = models.replayRoute(policy,gap,stale);
        assert.deepEqual([result.hits,result.p50,result.p95,result.onTime],
          [Number(hits),Number(p50),Number(p95),parseInt(onTime,10)]);
        assert.ok(result.p99 >= result.p95);
      }
    }
  }
});

test('cache sizing, scheduled tokens, admission limits and price constraints', () => {
  assert.equal(models.kvBytes(4096,2,2),48 * 1024 ** 2);
  assert.equal(models.kvBytes(4096,14,2),336 * 1024 ** 2);
  assert.equal(models.splitBudget(12,4).prefill,8);
  assert.equal(models.splitBudget(2,4).delayed,2);
  assert.equal(models.splitBudget(32,4).idle,8);
  assert.equal(models.burstModel(16,8).last,240);
  const burst = models.burstModel(1024,256);
  assert.equal(burst.admitted + burst.rejected,1024);
  assert.equal(burst.p99,3960);
  assert.equal(models.priceRoute(1024,512,2048,80,500).picked.name,'Small');
  assert.equal(models.priceRoute(1024,512,2048,85,500).picked.name,'Large');
  assert.equal(models.priceRoute(1024,512,2048,85,300).picked,undefined);
  assert.equal(models.priceRoute(1024,512,1535,80,500).picked,undefined);
});

test('every unit links to a build with independent, stable progress and evidence', () => {
  const done = [], original = [0, 8, 49];
  const engine = vm.runInNewContext(file('engine.js') + '\n' + file('workbench.js') +
    '\n({builds, pathDone, engineUnit, unitBuild, capstoneCard, engineIndex})', {
      workbook, course:library, indices: key => key === 'sys-path-plan' ? original : done,
      icon:()=>'', iconTile:()=>'', esc:String, mono:String, pad:String, sectionLabels:{engine:'Engine'},
      textLink:(url,label)=>`<a href="${url}">${label}</a>`, pageHead:(t,p,m)=>t+p+m, sectionHead:String,
      buttonLink:(url,label)=>`<a href="${url}">${label}</a>`, noteBox:String, bar:()=>''
    });
  assert.equal(engine.builds.length,workbook.units.length);
  for (const [i,b] of engine.builds.entries()) {
    const n = i+1;
    assert.ok(b.ask && b.bridge && b.hint && b.evidence && b.test && b.steps.length >= 3);
    assert.ok(engine.unitBuild(i).includes(`href="#engine/${n}"`));
    assert.ok(engine.capstoneCard().includes(`href="#engine/${n}"`));
    const html = engine.engineUnit(i);
    if (n===8 || n===9) assert.ok(html.includes('generate.py'));
    for (const [,snippet] of html.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)) {
      execFileSync('bash',['-n'],{input:snippet});
    }
    assert.ok(html.includes(`href="#plan/${n}"`));
    assert.ok(html.includes(`sys-unit-engine-${i}`));
    assert.ok(html.includes(`data-path="engine" data-index="${i}"`));
    assert.ok(html.includes(`check.py ${n}`));
    assert.ok(engine.engineIndex().includes(`href="#engine/${n}"`));
    done.push(i);
  }
  assert.ok(engine.capstoneCard().includes('View report guide'));
  assert.deepEqual(engine.pathDone('plan'),[0,8,49]);
});

test('engine starter matches its sources and the schedule visual matches the real workload', () => {
  const root = join(site,'..');
  execFileSync('python3',['-IB',join(root,'scripts/package_engine.py'),'--check']);
  const spec = JSON.parse(execFileSync('python3',['-IB',join(root,'capstone/bench.py'),'--dry-run']));
  assert.deepEqual(spec.requests,[[32,128],[32,128],[32,128],[32,128],[2048,32]]);
  const engine = vm.runInNewContext(file('engine.js') +
    '\n({traceState, installEngine, inspectGPU, engineTrials, engineRun})');
  for (const [cap,n] of Object.entries(spec.mixed_steps)) {
    for (let tick=1; tick<=n; tick++) {
      const state = engine.traceState(Number(cap),tick);
      assert.equal(state.ticks,n);
      assert.equal(state.released, tick===n);
      assert.equal(state.consumed + state.remaining,2048);
      assert.ok(Number(cap)+4 <= spec.budget);
    }
  }
  for (const input of [engine.installEngine, engine.inspectGPU, engine.engineTrials,engine.engineRun('check.py all')]) {
    execFileSync('bash',['-n'],{input});
  }
});

test('benchmark summaries require paired GPU trials and flag changed output', () => {
  const path = join(site,'..','capstone');
  execFileSync('python3',['-IB','-c',`
import contextlib, io, sys
sys.path.insert(0, sys.argv[1])
from summarize import CAPS, summarize
rows = [dict(mode="gpu", trial=i, cap=cap, ttft_target_ms=500, gap_target_ms=50,
             output_sha256=str(i), worst_ms=i, ttft_ms=2*i, output_tps=100,
             met=3, elapsed_s=2) for cap in CAPS for i in range(1, 21)]
out = io.StringIO()
with contextlib.redirect_stdout(out):
    summarize(rows)
text = out.getvalue()
assert "mismatch" in text and "60/100" in text
assert text.splitlines()[-1].split()[1:] == ["10.0","19.0","20.0","38.0","100.0","100.0","1.50","60/100"]
for invalid in [[], rows[:-1], rows + [rows[0]], [dict(rows[0],mode='smoke')] + rows[1:]]:
    try:
        summarize(invalid)
    except ValueError:
        continue
    raise AssertionError("invalid experiment included")
`,path]);
});
