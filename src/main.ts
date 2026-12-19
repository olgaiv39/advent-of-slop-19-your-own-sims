import './style.css';
import { actions, activity, available, command, createDay, friendships, highlight, location, midnight, minutesPerSecond, mood, people, restore, start, tick, timeText, venues } from './world';
import type { Action, Day, Moment, Need, Resident, Venue } from './world';
import { artFor, hotspots, paintPortrait, Stage } from './scene';

const app = document.querySelector<HTMLElement>('#app')!;
const storage = 'meanwhile-warsaw-v1';
const initial = 16122026;
const roomIds = Object.keys(venues) as Venue[];
const speeds = [1, 2, 5] as const;
const actionIds = Object.keys(actions) as Action[];
let saved: Day | null = null;
let choice = 0;
let speed: 1 | 2 | 5 = 1;
let follow = true;
let scene: Venue = 'home';
let watch = false;
try {
  const data = JSON.parse(localStorage.getItem(storage) ?? 'null');
  saved = restore(data?.day);
  if (saved && Number.isInteger(data.choice) && data.choice >= 0 && data.choice < 4) choice = data.choice;
  if (saved && speeds.includes(data.speed)) speed = data.speed;
} catch { /* The simulation works in memory when storage is unavailable. */ }
let day = saved ?? createDay(initial);
let mode: 'intro' | 'day' | 'end' = 'intro';
let running = false;
let last = performance.now();
let carry = 0;
let lastSaved = day.time;
let drawnMode = '';
let currentNotice: Moment | undefined;
let seenNotice = -1;
let actionFor: 'call' | 'invite' | null = null;

app.innerHTML = `
<header class="top">
  <a class="brand" href="./"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Meanwhile<span class="brand-dot">.</span></span></a>
  <div class="date"><span>Warsaw, Poland</span><strong>Wednesday, December 16, 2026</strong></div>
  <div class="clock"><strong id="clock">06:30</strong><span id="weather">Clear</span></div>
  <div class="timing" aria-label="Simulation controls">
    <button id="pause" type="button" disabled aria-label="Pause simulation" title="Pause or resume">Ⅱ</button>
    ${speeds.map(n => `<button data-speed="${n}" type="button" aria-label="${n}× speed" aria-pressed="false" disabled>${n}×</button>`).join('')}
  </div>
</header>
<div id="journal">
  <div class="layout">
    <div class="world">
      <div class="scene-head"><div><p class="eyebrow" id="district">POWIŚLE · WARSAW</p><h2 id="room-name">Marta’s apartment</h2></div>
        <div class="scene-control"><button class="outline" type="button" id="follow" aria-pressed="true" hidden>Following Marta</button><button class="outline" id="map" type="button" aria-expanded="false">City overview <span aria-hidden="true">↗</span></button></div></div>
      <figure class="frame">
        <img id="scene-art" src="${artFor('home', 0)}" fetchpriority="high" width="1020" height="680" alt="Marta’s Warsaw apartment">
        <canvas id="canvas" width="1020" height="680" aria-hidden="true"></canvas>
        <div id="objects" hidden></div><div id="thought" hidden></div>
        <button id="notice" type="button" hidden></button>
        <div id="city" hidden></div>
      </figure>
      <nav class="places" aria-label="Warsaw locations">
        ${roomIds.map(id => `<button type="button" data-place="${id}" aria-pressed="false"><i style="--place:${venues[id].color}"></i>${venues[id].short}<small data-count="${id}"></small></button>`).join('')}
      </nav>
    </div>

    <aside class="sidebar">
      <section id="opening">
        <p class="eyebrow intro-label"><span></span> An ordinary day in Warsaw</p>
        <h1>Meanwhile,<br> on a <em>Wednesday</em><span class="brand-dot">.</span></h1>
        <p class="dek">Four lives. One city.<br> Twenty-four hours.</p>
        <p class="description">Follow four neighbours through a winter Wednesday. Make a few decisions for them, or see where they go on their own.</p>
        <div class="start-actions"><button class="primary" id="start" type="button">Start Wednesday <span>↗</span></button><button class="outline" id="watch" type="button">Just watch</button></div>
      </section>
      <section id="activities" hidden>
        <div class="who"><canvas id="chosen-face" width="120" height="120" aria-hidden="true"></canvas><div><h2 id="chosen-name"></h2><p id="chosen-role"></p></div><button id="spectate" class="outline" type="button">Watch</button></div>
        <div id="needs" class="needs"></div>
        <div id="goals" class="goals"></div>
        <div class="controls-heading"><h3>What next?</h3><span id="activity"></span></div>
        <div id="home-queue" hidden></div><p class="action-status" id="action-status" role="status"></p>
        <div id="quick" class="action-list"></div>
        <details id="more"><summary>More actions</summary><div id="actions" class="action-list"></div></details>
        <div id="invite-to" hidden></div>
        <div class="side-footer"><button id="restart" class="link-button" type="button">Restart day</button><span id="save-state"></span></div>
      </section>
      <section id="feed" hidden><div class="feed-heading"><h2>Elsewhere today</h2><span id="feed-count"></span></div><div id="feed-items"></div></section>
    </aside>
  </div>
  <nav class="cast" aria-label="Choose a character">
    ${people.map((p, i) => `<button type="button" data-person="${i}" aria-pressed="false" style="--person:${p.color}">
      <canvas class="portrait" width="120" height="120" aria-hidden="true"></canvas>
      <span class="person-text"><strong>${p.name}</strong><small>${p.role}</small></span><span class="person-state"><span></span><i></i><small></small></span></button>`).join('')}
  </nav>
</div>
<section id="ending" class="ending" hidden aria-labelledby="ending-heading">
  <div class="ending-top"><div><p class="eyebrow">Warsaw at midnight</p><h1 id="ending-heading" tabindex="-1">Meanwhile,<br>that <em>Wednesday…</em></h1><p id="story"></p></div>
  <img src="${artFor('home', 0)}" width="1020" height="680" alt="An illuminated Warsaw apartment at night"></div>
  <div id="recap"></div>
  <div id="encounters"></div>
  <div class="ending-actions"><button class="primary" id="another" type="button">Play another Wednesday <span>↗</span></button><button class="outline" id="same" type="button">Replay with the same seed</button><button class="outline" id="export" type="button">Download illustrated summary ↓</button></div>
</section>
<footer class="footer"><span>Advent of AI Slop · Day 19</span><span>Made-up neighbours. A familiar city.</span></footer>
`;

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const set = (id: string, value: string) => { if (element(id).textContent !== value) element(id).textContent = value; };
const markup = (id: string, value: string) => {
  const node = element(id);
  if (node.dataset.content !== value) {
    node.dataset.content = value;
    node.innerHTML = value;
  }
};
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const stage = new Stage(element<HTMLCanvasElement>('canvas'), element<HTMLImageElement>('scene-art'), element('thought'));
const portraitButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-person]')];
const placeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-place]')];
const speedButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-speed]')];
for (const [i, button] of portraitButtons.entries()) paintPortrait(button.querySelector('canvas')!, i);

