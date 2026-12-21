'use strict';

const $ = selector => document.querySelector(selector);
const main = $('#main-content');
const mobile = window.matchMedia('(max-width: 820px)');
const keys = { mastery: 'systems-v2-mastered', setup: 'sys-setup', ratings: 'sys-ratings', recent: 'systems-lab-last-lesson' };
const memory = new Map();
const unsaved = new Set();
const navGroups = [
  { label: 'Workspace', items: [['overview', 'Overview', 'overview'], ['byom','BYOM study plan','infra'], ['plan','Foundations','layers'], ['curriculum', 'Curriculum', 'book']] },
  { label: 'Workbench', items: [['first-token', 'First-token lab', 'terminal'], ['internals', 'vLLM internals', 'inference'], ['setup', '4090 setup', 'workstation'], ['labs', 'Lab notebook', 'notebook']] },
  { label: 'Practice', items: [['interview', 'Interview gym', 'interview'], ['stories', 'Project stories', 'stories']] }
];
const sectionLabels = Object.fromEntries(navGroups.flatMap(group => group.items.map(([id, label]) => [id, label])));
sectionLabels.progress = 'Your progress';
let course, lessons, tracks, questions, workbook;
let route = { view: 'overview', arg: '' };
let questionSearch = '', questionFilter = 'all', selectedPlan = 0;
let storageAvailable = true, searchAfterRoute = false;
let remaining = 180, timerEnds = 0, timerId = 0, rehearsalQuestion = 0;
let checkpointOpen = false;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function read(key, fallback) {
  if (!unsaved.has(key)) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const value = JSON.parse(raw);
      memory.set(key, value);
      return value ?? fallback;
    } catch { /* Private browsing and older malformed entries have safe defaults. */ }
  }
  return memory.get(key) ?? fallback;
}

function write(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
    unsaved.delete(key);
    storageAvailable = unsaved.size === 0;
  } catch {
    unsaved.add(key);
    storageAvailable = false;
  }
  paintDevice();
}

function indices(key, limit) {
  const values = read(key, []);
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(n => Number.isInteger(n) && n >= 0 && n < limit))];
}

