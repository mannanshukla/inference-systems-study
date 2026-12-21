'use strict';

function snippet(label, code) {
  return `<div class="code-block"><div class="code-bar">${icon('terminal')}<span>${esc(label)}</span>
    <button type="button" class="small-button" data-copy-snippet>${icon('copy')}Copy</button></div><pre><code>${esc(code)}</code></pre></div>`;
}
function prose(text) {
  return text ? `<p class="prose">${esc(text)}</p>` : '';
}
function fold(title, html, glyph = 'down') {
  return `<details class="inline-notes"><summary>${esc(title)}${icon(glyph)}</summary>${html}</details>`;
}
function sources(resources, title = 'Read / watch', extra = '') {
  if (!resources.length && !extra) return '';
  const rows = resources.map(res => `<a class="resource-row" href="${esc(res.url)}" target="_blank" rel="noopener noreferrer"><span><strong>${esc(res.title)}</strong><span>${esc(res.description)}</span></span>${icon('link')}</a>`);
  return `<section class="surface reading-block"><div class="block-heading">${iconTile('book','blue',true)}<h2>${esc(title)}</h2><span class="block-count">${rows.length} resources</span></div>
    <div class="resources">${rows.slice(0,3).join('')}${rows.length > 3 ? fold(`Show ${rows.length - 3} more resources`,rows.slice(3).join('')) : ''}</div>${extra}</section>`;
}

function bookGuide(id) {
  const topics = course.overview.ddia.filter(([lesson]) => !id || lesson === id);
  if (!topics.length) return '';
  const body = `<p class="prose">Choose your edition of Designing Data-Intensive Applications. Draw a failure or a timing diagram first, then use the chapter to check your explanation.</p>
    ${topics.map(([lesson, question, topic, first, second]) => `<a class="resource-row" href="#${id ? 'lab' : 'lesson'}/${lesson}"><span><strong>${esc(question)}</strong>
      <span>${esc(topic)} · 1st ed. Ch. ${first} · 2nd ed. Ch. ${second}</span></span>${icon('chevron')}</a>`).join('')}
    <div class="study-links">${course.overview.editions.map((url,i) => `<a href="${esc(url)}" class="text-link" target="_blank" rel="noopener noreferrer">${i ? 'Second' : 'First'} edition ${icon('link')}</a>`).join('')}</div>`;
  return fold(id ? 'DDIA reading for this lesson' : 'DDIA reading guide · both editions', body);
}

function labPrompt() {
  return `<aside class="lab-prompt">${icon('terminal')}<span>Already have an Ubuntu lab? ${textLink('#first-token/connect','Check the services and connect')}</span></aside>`;
}

function lessonExperiment(lesson, isLab) {
  const g = lesson.guide;
  const path = lesson.id === 14 ? '#internals/scheduler' : g.link ? '#first-token/' + g.link : '';
  const links = [];
  if (path) links.push(textLink(path, lesson.id === 14 ? 'Trace a scheduler step' : `First-token lab · ${workbook.paths['first-token'].units.find(u => u.id === g.link).label}`));
  if (g.code.includes('routing_lab.py')) links.push(downloadScript('routing_lab.py'));
  if (g.terminal === 'Ubuntu' && g.link !== 'connect') links.push(textLink('#first-token/connect','Open an Ubuntu shell'));
  const notes = noteBox('sys-lab-' + (lesson.id - 1),isLab ? 'Lab notes' : 'Commands, measurements and results',course.labs.notePlaceholder);
  return `<article class="surface reading-block"><div class="block-heading">${iconTile('experiment','violet',true)}<h2>Predict the result</h2></div>
    ${prose(g.predict)}${fold('Check your reasoning',prose(g.answer))}
    <h3 class="subheading">Test it</h3>${links.length ? `<div class="study-links">${links.join('')}</div>` : ''}
    ${snippet(g.terminal,g.code)}${prose(g.observe)}
    <h3 class="subheading">Workstation checks</h3>
    <p class="muted">Run these in the Ubuntu shell from the connection lab. Read each command before running it.</p>
    ${g.checks.map((b,i) => `<details class="inline-notes check-guide"${isLab && i === 0 ? ' open' : ''}><summary>${icon('terminal')}${esc(b.title)}${icon('down')}</summary>${prose(b.body)}${snippet(b.terminal,b.code)}${prose(b.after)}</details>`).join('')}
    ${fold('Optional extension',prose(lesson.experiment))}
    ${isLab ? notes : fold('Lab notes', notes)}</article>`;
}