function save() {
  if (mode === 'intro') return;
  lastSaved = day.time;
  try {
    localStorage.setItem(storage, JSON.stringify({ day, choice, speed }));
    set('save-state', 'Saved on this device');
  } catch {
    set('save-state', 'Save unavailable');
  }
}

function sync(now: number) {
  const delta = now - last;
  last = now;
  if (!running || mode !== 'day') return;
  carry += delta * speed * minutesPerSecond / 1000;
  while (carry >= 1 && day.time < midnight) {
    carry--;
    tick(day);
  }
  if (day.time === midnight) {
    running = false;
    mode = 'end';
    save();
    render();
    element('ending-heading').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (day.time - lastSaved >= 15) {
    save();
  }
}

function changePlayback(value: boolean) {
  sync(performance.now());
  running = value && mode === 'day' && !document.hidden;
  if (!running) save();
  render();
}

function begin(spectator: boolean) {
  if (day.time >= midnight) {
    mode = 'end';
    render();
    return;
  }
  mode = 'day';
  watch = spectator;
  changePlayback(true);
  save();
}

function fresh(seed: number) {
  day = createDay(seed);
  carry = 0;
  seenNotice = -1;
  actionFor = null;
  follow = true;
  choice = 0;
  scene = 'home';
  speed = 1;
  set('action-status', '');
  begin(false);
  window.scrollTo(0, 0);
}

function chosen() { return day.people[choice]!; }
function sceneName() { return scene === 'home' ? `${people[choice]!.name}’s apartment` : venues[scene].name; }

function choosePerson(i: number) {
  choice = i;
  follow = true;
  actionFor = null;
  set('action-status', '');
  render();
  save();
}

function go(place: Venue, i?: number) {
  if (i !== undefined) choice = i;
  follow = false;
  scene = place;
  element('city').hidden = true;
  element('map').setAttribute('aria-expanded', 'false');
  render();
}

function instruct(id: Action, partner?: 0 | 1 | 2 | 3) {
  if (mode !== 'day' || watch) return;
  if ((id === 'invite' || id === 'call') && partner === undefined) {
    actionFor = id;
    render();
    return;
  }
  sync(performance.now());
  const p = chosen();
  const previous = p.home.queue.length;
  if (command(day, p, id, partner)) {
    set('action-status', p.home.queue.length > previous ? `Queued · ${actions[id].label}` : `${people[choice]!.name} · ${activity(p,day.time)}`);
    follow = true;
    actionFor = null;
    save();
  } else {
    set('action-status', `${actions[id].label} is unavailable at the moment.`);
  }
  render();
}

function actionButton(p: Resident, id: Action) {
  const info = actions[id];
  const disabled = !available(day, p, id);
  return `<button type="button" data-action="${id}" ${disabled ? 'disabled' : ''}>
    <span aria-hidden="true">${info.icon}</span><strong>${info.label}</strong><small>${info.minutes}m${info.fee ? ` · ${info.fee} zł` : ''}</small></button>`;
}

function renderPanel(p: Resident) {
  const d = people[p.id];
  set('chosen-name', d.name);
  set('chosen-role', `${d.role} · ${d.age} · ${mood(p.needs.mood)}`);
  if (element('chosen-face').dataset.owner !== String(p.id)) {
    paintPortrait(element<HTMLCanvasElement>('chosen-face'), p.id);
    element('chosen-face').dataset.owner = String(p.id);
  }
  set('spectate', watch ? 'Take control' : 'Watch');
  const metrics = [['Energy', 'energy'], ['Hunger', 'hunger'], ['Mood', 'mood'], ['Social battery', 'social'], ['Creativity', 'creative']] as const;
  markup('needs', metrics.map(([label, code]) => {
    const n = Math.round(p.needs[code as Need]);
    return `<div class="need"><span>${label}</span><meter min="0" max="100" value="${n}" aria-label="${label}" class="${code === 'hunger' ? 'hunger' : ''}"></meter><small>${n}</small></div>`;
  }).join('') + `<div class="budget"><span>Budget</span><strong>${p.money} zł</strong></div>`);
  markup('goals', `<h3>Today’s intentions</h3><div><span class="check ${p.work >= d.target ? 'complete' : ''}"></span><span>${d.ambition}</span><small>${Math.min(100, Math.floor(p.work / d.target * 100))}%</small></div>
    <div><span class="check ${p.goal ? 'complete' : ''}"></span><span>${d.pastime}</span></div>`);
  set('activity', activity(p,day.time));
  const queue = p.home.queue;
  element('home-queue').hidden = watch || (location(p)!=='home' && !p.home.stay && !queue.length);
  if (!element('home-queue').hidden) {
    markup('home-queue', `<div><span class="queue-label">Next</span> <span>${queue.length ? queue.map(id => actions[id].label).join(' → ') : 'Autonomous'}</span></div>
      <div><button type="button" class="link-button" id="stay-home" aria-pressed="${p.home.stay}">${p.home.stay ? 'Stay-home day ✓' : 'Stay home today'}</button>
      ${queue.length ? '<button type="button" class="link-button" id="cancel-next">Cancel next</button><button type="button" class="link-button" id="autopilot">Clear queue</button>' : ''}</div>`);
  }
  element('quick').hidden = watch;
  element('more').hidden = watch;
  if (!watch) {
    const quick: Action[] = [...new Set<Action>([
      ...objectsFor(scene), p.needs.hunger >= 52 ? 'lunch' : 'work', p.needs.energy < 43 ? 'rest' : d.hobby === 'chat' ? 'invite' : d.hobby,
      'call', 'music',
    ])].slice(0, 5);
    markup('quick', quick.map(id => actionButton(p, id)).join(''));
    if ((element('more') as HTMLDetailsElement).open) markup('actions', actionIds.filter(id => id !== 'meet' && id !== 'wake' && (id !== 'event' || p.id === 3)).map(id => actionButton(p, id)).join(''));
    const target = actionFor;
    element('invite-to').hidden = !target;
    if (target) markup('invite-to', `<p>${target === 'invite' ? 'Invite' : 'Call'} whom?</p><div>${people.map((other, i) =>
      i === choice ? '' : `<button class="outline" data-partner="${i}" type="button">${other.name}</button>`).join('')}<button class="link-button" id="cancel-invite" type="button">Cancel</button></div>`);
  } else {
    element('invite-to').hidden = true;
  }
}

function objectsFor(venue: Venue): Action[] {
  switch (venue) {
    case 'home': return day.time >= 1040 ? ['dinner', 'dishes', 'readHome', 'sleep'] : ['breakfast', 'shower', 'coffeeHome', 'remote', 'outfit'];
    case 'cafe': return ['coffee', 'lunch'];
    case 'office': return ['work', 'meeting'];
    case 'street': return ['tram', 'coffee'];
    case 'books': return ['chess', 'read'];
    case 'gallery': return ['art', 'invite'];
  }
}

function personLine(p: Resident) {
  return `${location(p) === 'home' ? 'Home' : venues[location(p)].short} · ${activity(p,day.time)}`;
}

function render() {
  if (drawnMode !== mode) {
    drawnMode = mode;
    element('journal').hidden = mode === 'end';
    element('ending').hidden = mode !== 'end';
    element('opening').hidden = mode !== 'intro';
    element('activities').hidden = mode !== 'day';
    element('feed').hidden = mode !== 'day';
    element('follow').hidden = mode === 'intro';
    app.dataset.mode = mode;
    if (mode === 'end') renderSummary();
  }
  set('clock', timeText(day.time));
  set('weather', day.weather);
  const pause = element<HTMLButtonElement>('pause');
  pause.disabled = mode !== 'day';
  pause.textContent = running ? 'Ⅱ' : '▶';
  pause.setAttribute('aria-label', running ? 'Pause simulation' : 'Resume simulation');
  for (const b of speedButtons) {
    b.disabled = mode !== 'day';
    b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speed));
  }
  if (mode === 'end') return;
  if (mode === 'intro' && saved) element('start').innerHTML = `${saved.time === midnight ? 'Read Wednesday’s summary' : 'Resume Wednesday'} <span>↗</span>`;
  const p = chosen();
  if (follow) scene = location(p);
  set('room-name', sceneName());
  set('district', venues[scene].address);
  set('follow', follow ? `Following ${people[choice]!.name}` : `Follow ${people[choice]!.name}`);
  element('follow').setAttribute('aria-pressed', String(follow));
  element('objects').hidden = mode === 'intro' || watch;
  markup('objects', hotspots(scene, day.time, p.home.inBed));
  for (const [i, b] of portraitButtons.entries()) {
    const other = day.people[i]!;
    b.setAttribute('aria-pressed', String(i === choice));
    const label = b.querySelector('.person-state span')!;
    const where = b.querySelector('.person-state small')!;
    const dot = b.querySelector<HTMLElement>('.person-state i')!;
    label.textContent = mode === 'intro' ? mood(other.needs.mood) : activity(other,day.time);
    where.textContent = mode === 'intro' ? '' : venues[location(other)].short;
    dot.dataset.mood = mood(other.needs.mood);
  }
  for (const b of placeButtons) {
    b.setAttribute('aria-pressed', String(b.dataset.place === scene));
    const count = day.people.filter(p => location(p) === b.dataset.place).length;
    b.querySelector('small')!.textContent = count ? String(count) : '';
  }
  if (!element('city').hidden) {
    markup('city', `<div><h3>Across Warsaw</h3><button type="button" id="close-city" aria-label="Close city overview">×</button></div><ul>${day.people.map(p =>
      `<li><button type="button" data-jump="${location(p)}" data-owner="${p.id}"><i style="--person:${people[p.id].color}"></i><strong>${people[p.id].name}</strong><span>${esc(personLine(p))}</span></button></li>`).join('')}</ul>`);
  }
  if (mode !== 'day') return;
  renderPanel(p);
  const feed = day.events.slice(-4).reverse();
  set('feed-count', `${day.events.length} moments`);
  markup('feed-items', feed.length ? feed.map(e => `<button type="button" data-jump="${e.venue}" ${e.cast[0] !== undefined ? `data-owner="${e.cast[0]}"` : ''}><time>${timeText(e.time)}</time><span><strong>${esc(e.title)}</strong><small>${esc(e.detail)}</small></span></button>`).join('') :
    '<p>The city is only just waking up.</p>');
  const away = day.events.findLast(e => e.venue !== scene && e.weight >= 3 && e.time > seenNotice && day.time - e.time <= 34);
  currentNotice = away;
  element('notice').hidden = !away;
  if (away) markup('notice', `<i>Meanwhile…</i><span>${esc(away.title)}</span><b aria-hidden="true">↗</b>`);
}

