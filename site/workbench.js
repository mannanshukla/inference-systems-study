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
    <h3 class="subheading">Full experiment</h3>${prose(lesson.experiment)}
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

const pathTotal = key => key === 'plan' ? workbook.weeks.reduce((n, w) => n + w.sessions.length, 0) : workbook.paths[key].units.length;
const pathDone = key => indices('sys-path-' + key, pathTotal(key));
function pathMeter(key) {
  const total = pathTotal(key), count = pathDone(key).length;
  return `<div class="path-meter">${bar(count,total)}<span class="mono">${count} / ${total} ${key === 'plan' ? 'sessions' : 'complete'}</span></div>`;
}
function pathMark(key, index, text) {
  return `<label class="check-row mastery"><input type="checkbox" data-path="${key}" data-index="${index}" ${pathDone(key).includes(index) ? 'checked' : ''}><span>${esc(text)}</span></label>`;
}
function syncPath() {
  const key = route.view;
  if (!$('#path-total')) return;
  const done = pathDone(key);
  $('#path-total').innerHTML = pathMeter(key);
  main.querySelectorAll('[data-path]').forEach(el => { el.checked = done.includes(Number(el.dataset.index)); });
  main.querySelectorAll('[data-part]').forEach(el => {
    const i = Number(el.dataset.part);
    const complete = key === 'plan' ? workbook.weeks[i].sessions.every((_, n) => done.includes(i * 5 + n)) : done.includes(i);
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
  announce(`${done.size} of ${pathTotal(key)} complete.`);
}
function pathNav(key, items, current) {
  return `<div class="path-header"><span class="cap-label">${icon(key === 'plan' ? 'calendar' : key === 'internals' ? 'layers' : 'terminal')}${esc(sectionLabels[key])}</span><div id="path-total">${pathMeter(key)}</div></div>
    <nav class="path-nav ${key}" aria-label="${esc(sectionLabels[key])} sections">${items.map(([id,label],i) =>
      `<a href="#${key}/${id}" data-part="${i}" ${i === current ? 'aria-current="step"' : ''} ${key === 'plan' ? `aria-label="Week ${id}" title="${esc(workbook.weeks[i].title)}"` : ''}><span class="path-tick"></span>${esc(label)}</a>`).join('')}</nav>`;
}
function pathNeighbors(items, index) {
  return `<nav class="neighbors" aria-label="Continue studying">${[index - 1,index + 1].filter(i => items[i]).map(i =>
    `<a class="neighbor" href="${items[i][0]}"><span>${i < index ? 'Previous' : 'Next'}</span><strong>${esc(items[i][1])}</strong></a>`).join('')}</nav>`;
}
function unitPage(key, index) {
  const path = workbook.paths[key], u = path.units[index];
  const neighbors = path.units.map(item => ['#' + key + '/' + item.id, item.title]);
  neighbors.push(key === 'first-token' ? ['#internals','Explore vLLM internals'] : ['#plan','Build a benchmark in 10 weeks']);
  return `<div class="reading">
    ${pathNav(key,path.units.map(item => [item.id,item.label]),index)}
    ${pageHead(u.title,u.intro,`<div class="lesson-meta">${mono(path.subtitle)}<i></i>Step ${index + 1} of ${path.units.length}</div>`)}
    ${experimentPanel(u.experiment)}${u.blocks.map(unitBlock).join('')}
    ${sources(u.resources,'Go deeper')}
    <section class="surface reading-block"><div class="block-heading">${iconTile('target','green',true)}<h2>Check your understanding</h2></div>
    ${prose(u.proof)}<div class="study-links">${textLink('#lesson/' + u.lesson, lessons[u.lesson-1].title)}${textLink('#question/' + u.q,'Rehearse an answer')}</div>
    ${fold('Lab notes',noteBox('sys-unit-' + key + '-' + index,'Evidence and next steps','Record your prediction and what changed. Leave out private details.'))}
    ${pathMark(key,index,'I can explain this result')}</section>${pathNeighbors(neighbors,index)}</div>`;
}

function destinationName(hash) {
  const [view, arg] = hash.slice(1).split('/');
  if (view === 'lesson') return lessons[Number(arg) - 1].title;
  if (view === 'question') return 'Practice question ' + arg;
  if (workbook.paths[view]) return workbook.paths[view].units.find(u => u.id === arg).title;
  return sectionLabels[view];
}

function studyWeek(index) {
  const w = workbook.weeks[index];
  const nav = workbook.weeks.map((week,i) => ['#plan/' + (i+1), week.title]);
  nav.push(['#progress','Review your progress']);
  return `<div class="reading">
    ${pathNav('plan',workbook.weeks.map((week,i) => [i+1,pad(i+1)]),index)}
    ${pageHead(w.title,w.goal,`<div class="lesson-meta">${mono(`Week ${pad(index+1)} / 10`)}<i></i>5 sessions · 30 min each</div>`)}
    ${index === 0 ? `<p class="plan-intro">Build one inference service and a reproducible benchmark. Each day, spend five minutes predicting, twenty testing and five recording the evidence. ${textLink('#plan/10','Preview the final report')}</p>` : ''}
    ${fold('Browse all 10 weeks',workbook.weeks.map((week,i) => `<a class="resource-row" href="#plan/${i+1}"><span><strong>${pad(i+1)} · ${esc(week.title)}</strong></span>${icon('chevron')}</a>`).join(''))}
    ${experimentPanel(w.experiment)}
    <section class="surface reading-block sessions"><h2>This week</h2>
    ${w.sessions.map(([title,body,hash],i) => `<article class="session-row"><span class="row-number">${pad(index * 5 + i + 1)}</span>
      <div><h3>${esc(title)}</h3>${prose(body)}${textLink(hash,destinationName(hash))}</div>
      ${pathMark('plan',index * 5 + i, 'Complete ' + title)}</article>`).join('')}</section>
    ${(w.blocks || []).map(unitBlock).join('')}${sources(w.resources,'Tools and references')}
    <section class="surface reading-block">${noteBox('sys-week-' + index,`Week ${index+1} evidence`,'Record one prediction, one observation and one limitation. Leave out private details.')}</section>
    ${pathNeighbors(nav,index)}
    <p class="plan-credit">The 10-week format draws on <a class="text-link" href="https://github.com/patchy631/time-to-first-token" target="_blank" rel="noopener noreferrer">Time to First Token ${icon('link')}</a>. These exercises use the Systems Lab workstation and simulators.</p></div>`;
}