function lessonPractice(lesson) {
  return `<section class="surface reading-block"><div class="block-heading">${iconTile('interview','violet',true)}<h2>Explain it in three minutes</h2></div>
    ${lesson.guide.practice.map(n => `<a class="resource-row" href="#question/${n}"><span><strong>${esc(questions[n - 1].question)}</strong></span>${icon('chevron')}</a>`).join('')}</section>`;
}
function practiceLinks(id) {
  const matches = lessons.filter(l => l.guide.practice.includes(id));
  if (!matches.length) return '';
  return `<div class="study-links"><span class="muted">Review</span>${matches.map(l => textLink('#lesson/' + l.id, l.title)).join('')}</div>`;
}
function downloadScript(file) {
  return `<a href="./tools/${esc(file)}" download="${esc(file)}" class="text-link download-script">${icon('down')} Download ${esc(file)}</a>`;
}
function unitBlock(b) {
  return `<section class="surface reading-block"><div class="block-heading"><h2>${esc(b.title)}</h2></div>
    ${prose(b.body)}${b.download ? `<div class="study-links">${downloadScript(b.download)}</div>` : ''}
    ${(b.commands || []).map(([label,code]) => snippet(label,code)).join('')}${prose(b.after)}
    ${b.links ? `<div class="study-links">${b.links.map(([url,label]) => textLink(url,label)).join('')}</div>` : ''}</section>`;
}

function pathTotal(key) {
  if (key === 'plan') return workbook.units.reduce((n,w) => n + w.sessions.length, 0);
  return workbook.paths[key].units.length;
}
const pathDone = key => indices('sys-path-' + key, pathTotal(key));
function pathMeter(key) {
  const total = pathTotal(key), count = pathDone(key).length;
  return `<div class="path-meter">${bar(count,total)}<span class="mono">${count} / ${total} ${key === 'plan' ? 'tasks' : 'complete'}</span></div>`;
}
function pathMark(key, index, text) {
  return `<label class="check-row mastery"><input type="checkbox" data-path="${key}" data-index="${index}" ${pathDone(key).includes(index) ? 'checked' : ''}><span>${esc(text)}</span></label>`;
}
function syncPath() {
  const key = route.view;
  if (!$('#path-total')) return;
  const done = pathDone(key);
  $('#path-total').innerHTML = pathMeter(key);
  if ($('#unit-status')) $('#unit-status').textContent = unitStatus(Number(route.arg) - 1,done);
  main.querySelectorAll('[data-path]').forEach(el => { el.checked = done.includes(Number(el.dataset.index)); });
  main.querySelectorAll('[data-part]').forEach(el => {
    const i = Number(el.dataset.part);
    const complete = key === 'plan' ? completedTasks(i,done) === 5 : done.includes(i);
    el.classList.toggle('completed', complete);
    el.querySelector('.path-tick').innerHTML = complete ? icon('check') : '';
  });
}
function markStep(input) {
  const key = input.dataset.path, index = Number(input.dataset.index);
  const done = new Set(pathDone(key));
  if (input.checked) done.add(index);
  else done.delete(index);
  write('sys-path-' + key, [...done].sort((a,b) => a - b));
  syncPath();
  if (key === 'plan') paintRail();
  announce(`${done.size} of ${pathTotal(key)} complete.`);
}
function pathNav(key, items, current) {
  const numbered = key === 'plan' ? 'Unit' : '';
  const units = workbook.units;
  const symbol = {plan:'layers',internals:'inference'}[key] || 'terminal';
  return `<div class="path-header"><span class="cap-label">${icon(symbol)}${esc(sectionLabels[key])}</span><div id="path-total">${pathMeter(key)}</div></div>
    <nav class="path-nav ${numbered?'plan':key}" aria-label="${esc(sectionLabels[key])} sections">${items.map(([id,label],i) =>
      `<a href="#${key}/${id}" data-part="${i}" ${i === current ? 'aria-current="step"' : ''} ${numbered ? `aria-label="${numbered} ${id}" title="${esc(units[i].title)}"` : ''}><span class="path-tick"></span>${esc(label)}</a>`).join('')}</nav>`;
}
function pathNeighbors(items, index) {
  return `<nav class="neighbors" aria-label="Continue studying">${[index - 1,index + 1].filter(i => items[i]).map(i =>
    `<a class="neighbor" href="${items[i][0]}"><span>${i < index ? 'Previous' : 'Next'}</span><strong>${esc(items[i][1])}</strong></a>`).join('')}</nav>`;
}
function unitPage(key, index) {
  const path = workbook.paths[key], u = path.units[index];
  const neighbors = path.units.map(item => ['#' + key + '/' + item.id, item.title]);
  neighbors.push(key === 'first-token' ? ['#internals','Explore vLLM internals'] : ['./#course','Open the Raman course']);
  return `<div class="reading">
    ${pathNav(key,path.units.map(item => [item.id,item.label]),index)}
    ${pageHead(u.title,u.intro,`<div class="lesson-meta">${mono(path.subtitle)}<i></i>Step ${index + 1} of ${path.units.length}</div>`)}
    ${experimentPanel(u.experiment)}${u.blocks.map(unitBlock).join('')}
    ${sources(u.resources,'Go deeper')}
    <section class="surface reading-block"><div class="block-heading">${iconTile('target','green',true)}<h2>Check your understanding</h2></div>
    ${prose(u.proof)}<div class="study-links">${textLink('#lesson/' + u.lesson, lessons[u.lesson-1].title)}${textLink('#question/' + u.q,'Rehearse an answer')}</div>
    ${fold('Lab notes',noteBox('sys-unit-' + key + '-' + index,'Evidence and next steps','Record your prediction and what changed. Leave out private details.'))}
    ${pathMark(key,index,'I can explain this result')}</section>${route.unit ? '' : pathNeighbors(neighbors,index)}</div>`;
}