function narrative() {
  const shared = day.events.findLast(e => e.weight >= 4 && e.cast.length > 1);
  const own = day.events.findLast(e => e.weight >= 5 && e.cast.length === 1 && !shared?.cast.includes(e.cast[0]!));
  return [shared?.detail ?? day.events.findLast(e => e.weight >= 3)?.detail, own?.detail].filter(Boolean).join(' ') ||
    'The city settles into the quiet after midnight.';
}

const metricList = (p: Resident) => [
  ['Spent', `${p.stats.spent} zł`], ['Coffees', String(p.stats.coffees)], ['Reads', String(p.stats.books)],
  ['Chess', String(p.stats.chess)], ['Working', `${p.stats.work}m`], ['Together', `${p.stats.company}m`],
];

function renderSummary() {
  set('story', narrative());
  markup('recap', day.people.map(p => {
    const d = people[p.id];
    const moment = highlight(day, p.id);
    return `<article style="--person:${d.color}"><div class="recap-person"><canvas data-portrait="${p.id}" width="112" height="112" aria-hidden="true"></canvas><div><h2>${d.name}</h2><p>${d.role}</p></div></div>
      <h3>${moment ? esc(moment.title) : 'A quiet day'}</h3><p>${moment ? esc(moment.detail) : 'A day of familiar routines.'}</p>
      <ul><li class="${p.work >= d.target ? 'complete' : ''}">${d.ambition}</li><li class="${p.goal ? 'complete' : ''}">${d.pastime}</li></ul>
      <dl>${metricList(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></article>`;
  }).join(''));
  for (const c of element('recap').querySelectorAll<HTMLCanvasElement>('[data-portrait]')) paintPortrait(c, Number(c.dataset.portrait));
  const connections = friendships(day);
  const encounters = day.events.filter(e => ['A chance encounter', 'Between trams', 'An unexpected chess opponent', 'They make it after all'].includes(e.title));
  markup('encounters', `<section><h2>Across the city</h2>${encounters.length ? encounters.slice(-4).map(e => `<p><time>${timeText(e.time)}</time> ${esc(e.detail)}</p>`).join('') : '<p>No chance encounters made the journal today.</p>'}</section>
  <section><h2>Connections</h2>${connections.length ? connections.map(t => `<p><strong>${t.names}</strong> · ${t.newer ? 'New friendship' : 'Closer friends'} <span class="gain">+${t.gain}</span></p>`).join('') : '<p>Everyone kept more or less to themselves.</p>'}</section>`);
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, line: number, max = 4) {
  const lines: string[] = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const next = row ? row + ' ' + word : word;
    if (row && c.measureText(next).width > w) {
      lines.push(row);
      row = word;
    } else row = next;
  }
  if (row) lines.push(row);
  lines.slice(0, max).forEach((value, i) => c.fillText(value + (i === max - 1 && lines.length > max ? '…' : ''), x, y + i * line));
}