const mastered = () => indices(keys.mastery, lessons.length);
const setupDone = () => indices(keys.setup, course.workstation.steps.length);
function ratings() {
  const value = read(keys.ratings, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function note(key) {
  const value = read(key, '');
  return typeof value === 'string' ? value : '';
}
const trackById = id => tracks.find(t => t.id === id);
const ofTrack = id => lessons.filter(lesson => lesson.track === id);
const pad = n => String(n).padStart(2, '0');
const proportion = (value, total) => Math.round(100 * value / Math.max(1, total));
const bar = (value, total) => `<span class="meter" aria-hidden="true"><i style="width:${proportion(value, total)}%"></i></span>`;
const mono = text => `<span class="mono">${esc(text)}</span>`;
const iconTile = (name, color, small = false) => `<span class="icon-tile ${color}${small ? ' compact' : ''}">${icon(name)}</span>`;
const buttonLink = (url, text, glyph = '', secondary = false) => `<a class="btn ${secondary ? 'secondary' : 'primary'}" href="${url}">${glyph ? icon(glyph) : ''}${esc(text)}</a>`;
const textLink = (url, text) => `<a class="text-link" href="${url}">${esc(text)}</a>`;
const pageHead = (title, description, context = '', extra = '') => `<header class="page-heading">${context}<div class="title-line"><h1>${esc(title)}</h1>${extra}</div>${description ? `<p>${esc(description)}</p>` : ''}</header>`;
const sectionHead = (title, action = '') => `<div class="section-head"><h2>${esc(title)}</h2>${action}</div>`;
const trackLabel = t => `<span class="track-label ${t.id}"><i></i>${esc(t.name)}</span>`;
const noteBox = (key, label, placeholder) => `<div class="note-box"><label for="${key}">${esc(label)}</label><textarea id="${key}" data-note="${key}" placeholder="${esc(placeholder)}">${esc(note(key))}</textarea></div>`;
const nextLesson = () => {
  const finished = mastered();
  const last = Number(read(keys.recent, 0));
  if (lessons.some(m => m.id === last) && !finished.includes(last - 1)) return lessons[last - 1];
  return lessons.find(m => !finished.includes(m.id - 1)) || lessons[0];
};

function paintDevice() {
  const element = $('#device-note');
  const message = storageAvailable ? 'Saved on this device' : 'Storage unavailable · session only';
  if (element.dataset.message === message) return;
  element.dataset.message = message;
  element.innerHTML = icon('device') + `<span>${message}</span>`;
}

function readRoute() {
  const [path, query] = location.hash.slice(1).split('?');
  const [view = '', arg = ''] = path.split('/');
  const unit = Number(new URLSearchParams(query).get('unit'));
  if (!view || view === 'start') return { view: 'overview', arg: '' };
  if (view === 'engine') {
    history.replaceState(null, '', '#byom');
    return { view: 'byom', arg: '' };
  }
  const aliases = { learn: 'curriculum', rehearse: 'interview', story: 'stories' };
  return { view: aliases[view] || view, arg, unit: Number.isInteger(unit) && workbook.units[unit - 1] ? unit : 0 };
}
function activeSection() {
  return ({ lesson: 'curriculum', lab: 'labs', question: 'interview' })[route.view] || route.view;
}

function paintRail() {
  const active = activeSection();
  $('#navigation').innerHTML = navGroups.map(group => `<div class="nav-group"><p class="nav-caption">${group.label}</p>${group.items.map(([id, label, symbol]) =>
    `<a class="nav-item${id === active ? ' active' : ''}" href="#${id}" ${id === active ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span>${id === 'curriculum' ? `<span class="nav-count">${lessons.length}</span>` : ''}</a>`).join('')}</div>`).join('');
  const progress = $('#rail-progress');
  progress.classList.toggle('active', active === 'progress');
  if (active === 'progress') progress.setAttribute('aria-current', 'page');
  else progress.removeAttribute('aria-current');
  const count = pathDone('byom').length, total = pathTotal('byom');
  progress.innerHTML = `<span class="rail-progress-title">${icon('progress')}Your progress<span class="mono">${proportion(count, total)}%</span></span>${bar(count,total)}<span class="rail-progress-label">${count} of ${total} BYOM labs</span>`;
  paintDevice();
}

function paintCrumbs(label) {
  const section = activeSection();
  const parent = sectionLabels[section] || 'Workspace';
  $('#breadcrumbs').innerHTML = `<a href="#overview" class="crumb-home">Workspace</a><span class="crumb-slash">/</span>${label && label !== parent ? `<a class="crumb-parent" href="#${section}">${esc(parent)}</a><span class="crumb-slash">/</span>` : ''}<span class="crumb-current" aria-current="page">${esc(label || parent)}</span>`;
  document.title = `${label || parent} · Systems Lab`;
}

function navigate(hash) {
  if (location.hash === hash) {
    if (searchAfterRoute) focusSearch();
    return;
  }
  location.hash = hash;
}
function focusSearch() {
  searchAfterRoute = false;
  $('#question-search')?.focus({ preventScroll: false });
}
function openSearch() {
  closeNav(false);
  searchAfterRoute = true;
  questionFilter = 'all';
  if ($('#rating-filter')) {
    $('#rating-filter').value = 'all';
    updateQuestionList();
  }
  navigate('#interview');
}
function openNav() {
  if (!mobile.matches) return;
  document.body.classList.add('nav-open');
  $('#workspace').inert = true;
  $('#scrim').hidden = false;
  $('#rail').setAttribute('role', 'dialog');
  $('#rail').setAttribute('aria-modal', 'true');
  $('#open-nav').setAttribute('aria-expanded', 'true');
  $('#close-nav').focus();
}
function closeNav(restore = true) {
  if (!document.body.classList.contains('nav-open')) return;
  document.body.classList.remove('nav-open');
  $('#workspace').inert = false;
  $('#scrim').hidden = true;
  $('#rail').removeAttribute('role');
  $('#rail').removeAttribute('aria-modal');
  $('#open-nav').setAttribute('aria-expanded', 'false');
  if (restore && mobile.matches) $('#open-nav').focus();
}

function trackCard(track) {
  const group = ofTrack(track.id);
  const done = group.filter(m => mastered().includes(m.id - 1)).length;
  return `<a class="track-card ${track.id}" href="#curriculum/${track.id}" aria-label="${esc(track.name)}, ${group.length} lessons">
    <div class="track-card-top">${iconTile(track.id, track.id)}<span class="track-share">${track.share}% · ${esc(track.focus)}</span></div>
    <h3>${esc(track.name)}</h3><p>${esc(track.description)}</p>
    <div class="track-card-foot"><span>${icon('book')}${group.length} lessons</span><span>${done} mastered</span></div>${bar(done, group.length)}
  </a>`;
}

function planContent(plan, index) {
  if (index === 2) return `<p class="prose">${esc(plan.text)}</p>`;
  const tail = index === 0 ? 'Introductions, not mastery deadlines.' : 'Move at your actual learning pace; interview invitations override this order.';
  const prefix = index === 0 ? 'Day' : 'Week';
  const schedule = plan.text.replace(tail, '').trim();
  const rows = [...schedule.matchAll(/(?:Day )?(\d): (.*?)(?=\s+(?:Day )?\d: |$)/g)];
  return `<ol class="schedule">${rows.map(([, day, text]) => `<li><span class="day-label">${prefix} ${day}</span><span>${esc(text)}</span></li>`).join('')}</ol><p class="plan-note">${esc(tail)}</p>`;
}

function overview() {
  const next = byomNext();
  return `<section class="hero" aria-labelledby="hero-title">
    <img src="./assets/processor.webp" alt="" class="hero-art" fetchpriority="high">
    <div class="hero-copy"><p class="eyeline"><span class="short-rule"></span>${esc(course.intro.kicker)}</p>
      <h1 id="hero-title">Build it. Operate it.<br><span>Understand it.</span></h1>
      <p class="hero-description">${esc(course.intro.description)}</p>
      <div class="hero-actions">${buttonLink(next.started ? next.url : '#byom', next.started ? next.action : 'Build BYOM', 'play')}
        ${buttonLink('#first-token', 'First-token lab', 'terminal', true)}
      </div>
    </div></section>
    <section class="page-section" aria-label="${esc(course.overview.title)}">${sectionHead('Learning tracks', textLink('#curriculum', 'View curriculum'))}
      <div class="track-grid">${tracks.map(trackCard).join('')}</div></section>
    <section class="page-section">${sectionHead('Study plan', textLink('#byom', 'All 10 BYOM labs'))}
      <div class="plan-grid build-grid">${byomCard()}${studyResume()}</div></section>`;
}

function trackFilters(view, current) {
  return `<nav class="filter-strip" aria-label="Filter by learning track">${[{ id: 'all', name: 'All tracks' }, ...tracks].map(t => `<a href="#${view}${t.id === 'all' ? '' : '/' + t.id}" class="filter ${t.id === current ? 'selected' : ''}" ${t.id === current ? 'aria-current="true"' : ''}>${t.id !== 'all' ? `<i class="dot ${t.id}"></i>` : ''}${esc(t.name)}</a>`).join('')}</nav>`;
}
function courseIndex(isLab) {
  const selected = trackById(route.arg)?.id || 'all';
  const done = mastered();
  const description = isLab ? course.labs.description : course.curriculum.description;
  return pageHead(isLab ? 'Lab notebook' : 'Curriculum', description) +
    trackFilters(isLab ? 'labs' : 'curriculum', selected) +
    (isLab ? labPrompt() : studyPrompt() + bookGuide()) +
    tracks.filter(t => selected === 'all' || selected === t.id).map(t => {
      const group = ofTrack(t.id);
      return `<section class="page-section list-section">
        <div class="list-section-heading"><div>${iconTile(t.id, t.id, true)}<h2>${esc(t.name)}</h2></div><span class="muted">${group.length} ${isLab ? 'experiments' : 'lessons'}</span></div>
        <div class="list-surface">${group.map(lesson => {
          const complete = isLab ? !!note('sys-lab-' + (lesson.id - 1)).trim() : done.includes(lesson.id - 1);
          return `<a href="#${isLab ? 'lab' : 'lesson'}/${lesson.id}" class="lesson-row">
            <span class="row-number">${pad(lesson.id)}</span><span class="row-copy"><strong>${esc(lesson.title)}</strong><span>${esc(isLab ? lesson.experiment : lesson.summary)}</span></span>
            <span class="row-status ${complete ? 'done' : ''}" aria-label="${complete ? isLab ? 'Notes saved' : 'Mastered' : isLab ? 'Empty notebook' : 'Not mastered'}">${icon(complete ? isLab ? 'pencil' : 'circleCheck' : isLab ? 'notebook' : 'circle')}</span></a>`;
        }).join('')}</div></section>`;
    }).join('');
}

function lessonNavigation(lesson, view) {
  if (route.unit) return returnToUnit(true);
  const neighbors = [[lesson.id - 1, 'Previous'], [lesson.id + 1, 'Next']].filter(([id]) => id > 0 && id <= lessons.length);
  return `<nav class="neighbors" aria-label="${view === 'lab' ? 'Experiment' : 'Lesson'} navigation">${neighbors.map(([id, direction]) => `<a class="neighbor" href="#${view}/${id}"><span>${direction} ${view === 'lab' ? 'experiment' : 'lesson'} · ${pad(id)}</span><strong>${esc(lessons[id - 1].title)}</strong></a>`).join('')}</nav>`;
}
function lessonPage(lesson, isLab) {
  const t = trackById(lesson.track);
  const context = `<div class="lesson-meta">${trackLabel(t)}<i></i>${mono(`${isLab ? 'Experiment' : 'Lesson'} ${pad(lesson.id)} / ${pad(lessons.length)}`)}</div>`;
  const head = pageHead(lesson.title, lesson.summary, context) + relatedUnit(lesson.id);
  const experiment = lessonExperiment(lesson, isLab);
  if (isLab) {
    return `<div class="reading">${head}${experiment}<div class="return-line">${textLink('#lesson/' + lesson.id, 'Open the full lesson')}</div>${lessonNavigation(lesson, 'lab')}</div>`;
  }
  const checked = mastered().includes(lesson.id - 1);
  return `<div class="reading">${head}
    <section class="surface reading-block principle"><div class="block-heading">${iconTile('book','blue',true)}<h2>${esc(lesson.guide.question)}</h2></div>
      ${prose(lesson.guide.reason)}${prose(lesson.guide.example)}${prose(lesson.guide.extra)}</section>
    ${experiment}${sources(lesson.resources, 'Read / watch',bookGuide(lesson.id))}${lessonPractice(lesson)}
    <section class="surface reading-block"><div class="block-heading">${iconTile('target', 'green', true)}<h2>Mastery check</h2></div><p class="prose">${esc(lesson.mastery)}</p>
    <label class="check-row mastery"><input type="checkbox" data-mark="mastery" data-index="${lesson.id - 1}" ${checked ? 'checked' : ''}><span>I can explain and demonstrate this</span></label></section>
    ${lessonNavigation(lesson, 'lesson')}</div>`;
}
function setupPage() {
  const w = course.workstation, selected = setupDone();
  return `<div class="reading">${pageHead(w.title, w.description, `<div class="lesson-meta">${icon('workstation')}4090 setup</div>`)}
    ${labPrompt()}
    <section class="surface reading-block"><div class="block-heading"><h2>Workstation checklist</h2><span class="block-count" id="setup-count">${selected.length} / ${w.steps.length} complete</span></div>
    <div id="setup-meter" class="setup-meter">${bar(selected.length, w.steps.length)}</div>
    <ol class="setup-list">${w.steps.map((step, i) => `<li><label class="check-row"><input type="checkbox" data-mark="setup" data-index="${i}" ${selected.includes(i) ? 'checked' : ''}><span>${esc(step.title)}</span></label>
      <a class="resource-link" href="${esc(step.url)}" target="_blank" rel="noopener noreferrer" aria-label="Official instructions for ${esc(step.title)}">${icon('link')}Official instructions</a></li>`).join('')}</ol></section>
    <section class="surface reading-block"><div class="block-heading">${iconTile('terminal','violet',true)}<h2>${esc(w.commandTitle)}</h2></div>${w.commands.map((command,i) => `<div class="code-block"><div class="code-bar">${icon('terminal')}<span>${esc(command.terminal)}</span><button type="button" class="small-button" data-copy-command="${i}">${icon('copy')}Copy</button></div><pre><code>${esc(command.code)}</code></pre></div><p class="prose">${esc(command.note)}</p>`).join('')}</section>
    <div class="return-line">${buttonLink('#byom/1', 'Open BYOM lab 1', 'book', true)}</div></div>`;
}

const ratingNames = { solid: 'Solid', review: 'Needs review', unrated: 'Unrated' };
function questionRating(id, values = ratings()) {
  const rating = values[id - 1];
  return rating === 'solid' || rating === 'review' ? rating : 'unrated';
}
function badge(status) {
  return `<span class="rating ${status}">${status === 'solid' ? icon('circleCheck') : status === 'review' ? icon('review') : ''}${ratingNames[status]}</span>`;
}

function matchingQuestions() {
  const words = questionSearch.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const values = ratings();
  return questions.filter(q => {
    const text = (q.question + ' ' + q.checkpoints).toLocaleLowerCase();
    return (questionFilter === 'all' || questionRating(q.id, values) === questionFilter) && words.every(word => text.includes(word));
  });
}
function updateQuestionList() {
  const list = $('#question-list');
  if (!list) return;
  const matches = matchingQuestions();
  const values = ratings();
  $('#result-count').textContent = `${matches.length} of ${questions.length} questions`;
  list.innerHTML = matches.length ? `<div class="list-surface">${matches.map(q =>
    `<a class="question-row" href="#question/${q.id}"><span class="row-number">${pad(q.id)}</span><strong>${esc(q.question)}</strong>${badge(questionRating(q.id, values))}</a>`).join('')}</div>` :
    `<div class="empty-state">${iconTile('search', 'neutral')}<h3>No matching questions</h3><p>Try another search or rating.</p><button class="btn secondary" data-action="clear-search">Clear filters</button></div>`;
  const button = $('#practice-matches');
  if (button) {
    button.disabled = !matches.length;
    button.dataset.question = String(matches[0]?.id || '');
  }
}
function mockInterview() {
  const mock = course.interview.mock;
  return `<section class="surface mock-panel"><div>${iconTile('interview', 'violet', true)}<h2>${esc(mock.title)}</h2></div>
    <p class="prose">${esc(mock.schedule)}</p><button type="button" class="btn secondary" data-action="copy-prompt">${icon('copy')}Copy mock interviewer prompt</button>
    <details class="prompt-text"><summary>Read the interviewer prompt</summary><p>${esc(mock.prompt)}</p></details></section>`;
}
function interviewBank() {
  return pageHead('Interview gym', course.interview.description) +
    `<section class="bank" aria-label="Question bank"><div class="section-head"><h2>Question bank</h2><button class="btn secondary small" data-action="practice-matches" id="practice-matches">${icon('play')}Practice questions</button></div>
    <div class="search-controls"><label class="search-field">${icon('search')}<span class="sr-only">Search question text and checkpoints</span><input id="question-search" type="search" autocomplete="off" placeholder="Search questions and checkpoints" value="${esc(questionSearch)}"></label>
    <label class="select-field"><span class="sr-only">Filter by rating</span><select id="rating-filter">${[['all', 'All ratings'], ['unrated','Unrated'], ['review','Needs review'], ['solid','Solid']].map(([value, label]) => `<option value="${value}" ${questionFilter === value ? 'selected' : ''}>${label}</option>`).join('')}</select>${icon('down')}</label></div>
    <p class="result-count" id="result-count" role="status"></p><div id="question-list"></div></section>${mockInterview()}`;
}
function practicePage(q) {
  const status = questionRating(q.id);
  const total = questions.length;
  const previous = (q.id - 2 + total) % total + 1;
  const next = q.id % total + 1;
  return `<div class="reading practice">
    <div class="practice-line"><div class="lesson-meta">${icon('interview')}${mono(`Question ${pad(q.id)} / ${pad(total)}`)}${badge(status)}</div>
      <nav aria-label="Question navigation">${textLink('#question/' + previous, 'Previous')}${textLink('#question/' + next, 'Next')}</nav></div>
    ${pageHead(q.question, '')}
    <section class="timer-panel surface" aria-label="Timed rehearsal"><div class="clock-face"><span class="timer-label">${icon('clock')}Rehearsal timer</span><span class="clock" id="clock" role="timer" aria-label="Rehearsal time remaining">03:00</span></div>
      <div class="timer-actions"><button id="timer-toggle" data-action="timer-toggle" class="btn primary">Start rehearsal</button><button class="btn secondary" data-action="timer-reset">${icon('reset')}Reset</button></div></section>
    <section class="surface reading-block">${noteBox('sys-answer-' + (q.id - 1), 'Answer notes', course.interview.notePlaceholder)}
      <button class="reveal-button" data-action="checkpoint" aria-expanded="${checkpointOpen}" aria-controls="checkpoint">${icon('eye')}<span>${checkpointOpen ? 'Hide' : 'Reveal'} checkpoints</span>${icon('down')}</button>
      <div class="checkpoint" id="checkpoint" ${checkpointOpen ? '' : 'hidden'}><p class="prose">${esc(q.checkpoints)}</p></div></section>
    <section class="surface reading-block rating-panel"><div><h2>How did you do?</h2><p>${route.unit ? 'Rate your answer to return to the unit.' : 'Rate your answer to continue to the next question.'}</p></div>
      <div class="button-row"><button class="btn secondary" data-rate="review">${icon('review')}Needs review</button><button class="btn secondary solid-choice" data-rate="solid">${icon('circleCheck')}Can explain independently</button></div>
      <span class="rating-total">${questions.filter(item => questionRating(item.id) === 'solid').length} / ${total} rated solid</span></section>
    ${practiceLinks(q.id)}<div class="return-line">${textLink('#interview', 'Back to question bank')}</div></div>`;
}
function storyCount() {
  return course.stories.prompts.filter((_, i) => note('sys-story-' + i).trim()).length;
}
function storyPage() {
  const stories = course.stories;
  return `<div class="reading">${pageHead(stories.title, stories.description)}
    ${sectionHead('Story prompts', `<span class="muted" id="story-count">${storyCount()} / ${stories.prompts.length} drafted</span>`)}
    <div class="story-list">${stories.prompts.map((prompt, i) => `<details class="surface story" ${i === 0 ? 'open' : ''}>
      <summary><span class="row-number">${pad(i + 1)}</span><h3>${esc(prompt)}</h3>${icon('down')}</summary>
      <div class="story-editor">${noteBox('sys-story-' + i, 'Your draft', stories.notePlaceholder)}</div></details>`).join('')}</div></div>`;
}
function progressPage() {
  const done = mastered(), ready = setupDone().length, values = ratings();
  const solid = questions.filter(q => questionRating(q.id, values) === 'solid').length;
  const review = questions.filter(q => questionRating(q.id, values) === 'review');
  const notebookCount = lessons.filter(m => note('sys-lab-' + (m.id - 1)).trim()).length;
  return pageHead('Your progress', 'Study units, lesson mastery, lab work and interview practice saved on this device.') +
    `<section class="surface progress-overview"><div><div class="cap-label">${icon('book')}Curriculum mastery</div><h2>${done.length}<span> / ${lessons.length}</span></h2><p>modules mastered</p></div>
      <div class="progress-tracklist">${tracks.map(t => {
        const group = ofTrack(t.id), count = group.filter(m => done.includes(m.id - 1)).length;
        return `<a href="#curriculum/${t.id}" class="${t.id}"><span>${trackLabel(t)}${mono(count + ' / ' + group.length)}</span>${bar(count, group.length)}</a>`;
      }).join('')}</div></section>
    <div class="progress-grid">${[
      ['byom','infra','Build BYOM',pathDone('byom').length,pathTotal('byom'),'labs complete'],
      ['plan','layers','Foundations',unitsComplete(),workbook.units.length,'units complete'],
      ...['first-token', 'internals'].map((key,i) => [key,['terminal','inference'][i],sectionLabels[key],pathDone(key).length,pathTotal(key),'steps complete']),
      ['setup','workstation','4090 setup',ready,course.workstation.steps.length,'steps complete'],
      ['interview','interview','Interview gym',solid,questions.length,'rated solid'],
      ['labs','notebook','Lab notebook',notebookCount,lessons.length,'labs with notes'],
      ['stories','stories','Project stories',storyCount(),course.stories.prompts.length,'drafts started']
    ].map(([url, glyph, title, count, total, unit]) => `<a class="surface progress-tile" href="#${url}"><div>${iconTile(glyph,'neutral',true)}<h3>${title}</h3></div><strong>${count} <small>/ ${total}</small></strong><p>${unit}</p>${bar(count,total)}</a>`).join('')}</div>
    ${archivedStudyNotes()}
    <section class="page-section">${sectionHead('Needs review', textLink('#interview', 'Question bank'))}
      ${review.length ? `<div class="list-surface">${review.map(q => `<a href="#question/${q.id}" class="question-row"><span class="row-number">${pad(q.id)}</span><strong>${esc(q.question)}</strong>${badge('review')}</a>`).join('')}</div>` :
        `<div class="surface review-empty">${iconTile('review','neutral',true)}<div><h3>No questions marked for review</h3><p>Questions you rate “Needs review” in the interview gym will appear here.</p></div></div>`}</section>`;
}

function archivedStudyNotes() {
  const done = indices('sys-path-engine', 10);
  const notes = Array.from({length:10}, (_,i) => {
    const saved = note('sys-unit-engine-' + i);
    return saved ? `<h3 class="subheading">Build ${pad(i+1)}</h3>${prose(saved)}` : '';
  }).join('');
  if (!done.length && !notes) return '';
  return fold('Archived project notes', prose('Previously checked builds include ' + (done.map(i => pad(i+1)).join(', ') || 'none') + '.') + notes);
}

function announce(message) {
  $('#announce').textContent = message;
}

function stopTicks() {
  window.clearInterval(timerId);
  timerId = 0;
}
function paintTimer() {
  if (timerEnds) {
    remaining = Math.max(0, Math.ceil((timerEnds - Date.now()) / 1000));
    if (!remaining) {
      timerEnds = 0;
      stopTicks();
      announce('Rehearsal time is up.');
    }
  }
  if (!$('#clock')) return;
  $('#clock').textContent = `${pad(Math.floor(remaining / 60))}:${pad(remaining % 60)}`;
  const toggle = $('#timer-toggle');
  const label = timerEnds ? 'Pause rehearsal' : !remaining ? 'Start again' :
    remaining < course.interview.durationSeconds ? 'Resume rehearsal' : 'Start rehearsal';
  if (toggle.dataset.state !== label) {
    toggle.dataset.state = label;
    toggle.innerHTML = icon(timerEnds ? 'pause' : 'play') + label;
  }
}
function resetTimer() {
  timerEnds = 0;
  stopTicks();
  remaining = course.interview.durationSeconds;
  paintTimer();
}
function runTicks() {
  stopTicks();
  paintTimer();
  if (timerEnds) timerId = window.setInterval(paintTimer, 240);
}
function toggleTimer() {
  if (timerEnds) {
    paintTimer();
    timerEnds = 0;
    stopTicks();
    paintTimer();
  } else {
    if (!remaining) remaining = course.interview.durationSeconds;
    timerEnds = Date.now() + remaining * 1000;
    runTicks();
  }
}

function renderPage(moveFocus = true) {
  closeNav(false);
  stopTicks();
  route = readRoute();
  const id = /^\d+$/.test(route.arg) ? Number(route.arg) : 0;
  let html, label;
  switch (route.view) {
    case 'overview': html = overview(); break;
    case 'curriculum': html = courseIndex(false); break;
    case 'labs': html = courseIndex(true); break;
    case 'setup': html = setupPage(); break;
    case 'byom':
      if (!route.arg) html = byomIndex();
      else if (byomLabs[id-1]) {
        label = 'Lab ' + pad(id);
        html = byomLab(id-1);
      }
      break;
    case 'plan':
      if (!route.arg) html = studyIndex();
      else if (workbook.units[id-1]) {
        label = 'Unit ' + pad(id);
        html = studyUnit(id-1);
      }
      break;
    case 'first-token':
    case 'internals': {
      const units = workbook.paths[route.view].units;
      const index = route.arg ? units.findIndex(u => u.id === route.arg) : 0;
      if (units[index]) {
        label = units[index].label;
        html = unitPage(route.view,index);
      }
      break;
    }
    case 'interview':
      if (Object.hasOwn(ratingNames, route.arg) && route.arg !== '') questionFilter = route.arg;
      html = interviewBank();
      break;
    case 'stories': html = storyPage(); break;
    case 'progress': html = progressPage(); break;
    case 'lab':
    case 'lesson': {
      const lesson = lessons.find(item => item.id === id);
      if (!lesson) break;
      const isLab = route.view === 'lab';
      label = `${isLab ? 'Experiment' : 'Lesson'} ${pad(id)}`;
      if (!isLab && read(keys.recent, 0) !== id) write(keys.recent, id);
      html = lessonPage(lesson, isLab);
      break;
    }
    case 'question': {
      const question = questions.find(item => item.id === id);
      if (!question) break;
      if (rehearsalQuestion !== id) {
        rehearsalQuestion = id;
        resetTimer();
        checkpointOpen = false;
      }
      label = `Question ${pad(id)}`;
      html = practicePage(question);
      break;
    }
  }
  if (!html) {
    label = 'Page unavailable';
    html = pageHead(label, 'This study page could not be found.') + buttonLink('#overview', 'Open overview');
  }
  main.innerHTML = html;
  if (route.unit && ['lesson','lab','first-token','internals','question','stories'].includes(route.view)) {
    const body = main.querySelector('.reading') || main;
    body.insertAdjacentHTML('afterbegin', returnToUnit(false));
    if (!['lesson','lab'].includes(route.view)) body.insertAdjacentHTML('beforeend',returnToUnit(true));
    // Carry the unit across related links without changing core route or progress IDs.
    body.querySelectorAll('a[href^="#"]').forEach(a => {
      if (/^#(lesson|lab|first-token|internals|question|stories)(\/|$)/.test(a.hash) && !a.hash.includes('?')) {
        a.hash += '?unit=' + route.unit;
      }
    });
  }
  syncPath();
  main.querySelectorAll('[data-sim]').forEach(updateExperiment);
  main.classList.toggle('overview-page', route.view === 'overview');
  paintRail();
  paintCrumbs(label);
  if (route.view === 'interview') updateQuestionList();
  if ($('#clock')) runTicks();
  main.setAttribute('aria-busy', 'false');
  if (moveFocus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  if (searchAfterRoute) focusSearch();
}

function setPlan(index, focus = false) {
  selectedPlan = index;
  document.querySelectorAll('[data-plan]').forEach(button => {
    const selected = Number(button.dataset.plan) === index;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  });
  document.querySelectorAll('.plan-panel').forEach((panel, i) => panel.hidden = i !== index);
}

function updateSetup() {
  const selected = setupDone(), total = course.workstation.steps.length;
  $('#setup-count').textContent = `${selected.length} / ${total} complete`;
  $('#setup-meter').innerHTML = bar(selected.length, total);
}

async function copyText(button, value) {
  try {
    await navigator.clipboard.writeText(value);
    const original = button.dataset.copyLabel || button.innerHTML;
    button.dataset.copyLabel = original;
    button.innerHTML = icon('check') + 'Copied';
    announce('Copied to clipboard.');
    window.setTimeout(() => { if (button.isConnected) button.innerHTML = original; }, 1400);
  } catch {
    const field = document.createElement('textarea');
    field.readOnly = true;
    field.className = 'copy-fallback';
    field.setAttribute('aria-label', 'Select and copy this text');
    field.value = value;
    button.after(field);
    field.focus();
    field.select();
    announce('Text selected for manual copying.');
    field.addEventListener('blur', () => field.remove(), { once: true });
  }
}

document.addEventListener('click', event => {
  if (event.target.closest('.skip')) {
    event.preventDefault();
    main.focus();
    return;
  }
  if (event.target.closest('#rail a')) closeNav(false);
  const button = event.target.closest('button');
  if (!button || !course) return;
  if (button.hasAttribute('data-copy-snippet')) {
    copyText(button, button.closest('.code-block').querySelector('code').textContent);
    return;
  }
  if (button.dataset.plan !== undefined) { setPlan(Number(button.dataset.plan)); return; }
  if (button.dataset.rate) {
    const values = ratings(), id = Number(route.arg);
    values[id - 1] = button.dataset.rate;
    write(keys.ratings, values);
    announce(`Rated ${ratingNames[button.dataset.rate]}. ${route.unit ? 'Returning to your unit.' : 'Opening the next question.'}`);
    navigate(route.unit ? '#plan/' + route.unit : '#question/' + (id % questions.length + 1));
    return;
  }
  if (button.dataset.copyCommand !== undefined) {
    copyText(button, course.workstation.commands[Number(button.dataset.copyCommand)].code);
    return;
  }
  switch (button.dataset.action) {
    case 'open-nav': openNav(); break;
    case 'close-nav': closeNav(); break;
    case 'search': openSearch(); break;
    case 'clear-search':
      questionFilter = 'all'; questionSearch = '';
      $('#question-search').value = ''; $('#rating-filter').value = 'all';
      updateQuestionList(); focusSearch(); break;
    case 'practice-matches':
      if (button.dataset.question) navigate('#question/' + button.dataset.question);
      break;
    case 'timer-toggle': toggleTimer(); break;
    case 'timer-reset': resetTimer(); announce('Timer reset to three minutes.'); break;
    case 'checkpoint':
      checkpointOpen = !checkpointOpen;
      $('#checkpoint').hidden = !checkpointOpen;
      button.setAttribute('aria-expanded', String(checkpointOpen));
      button.querySelector('span').textContent = (checkpointOpen ? 'Hide' : 'Reveal') + ' checkpoints';
      break;
    case 'copy-prompt': copyText(button, course.interview.mock.prompt); break;
  }
});
document.addEventListener('input', event => {
  const input = event.target;
  if (input.closest('[data-byom-budget]')) { updateByomBudget(); return; }
  const simulation = input.closest('[data-sim]');
  if (simulation) { updateExperiment(simulation); return; }
  if (input.id === 'question-search') {
    questionSearch = input.value;
    updateQuestionList();
  } else if (input.dataset.note) {
    write(input.dataset.note, input.value);
    if ($('#story-count')) $('#story-count').textContent = `${storyCount()} / ${course.stories.prompts.length} drafted`;
  }
});
document.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.path) { markStep(input); return; }
  if (input.id === 'rating-filter') { questionFilter = input.value; updateQuestionList(); return; }
  if (!input.dataset.mark) return;
  const isMastery = input.dataset.mark === 'mastery', index = Number(input.dataset.index);
  const values = new Set(isMastery ? mastered() : setupDone());
  if (input.checked) values.add(index);
  else values.delete(index);
  write(isMastery ? keys.mastery : keys.setup, [...values].sort((a, b) => a - b));
  if (isMastery) paintRail();
  else updateSetup();
  announce(isMastery ? `${values.size} of ${lessons.length} modules mastered.` :
    `${values.size} of ${course.workstation.steps.length} setup steps complete.`);
});

document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
    event.preventDefault(); if (course) openSearch(); return;
  }
  if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
    event.preventDefault(); closeNav(); return;
  }
  if (document.body.classList.contains('nav-open') && event.key === 'Tab') {
    const controls = [...$('#rail').querySelectorAll('a[href],button')];
    if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
    if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
  }
  if (event.target.dataset.plan === undefined) return;
  const count = course.overview.studyPlan.length;
  const next = { ArrowRight: (selectedPlan + 1) % count, ArrowLeft: (selectedPlan + count - 1) % count, Home: 0, End: count - 1 };
  if (event.key in next) { event.preventDefault(); setPlan(next[event.key], true); }
});
window.addEventListener('storage', event => {
  if (!course) return;
  if (event.key && unsaved.has(event.key)) return;
  if (event.key && /^sys-(lab|answer|story|week|unit-[a-z-]+)-\d+$/.test(event.key)) {
    const field = document.getElementById(event.key);
    if (field && field !== document.activeElement) field.value = note(event.key);
    if (route.view === 'stories') $('#story-count').textContent = `${storyCount()} / ${course.stories.prompts.length} drafted`;
    if (!['progress', 'labs'].includes(route.view)) return;
  }
  if (['overview','curriculum','progress','labs'].includes(route.view) || (['plan','byom'].includes(route.view) && !route.arg)) { renderPage(false); return; }
  syncPath();
  paintRail();
  document.querySelectorAll('[data-mark]').forEach(input => {
    input.checked = (input.dataset.mark === 'mastery' ? mastered() : setupDone()).includes(Number(input.dataset.index));
  });
  if (route.view === 'setup') updateSetup();
  if (route.view === 'interview') updateQuestionList();
  if (route.view === 'question') {
    const values = ratings();
    const currentBadge = $('.practice-line .rating');
    if (currentBadge) currentBadge.outerHTML = badge(questionRating(Number(route.arg), values));
    const total = questions.filter(q => questionRating(q.id, values) === 'solid').length;
    if ($('.rating-total')) $('.rating-total').textContent = `${total} / ${questions.length} rated solid`;
  }
});
window.addEventListener('hashchange', () => { if (course) renderPage(); });
mobile.addEventListener('change', () => closeNav(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#clock')) paintTimer(); });

async function loadCourse() {
  try {
    [course, workbook] = await Promise.all(['library', 'workbench'].map(async file => {
      const response = await fetch('./' + file + '.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('Course data unavailable');
      return response.json();
    }));
    lessons = course.curriculum.lessons;
    questions = course.interview.questions;
    tracks = course.overview.tracks;
    const testKey = 'systems-lab-storage-check';
    try { localStorage.setItem(testKey, '1'); localStorage.removeItem(testKey); } catch { storageAvailable = false; }
    $('#open-nav').innerHTML = icon('panel');
    $('#close-nav').innerHTML = icon('close');
    $('.search-glyph').innerHTML = icon('search');
    $('#search-shortcut').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
    renderPage(false);
  } catch {
    main.setAttribute('aria-busy', 'false');
    main.innerHTML = '<div class="empty-state"><h1>The course could not load</h1><p>Check your connection and reload the study workspace.</p><button class="btn secondary" id="retry-load">Reload course</button></div>';
    $('#retry-load').onclick = loadCourse;
  }
}
loadCourse();