function destinationName(hash) {
  const [view, arg] = hash.slice(1).split('/');
  if (view === 'lab') return 'Lab ' + pad(arg) + ' · ' + lessons[Number(arg) - 1].title;
  if (view === 'lesson') return lessons[Number(arg) - 1].title;
  if (view === 'question') return 'Practice question ' + arg;
  if (workbook.paths[view]) return workbook.paths[view].units.find(u => u.id === arg).title;
  return sectionLabels[view];
}

// Task indices and the original note keys remain stable for returning learners.
function completedTasks(index, done = pathDone('plan')) {
  return workbook.units[index].sessions.filter((_,i) => done.includes(index * 5 + i)).length;
}
function unitStatus(index, done) {
  const count = completedTasks(index, done);
  return count === 5 ? 'Complete' : count + ' / 5 tasks';
}
function unitsComplete() {
  const done = pathDone('plan');
  return workbook.units.filter((_,i) => completedTasks(i,done) === 5).length;
}
function nextStudyIndex() {
  const done = pathDone('plan');
  return workbook.units.findIndex((_,i) => completedTasks(i,done) < 5);
}
function studyPrompt() {
  return `<aside class="lab-prompt">${icon('layers')}<span>Want a sequence to follow? ${textLink('./#course','Follow the 90-day course on Raman')}</span></aside>`;
}
function returnToUnit(bottom) {
  const i = route.unit - 1;
  const label = 'Unit ' + pad(route.unit) + ' · ' + workbook.units[i].title;
  return bottom ? `<div class="return-line">${buttonLink('#plan/' + route.unit,'Return to ' + label,'layers',true)}</div>` :
    `<div class="unit-return">${icon('layers')}${textLink('#plan/' + route.unit,label)}</div>`;
}
function relatedUnit(id) {
  if (route.unit) return '';
  const i = workbook.units.findIndex(u => u.lessons.includes(id));
  if (i < 0) return '';
  return `<div class="unit-return">${icon('layers')}${textLink('#plan/' + (i+1),'Unit ' + pad(i+1) + ' · ' + workbook.units[i].title)}</div>`;
}

