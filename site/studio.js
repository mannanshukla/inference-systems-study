const $=q=>document.querySelector(q),main=$('main'),pad=n=>String(n).padStart(2,'0'),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const days=weeks.flatMap((w,i)=>w.days.map(([title,task],j)=>({title,task,w,i,d:i*7+j+1})));
const cache={},key=(d,k)=>'byom-v1-'+d+'-'+k;
function read(k){try{return cache[k]??localStorage.getItem(k)??''}catch{return cache[k]||''}}
function save(k,v){cache[k]=v;try{localStorage.setItem(k,v)}catch{$('#storage').textContent='Storage unavailable · export before closing'}}
const done=d=>read(key(d,'done'))==='1',next=()=>days.find(x=>!done(x.d))?.d||90;
const snippet=(label,cmd)=>`<div class="code"><div>${esc(label)}<button data-copy>Copy</button></div><pre>${esc(cmd)}</pre></div>`;
const ext=([t,u])=>`<a class="ref" href="${u}" target="_blank" rel="noopener">${esc(t)} ↗</a>`;
const resumePrompt=`Review my project repository, tests, benchmark logs and demo before editing my one-page résumé. Target distributed systems, Kubernetes platform engineering and GPU infrastructure roles. Preserve my existing typography and layout.
Project: Bring Your Own Model on Raman. Trace which parts of the NVIDIA Dynamo and vLLM deployment I built, configured and measured. The intended design extends a Go Kubernetes operator with a model ID and pinned revision, memory admission checks, a single serving slot, readiness verification and rollback to the last healthy revision. It must recover from duplicate events and controller restarts.
The design targets a ModelDeployment custom resource, idempotent reconciliation, controller restart recovery, a preflight check for approved models and memory headroom, draining, revision-aware probes and a persisted failed-revision block to prevent retry loops. The intended experiment compares a successful rollout, an oversized model rejected before disruption and a failed candidate restored to the last known good revision. Check for evidence for each.
Distinguish the provided Go planner and 12 test cases from code I implemented. Check which paths ran on kind with CPU mocks, which used a real RTX 4090, and whether the controller actually managed the GPU worker. A separate vLLM probe does not prove GPU orchestration.
Return up to two concise bullets using verified contributions and measured results only. Include sample size, failure scenario and hardware where relevant. Do not claim zero downtime, multi-GPU scale or production use without evidence. If only the starter exists, leave the résumé unchanged and give me the missing evidence checklist.`;
function project(){
return `<div class="eyebrow">Bring your own model / Days 01–90</div><h1>Bring Your Own Model</h1><p class="lead">Deploy a model by ID. Reject a request that won’t fit. Recover from a broken revision without a human fixing the cluster.</p>
<div class="actions"><a class="btn" href="tools/byom.zip" download>Download project starter ↓</a><a href="#day/1">Start Day 1 →</a><a href="#course">All 90 days →</a></div>
<h2>What to build</h2><p>Build one repository from your first Python request through your final Kubernetes demo. Start with an approved catalog of local models and immutable revisions. Keep credentials, arbitrary code and remote uploads out of the API. Only one worker can occupy the slot. Use CPU mocks in kind to prove the control plane first.</p>
<div class="box"><b>Request path</b><p>Client → Go gateway → NVIDIA Dynamo frontend → vLLM worker on the RTX 4090</p>
<b>Deployment path</b><p>ModelDeployment → your Go controller → DynamoGraphDeployment → NVIDIA Dynamo operator</p>
<p>Your controller decides whether to deploy, drain or recover a revision. Dynamo manages the frontend and worker.</p></div>
${snippet('Day 22 · inside the starter project','cd planner && go test -v ./...')}
<p>The scaffold passes 3 of 12 tests. Implement the remaining transitions in plan.go. The starter has no cluster client or GPU launcher.</p>
<h2>Weekly releases</h2>${weeks.map((w,i)=>row(i*7+1,w.project)).join('')}<h2>Rehearse the failure</h2><p>Choose a revision. This browser simulation assumes a single 24 GiB slot, 3 GiB reserved, no unrelated use and a healthy fallback. Real admission also needs fresh telemetry and measured peak memory.</p>
<div class="box"><div class="actions"><button data-roll="good">12 GiB · healthy</button><button data-roll="big">23 GiB · oversized</button><button data-roll="bad">12 GiB · broken</button></div><p id="result" role="status">Revision A is serving. What should happen before you stop it?</p></div>
<h2>Run on Raman</h2><p>Start with the <a href="#day/10">Day 10 inventory</a>. Keep the existing model check separate from the <a href="#day/13">pinned vLLM baseline</a>. From ~/byom, check the local alias before running the probe. If it is unavailable, skip this step.</p>
${snippet('Ubuntu · alias lab on port 8000','curl -fsS http://127.0.0.1:8000/v1/models\n# Only if lab is present\npython3 stream_probe.py --on-host')}
<p>For a real deployment test, use a dedicated GPU-enabled cluster with a free GPU and the NVIDIA device plugin. Request one nvidia.com/gpu per worker. Verify the served revision with a smoke prompt. Keep the existing service running and stay with mocks if the slot is occupied.</p>
<p>Validate a <a href="#day/40">handwritten Dynamo graph</a> before generating one in Go. On <a href="#day/56">Day 56</a>, prove your operator can start the worker. On <a href="#day/61">Day 61</a>, restore the last healthy profile after a failed swap.</p>
<h2>Evidence for your résumé</h2><p>Log each revision, admission outcome, peak VRAM, first successful response, failed requests and recovery time. Define downtime from the first failed request to the first correct response. Keep mock timings and hardware results in separate tables.</p>
<div class="actions"><a href="#day/78">Benchmark protocol →</a><a href="tools/byom-report.md" download>Report template ↓</a></div>
${snippet('Copy to your résumé agent',resumePrompt)}`;
}
const phases=weeks.map(w=>w.title);
const art=`<svg class="rack" viewBox="0 0 330 210" aria-hidden="true"><defs><pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#62927e"/></pattern></defs><rect width="330" height="210" fill="url(#dots)"/><g fill="none" stroke="#84b69f" stroke-width="1.5"><path d="M4 158L70 126M245 76L319 39M196 151L283 194H325"/><circle cx="319" cy="39" r="4" fill="#dcf883"/></g>${[2,1,0].map(i=>`<g transform="translate(53,${i*33+6})" stroke="#103c34" stroke-width="2"><path fill="#8ebeab" d="M0 55L107 106V132L0 82Z"/><path fill="#427f6c" d="M107 106L218 55V82L107 132Z"/><path fill="${i?'#abe0c5':'#d8f98b'}" d="M0 55L110 4L218 55L107 106Z"/><path fill="none" d="M15 71L65 95M121 113L185 84"/><circle cx="91" cy="112" r="4" fill="#e7ff92"/>${i?'':'<path fill="#174b3d" d="M78 55L110 40L141 55L110 70Z"/><path d="M56 55L110 29L164 55L110 81Z" fill="none"/>'}</g>`).join('')}</svg>`;
function day(d){
 const {w,title,task,i}=days[d-1],week=weeks[i];
 return `<section class="hero"><div><div class="eyebrow">BYOM · Day ${pad(d)} / 90 &nbsp; · &nbsp; ${phases[i]}</div><h1>${esc(title)}</h1><p>${esc(task)}</p></div>${art}</section>
 <div class="grid"><article><div class="eyebrow">01 &nbsp; Understand</div><h2>${w.project}</h2><p>${esc(w.idea)}</p>
 ${ramanPlan.readings(d,w)}
 <div class="eyebrow">02 &nbsp; Build</div><h2>On Raman</h2>
 ${ramanPlan.practice(i,d)}
 <div class="exit"><div class="eyebrow">Done today when you have</div>${esc(checks[d-1])}</div><p><b>By the end of week ${i+1}</b> · ${esc(w.deliver)}</p>
 <div class="eyebrow">03 &nbsp; Explain</div><h2>${drills[i][0]}</h2><details><summary>Check your reasoning</summary><p>${drills[i][1]}</p></details>
 ${ramanPlan.previousEntry(d)}
 <label for="notes">Lab notebook</label><textarea id="notes" data-day="${d}" placeholder="Prediction, evidence, what broke and why…">${esc(read(key(d,'note')))}</textarea>
 <div class="actions"><button class="btn" data-finish="${d}">${done(d)?'✓ Completed · undo':'Mark complete'}</button><a href="${d<90?'#day/'+(d+1):'#notes'}">${d<90?'Next day →':'Notebook →'}</a></div></article>
 <aside><div class="eyebrow">Week ${pad(i+1)} / 13</div><h3>${week.project}</h3>${week.days.map(([t],j)=>row(i*7+j+1,t,d)).join('')}<a class="ref" href="#course">All 13 weeks →</a><div class="box"><b>60–90 minutes</b><p>Read for ten minutes. Spend most of the session building. Save one test or observation before you stop.</p><a href="#setup">Workstation setup ↗</a></div></aside></div>`
}
function row(d,t,current){return `<a class="row ${current===d?'active':''}" href="#day/${d}"><small>${done(d)?'✓':pad(d)}</small>${esc(t)}</a>`}
function course(){
 return `<div class="eyebrow">13 weeks · 90 sessions</div><h1>Distributed systems<br>and Kubernetes</h1><p class="lead">Your project is Bring Your Own Model, a serving platform for Raman’s RTX 4090. Start with a mock HTTP worker, serve Qwen with vLLM and NVIDIA Dynamo, then teach your Go operator to recover a failed rollout.</p><div class="actions"><a class="btn" href="#day/${next()}">Continue day ${next()} →</a><a href="#project">Project brief →</a></div>
 ${weeks.map((w,i)=>`<details class="week" ${Math.floor((next()-1)/7)===i?'open':''}><summary><small>W${pad(i+1)}</small> ${w.title}</summary><p>${esc(w.deliver)}</p>${w.days.map(([t],j)=>row(i*7+j+1,t)).join('')}</details>`).join('')}
 <h2>Role practice</h2>${infraRoles.map(([name,goal,a,b,c,url])=>`<div class="box">${ext([name,url])}<p>${goal}</p>${[a,b,c].map(i=>`<a href="#day/${i*7-6}">Week ${i} →</a> `).join(' · ')}</div>`).join('')}
 <h2>Optional background</h2>${ext(['Baseten · Inference Engineering','https://www.baseten.co/inference-engineering/book/'])}<p>Skim the introduction, model mechanics and production chapters for context. No reading prerequisite for day one.</p>`
}
function quorum(){return `<div class="eyebrow">Simulation / Week 11</div><h1>Who saw the write?</h1><p>All three replicas start at version 0. Choose which nodes accept version 1 and which the reader asks. Two acknowledgments count as success in this simplified model.</p>${['Write','Read'].map((s,j)=>`<fieldset><legend>${s} set</legend>${['A','B','C'].map((n,i)=>`<label><input type="checkbox" data-set="${s}" value="${n}" ${(j?i===2:i!==2)?'checked':''}> ${n}</label>`).join('')}</fieldset>`).join('')}<div class="box" id="answer" aria-live="polite"></div><p>This example uses one writer and returns the newest observed version. It has no election or commitment protocol.</p><a href="#day/71">Open the replication lab →</a>`}
function simulate(){
 const selected=s=>[...document.querySelectorAll('[data-set="'+s+'"]:checked')].map(el=>el.value);
 const w=selected('Write'),r=selected('Read'),over=r.filter(n=>w.includes(n));
 $('#answer').textContent=!w.length||!r.length?'Pick at least one node in each set.':(w.length>=2?'Write acknowledged. ':'Write lacked a majority. ')+(over.length?'Reader sees version 1 via '+over.join(', ')+'.':'Reader sees version 0. The two sets do not overlap.')
}
function journalText(d){return [read(key(d,'note')),ramanPlan.prior(d)].filter(Boolean).join('\n\n')}
function journal(){return `<div class="eyebrow">Local notebook</div><h1>Evidence log</h1><p>Save test output, links to commits and explanations. Notes stay in this browser. Earlier BYOM evidence appears with the matching day. Export prior notes for the original archive. Keep credentials out of your notes.</p><div class="actions"><button data-export class="btn">Export Markdown ↓</button><button data-old>Export prior notes ↓</button></div>${days.filter(({d})=>done(d)||journalText(d)).map(({d,title})=>`<div class="box">${row(d,title)}<p class="note">${esc(journalText(d))}</p></div>`).join('')||'<p>No entries yet. Add a note at the end of a lab.</p>'}`}
function meter(){$('#meter').textContent=days.filter(({d})=>done(d)).length+' / 90 complete'}
function render(){
 let [path,n]=location.hash.slice(1).split('/');
 if(path==='engine'||path==='byom'){
   const target=courseRouteForLab(path==='byom'?n:null);
   history.replaceState(null,'',target);
   [path,n]=target.slice(1).split('/')
 }
 if(['overview','plan','first-token','internals','curriculum','lesson','lab','labs','interview','question','stories','progress'].includes(path)){
   location.replace('./foundations.html'+location.hash);return
 }
 if(!['today','day','course','project','setup','quorum','notes'].includes(path))path='today';
 const d=path==='day'&&days[Number(n)-1]?Number(n):next();
 $('nav').innerHTML=Object.entries({today:'Today',course:'Course',project:'Project',setup:'Lab',notes:'Notebook'}).map(([k,t])=>`<a ${k===({day:'today',quorum:'setup'}[path]||path)?'aria-current="page"':''} href="#${k}">${t}</a>`).join('');
 const views={course,project,notes:journal,quorum,setup:()=>`<div class="eyebrow">Ubuntu / 4090</div><h1>Workstation lab</h1><div class="actions"><a href="#quorum">Replica simulator →</a><a href="#day/10">GPU inventory →</a><a href="#day/36">Kubernetes lab →</a></div>${infraSetup()}<a href="#day/1">Open day one →</a>`};
 main.innerHTML=views[path]?`<article class="page">${views[path]()}</article>`:day(d);
 if(path==='quorum')simulate();
 meter();document.title=$('h1').innerText+' · Raman';window.scrollTo(0,0);main.focus({preventScroll:true})
}
function download(name,data){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/plain'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
main.oninput=e=>{if(e.target.id==='notes')save(key(+e.target.dataset.day,'note'),e.target.value);if(e.target.dataset.set)simulate()};
main.onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;
 const {finish,roll}=b.dataset;
 if(finish){let d=+finish;save(key(d,'done'),done(d)?'0':'1');b.textContent=done(d)?'✓ Completed · undo':'Mark complete';$('.active small').textContent=done(d)?'✓':pad(d);meter()}
 if(b.hasAttribute('data-copy')){try{await navigator.clipboard.writeText(b.parentNode.nextElementSibling.textContent);b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1600)}catch{b.textContent='Select text below'}}
 if(roll)$('#result').textContent={good:'Admit → drain A → stop A → start B → verify B → promote B. Requests may fail during the switch.',big:'Reject before disrupting A. Only 21 GiB are available after the reserve.',bad:'Drain A → stop A → B fails its probe → record failed revision → stop B → restore A → verify A. Block retries for this revision.'}[roll];
 if(b.hasAttribute('data-export'))download('byom-notes.md',days.map(({d,title})=>'## '+(done(d)?'[x] ':'[ ] ')+d+' '+title+'\n'+journalText(d)).join('\n\n'));
 if(b.hasAttribute('data-old')){const obj={};for(let k of Object.keys(localStorage))if(/^(raman-v2-|infra90-v1-|baseten-v1-|sys-|systems-)/.test(k))obj[k]=localStorage.getItem(k);if(Object.keys(obj).length)download('prior-study.json',JSON.stringify(obj,null,2));else b.textContent='No prior notes here'}
};
window.onhashchange=render;render()