async function exportSummary() {
  const button = element<HTMLButtonElement>('export');
  button.disabled = true;
  try {
    const photo = new Image();
    photo.src = artFor('home', 0);
    await photo.decode();
    const card = document.createElement('canvas');
    card.width = 1600; card.height = 1200;
    const c = card.getContext('2d')!;
    c.fillStyle = '#f6f1e7'; c.fillRect(0, 0, 1600, 1200);
    c.drawImage(photo, 0, photo.height * 0.13, photo.width, photo.height * 0.63, 795, 0, 805, 440);
    c.fillStyle = '#233b34'; c.fillRect(0, 0, 795, 440);
    c.fillStyle = '#efc29c'; c.font = '22px system-ui'; c.fillText('WARSAW  /  16 DECEMBER 2026', 65, 77);
    c.fillStyle = '#f9eee2'; c.font = '75px Georgia'; c.fillText('Meanwhile,', 65, 168);
    c.font = 'italic 62px Georgia'; c.fillText('that Wednesday…', 65, 246);
    c.font = '24px system-ui'; wrap(c, narrative(), 68, 308, 650, 34, 3);
    for (const p of day.people) {
      const col = p.id % 2, row = Math.floor(p.id / 2);
      const x = 68 + col * 760, y = 494 + row * 319;
      const d = people[p.id];
      c.fillStyle = '#e0d9c9'; c.fillRect(x, y, 704, 1);
      const portrait = document.createElement('canvas'); portrait.width = portrait.height = 116;
      paintPortrait(portrait, p.id); c.drawImage(portrait, x, y + 22, 79, 79);
      c.fillStyle = '#243b35'; c.font = '44px Georgia'; c.fillText(d.name, x + 101, y + 61);
      c.fillStyle = '#65564b'; c.font = '21px system-ui'; c.fillText(d.role, x + 104, y + 91);
      const best = highlight(day, p.id);
      c.fillStyle = d.color; c.font = '27px Georgia'; c.fillText(best?.title ?? 'A quiet day', x, y + 147);
      c.fillStyle = '#243b35'; c.font = '22px system-ui';
      wrap(c, best?.detail ?? 'A day of familiar routines.', x, y + 187, 664, 28, 2);
      c.font = '19px system-ui';
      c.fillText(`Goals ${Number(p.work >= d.target) + Number(p.goal)}/2  ·  ${p.stats.spent} zł spent  ·  ${p.stats.coffees} coffees  ·  ${p.stats.books} reads  ·  ${p.stats.chess} chess`, x, y + 248);
      c.fillText(`${p.stats.work}m working  ·  ${p.stats.company}m together`, x, y + 279);
    }
    c.fillStyle = '#614f45'; c.font = '18px system-ui'; c.fillText('MEANWHILE, ON A WEDNESDAY  ·  ADVENT OF AI SLOP', 68, 1167);
    card.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const file = document.createElement('a');
      file.download = 'meanwhile-that-wednesday.png';
      file.href = url; file.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    }, 'image/png');
  } finally { button.disabled = false; }
}