function studyResume() {
  const index = nextStudyIndex(), done = pathDone('plan');
  const unit = workbook.units[index];
  const next = unit?.sessions.find((_,i) => !done.includes(index * 5 + i));
  const lesson = nextLesson();
  return `<article class="surface resume-card">
    <div class="path-header"><span class="cap-label">${icon('layers')}${unit ? 'Foundations · Unit ' + pad(index+1) : 'Foundations complete'}</span>
    ${mono(done.length + ' / ' + pathTotal('plan') + ' tasks')}</div>
    ${bar(done.length,pathTotal('plan'))}
    <h2>${esc(unit ? unit.title : 'Review your benchmark')}</h2>
    <p>${esc(unit ? unit.question : 'Explain the result, the strongest counterexample and the next experiment.')}</p>
    ${unit ? `<div class="up-next"><span>Next task</span>${esc(next[0])}</div>` : ''}
    <div class="study-links">${buttonLink('#plan/' + (unit ? index+1 : workbook.units.length),unit ? done.length ? 'Continue unit' : 'Start unit 1' : 'Open report','play')}
      ${read(keys.recent,0) ? textLink('#lesson/' + lesson.id, 'Resume lesson ' + pad(lesson.id)) : textLink('#first-token/connect','Connect to the lab')}</div>
    </article>`;
}

function relatedDay(index) {
  const day = [11,52,65,41,18,53,80,61,57,84][index];
  const title = weeks[Math.floor((day-1)/7)].days[(day-1)%7][0];
  return { url: './#day/' + day, label: 'Day ' + day + ' · ' + title };
}

function ramanCard() {
  return `<article class="surface resume-card build-resume">
    <div class="path-header"><span class="cap-label">${icon('infra')}Raman</span>${mono('13 weeks · 90 days')}</div>
    <h2>Bring Your Own Model</h2>
    <p>Build a Go operator that checks GPU capacity, deploys small models with NVIDIA Dynamo and vLLM, and rolls back failed updates.</p>
    <div class="study-links">${buttonLink('./#today','Continue on Raman','play',true)}${textLink('./#course','View course')}</div>
  </article>`;
}

function unitList(current = -1) {
  const done = pathDone('plan');
  return `<nav class="unit-list list-surface" aria-label="Study plan units">${workbook.units.map((unit,i) =>
    `<a class="unit-row${completedTasks(i,done) === 5 ? ' completed' : ''}" href="#plan/${i+1}" ${i === current ? 'aria-current="step"' : ''}>
       <span class="unit-number">${pad(i+1)}</span><span class="row-copy"><strong>${esc(unit.title)}</strong><span>${esc(unit.question)}</span><span class="build-line">${esc(relatedDay(i).label)}</span></span>
       <span class="task-count">${unitStatus(i,done)}</span>${icon('chevron')}</a>`).join('')}</nav>`;
}
function studyIndex() {
  return `<div class="reading">
    ${pageHead('Foundations','Use these units when a course day raises a question about Linux, networking, Kubernetes or inference. Each unit has five practice tasks. You can start the project at any time.',`<div class="lesson-meta">${icon('layers')}10 units <i></i> 16 lessons <i></i> 50 tasks</div>`)}
    <div class="plan-grid build-grid">${ramanCard()}${studyResume()}</div>
    <section class="page-section">${sectionHead('All units',textLink('#progress',unitsComplete() + ' of ' + workbook.units.length + ' complete'))}
    ${unitList()}</section>
    <section class="surface reading-block">${prose('Checking all five tasks completes a unit. These optional tasks are independent of the 90 days on Raman.')}
    ${fold('Original pacing notes',`<p class="muted">The earlier calendars are retained for reference. Follow the unit order above for the current course.</p><div class="plan-surface"><div class="plan-tabs" role="tablist" aria-label="Study schedule">${course.overview.studyPlan.map((plan, i) => `<button type="button" role="tab" id="plan-tab-${i}" aria-controls="plan-panel-${i}" aria-selected="${i === selectedPlan}" tabindex="${i === selectedPlan ? 0 : -1}" data-plan="${i}">${esc(i === 2 ? 'Daily session' : plan.title)}</button>`).join('')}</div>
        ${course.overview.studyPlan.map((plan, i) => `<div class="plan-panel" id="plan-panel-${i}" role="tabpanel" tabindex="0" aria-labelledby="plan-tab-${i}" ${i === selectedPlan ? '' : 'hidden'}>${i === 2 ? `<h3>${esc(plan.title)}</h3>` : ''}${planContent(plan, i)}</div>`).join('')}</div>`)}</section>
    <p class="plan-credit">Exercises adapted for Systems Lab. The original schedule was inspired by <a class="text-link" target="_blank" rel="noopener noreferrer" href="https://github.com/patchy631/time-to-first-token">Time to First Token ${icon('link')}</a>.</p></div>`;
}

function studyUnit(index) {
  const u = workbook.units[index], number = index+1, related = relatedDay(index);
  const through = hash => hash + '?unit=' + number;
  const nav = workbook.units.map((unit,i) => ['#plan/' + (i+1), 'Unit ' + pad(i+1) + ' · ' + unit.title]);
  nav.push(['#progress','Review your progress']);
  const reading = u.lessons.map(id => `<a href="${through('#lesson/' + id)}"><span>${pad(id)}</span>${esc(lessons[id-1].title)}${icon(mastered().includes(id-1) ? 'circleCheck' : 'chevron')}</a>`);
  const labs = u.practice.map(hash => `<a href="${through(hash)}">${icon('terminal')}${esc(destinationName(hash))}${icon('chevron')}</a>`);
  return `<div class="reading">
    ${pathNav('plan',workbook.units.map((unit,i) => [i+1,pad(i+1)]),index)}
    ${pageHead(u.title,u.goal,`<div class="lesson-meta">${textLink('#plan','All units')}<i></i>${mono(`Unit ${pad(number)} / ${workbook.units.length}`)}<i></i><span id="unit-status">${unitStatus(index)}</span></div>`)}
    <section class="surface reading-block unit-brief">
      <div class="block-heading">${iconTile('target','violet',true)}<h2>${esc(u.question)}</h2></div>
      ${prose(u.outcome)}
      <div class="unit-sources"><div><h3>Lessons</h3>${reading.join('')}</div>
      <div><h3>Hands-on work</h3>${labs.join('')}</div></div>
      <div class="unit-build-link">${icon('infra')}${textLink(related.url,related.label)}</div>
    </section>
    ${index === 0 ? `<aside class="lab-prompt">${icon('terminal')}<span>Using an existing workstation? ${textLink(through('#first-token/connect'),'Check the services and open the tunnel')} before running Ubuntu commands. Keep the three terminals open.</span></aside>` : ''}
    ${experimentPanel(u.experiment)}
    <section class="surface reading-block sessions"><h2>Work through the unit</h2>
    ${u.sessions.map(([title,body,hash],i) => `<article class="session-row"><span class="row-number">${pad(i+1)}</span>
      <div><h3>${esc(title)}</h3>${prose(body)}${textLink(through(hash),destinationName(hash))}</div>
      ${pathMark('plan',index * 5 + i, 'Complete ' + title)}</article>`).join('')}</section>
    ${(u.blocks || []).map(unitBlock).join('')}${sources(u.resources,'Tools and references')}
    <section class="surface reading-block">
      ${noteBox('sys-week-' + index,`Unit ${pad(number)} evidence`,'Write your prediction, one observation and a limitation. Leave out private details.')}
      <h3 class="subheading">Explain it without notes</h3>
      ${u.questions.map(n=>`<a class="resource-row" href="${through('#question/'+n)}"><span><strong>${esc(questions[n-1].question)}</strong></span>${icon('chevron')}</a>`).join('')}
    </section>
    ${pathNeighbors(nav,index)}
    <div class="return-line">${textLink('./#course','Open the Raman course')}</div></div>`;
}