app.addEventListener('click', event => {
  const b = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  if (b.dataset.person !== undefined) choosePerson(Number(b.dataset.person));
  if (b.dataset.place) go(b.dataset.place as Venue);
  if (b.dataset.speed) { sync(performance.now()); speed = Number(b.dataset.speed) as 1 | 2 | 5; changePlayback(true); save(); }
  if (b.dataset.action) instruct(b.dataset.action as Action);
  if (b.dataset.jump) go(b.dataset.jump as Venue, b.dataset.owner === undefined ? undefined : Number(b.dataset.owner));
  if (b.dataset.partner && actionFor) instruct(actionFor, Number(b.dataset.partner) as 0 | 1 | 2 | 3);
  switch (b.id) {
    case 'start': begin(false); break;
    case 'watch': begin(true); break;
    case 'pause': changePlayback(!running); break;
    case 'spectate': watch = !watch; actionFor = null; render(); break;
    case 'follow': follow = !follow; render(); break;
    case 'map':
    case 'close-city':
      element('city').hidden = !element('city').hidden; element('map').setAttribute('aria-expanded', String(!element('city').hidden)); render(); break;
    case 'notice':
      if (currentNotice) { seenNotice = currentNotice.time; go(currentNotice.venue, currentNotice.cast[0]); } break;
    case 'stay-home': {
      const p=chosen(); p.home.stay=!p.home.stay;
      if(p.home.stay && location(p)!=='home') instruct('rest');
      render(); save(); break;
    }
    case 'cancel-next': chosen().home.queue.shift(); render(); save(); break;
    case 'autopilot': chosen().home.queue=[]; render(); save(); break;
    case 'cancel-invite': actionFor = null; render(); break;
    case 'restart': if (window.confirm('Restart Wednesday from 06:30 with the same seed?')) fresh(day.seed); break;
    case 'same': fresh(day.seed); break;
    case 'another': fresh(crypto.getRandomValues(new Uint32Array(1))[0]!); break;
    case 'export': void exportSummary(); break;
  }
});

element('more').addEventListener('toggle', render);
document.addEventListener('visibilitychange', () => { if (document.hidden && running) changePlayback(false); last = performance.now(); });
window.addEventListener('pagehide', () => { sync(performance.now()); save(); });
document.addEventListener('keydown', e => {
  if (e.target instanceof HTMLButtonElement || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.code === 'Space' && mode === 'day') { e.preventDefault(); changePlayback(!running); }
  if (/^[1-4]$/.test(e.key) && mode !== 'end') choosePerson(Number(e.key) - 1);
});
function loop(now: number) {
  const before = day.time;
  if (!document.hidden) {
    sync(now);
    if (day.time !== before) render();
    if (mode !== 'end') stage.draw(day, scene, choice, now, day.time + carry, running);
  }
  requestAnimationFrame(loop);
}
render();
requestAnimationFrame(loop);
