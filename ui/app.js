'use strict';
const api = window.headquarters;
const $ = (s, el = document) => el.querySelector(s);
const state = { games: [], stores: {}, page: 'home', q: '', sort: 'name', scanning: false, panel: null, hasSteamKey: false, app: {}, days: {}, folders: [], gameCheck: { at: 0, checking: false, failed: [] } };
let ui = loadLook(null);
const undo = [];

// ---------- helpers ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover(); // top layer, so it also shows above an open dialog
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover(), Math.max(3000, msg.length * 60));
}
async function call(name, ...args) {
  const r = await api[name](...args);
  if (r.error) { toast(r.error); return undefined; }
  if (r.value?.games) take(r.value);
  return r.value ?? null;
}
function take(s) { state.games = s.games; state.stores = s.stores; state.hasSteamKey = s.hasSteamKey; state.app = s.app || {}; state.days = s.days || {}; state.folders = s.folders || []; state.gameCheck = s.gameCheck || state.gameCheck; render(); }
let saveTimer;
function saveUi() { clearTimeout(saveTimer); saveTimer = setTimeout(flushUi, 300); }
function flushUi() { clearTimeout(saveTimer); saveTimer = null; api.saveUi(ui); }
addEventListener('pagehide', () => { if (saveTimer) flushUi(); });

const HUES = [['#8c2f39', '#c65b4a'], ['#1f5673', '#5fa3b8'], ['#d9a441', '#b0552f'], ['#3b4a7a', '#8b86c9'], ['#4e6e3a', '#a3b565'], ['#e4ddcb', '#b9a98a'],
  ['#6a3d6f', '#c57ba3'], ['#22262f', '#59647a'], ['#c8603c', '#efb07b'], ['#2d7a6d', '#8fcbb0'], ['#b8c4cf', '#6f8ba3'], ['#7a4b2a', '#d19a5b']];
function skin(g) {
  const n = hashOf(g.originalName || g.name), [c1, c2] = HUES[n % HUES.length];
  return { '--c1': c1, '--c2': c2, '--ink': inkOn(c1), '--store': `var(--store-${g.store})`, p: (n >>> 8) % 5 };
}
function ago(ms) {
  if (!ms) return 'Never played';
  const d = Math.floor((Date.now() - ms) / 864e5);
  if (d < 1) return 'Today';
  if (d < 2) return 'Yesterday';
  if (d < 30) return `${d} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}
const hours = (m) => (!m ? '' : m < 60 ? `${m} min` : `${Math.round(m / 60).toLocaleString()} h`);

// ---------- choosing games ----------
const SOURCES = { all: 'All games', installed: 'Installed', updates: 'Updates', uninstalled: 'Not installed', recent: 'Recently played', mostplayed: 'Most played', favorites: 'Favorites', hidden: 'Hidden' };
const NONE = 'No genre';
/** Genres in the library, fullest first, with the games that have none at the end. */
function genres() {
  const n = new Map();
  for (const g of state.games) if (!g.hidden) for (const x of g.genres?.length ? g.genres : [NONE]) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || b[1] - a[1] || a[0].localeCompare(b[0]));
}
const inGenre = (g, x) => (x === NONE ? !g.genres?.length : !!g.genres?.includes(x));
const pageTitle = (page) => (isShop(page) ? `${SHOPS[page]} item shop` : sourceNames()[page] || (page === 'home' ? 'Home' : page.split(':').slice(1).join(':') || 'Games')).replace(/^(Folder|Genre): /, '');
function sourceNames() {
  const o = { ...SOURCES };
  for (const s in STORES) o[`store:${s}`] = STORES[s];
  for (const t of state.folders) o[`tag:${t}`] = `Folder: ${t}`;
  for (const [x] of genres()) o[`genre:${x}`] = `Genre: ${x}`;
  return o;
}
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
const SORTS = { name: byName, recent: (a, b) => b.lastPlayed - a.lastPlayed || byName(a, b), played: (a, b) => (b.playMinutes || 0) - (a.playMinutes || 0) || byName(a, b), store: (a, b) => a.store.localeCompare(b.store) || byName(a, b), genre: (a, b) => !a.genres?.length - !b.genres?.length || (a.genres?.[0] || '').localeCompare(b.genres?.[0] || '') || byName(a, b) };
function pickGames(src) {
  if (src === 'hidden') return state.games.filter((g) => g.hidden).sort(byName);
  const v = state.games.filter((g) => !g.hidden);
  const [kind, ...rest] = src.split(':'), arg = rest.join(':');
  if (kind === 'recent') return v.filter((g) => g.lastPlayed).sort(SORTS.recent);
  if (kind === 'mostplayed') return v.filter((g) => g.playMinutes).sort(SORTS.played);
  const test = { installed: (g) => g.installed, updates: (g) => g.update, uninstalled: (g) => !g.installed, favorites: (g) => g.fav, store: (g) => g.store === arg, tag: (g) => (g.tags || []).includes(arg), genre: (g) => inGenre(g, arg) }[kind] || (() => true);
  return v.filter(test).sort(SORTS[state.sort]);
}

// ---------- drawing games ----------
function cover(g) {
  const { p, ...style } = skin(g), box = h('span', { class: 'cover', style }, h('span', { class: 'art', 'data-p': String(p), 'aria-hidden': 'true' }, h('b', {}, g.name)));
  if (g.cover) box.append(h('img', { src: g.cover, alt: '', loading: 'lazy', onload: (e) => e.target.classList.add('ok'), onerror: (e) => e.target.remove() }));
  if (g.update) box.append(h('span', { class: 'has-update' }, icon('updates'), h('span', {}, 'Update')));
  return box;
}
function item(cls, g, ...kids) {
  const { p, ...style } = skin(g);
  return h('button', { class: `${cls}${g.installed ? '' : ' off'} nav-item`, type: 'button', style, draggable: true, ondragstart: (e) => { e.dataTransfer.setData('text/game', g.id); e.dataTransfer.effectAllowed = 'copy'; }, 'data-id': g.id, 'data-store': g.store,
    'aria-label': `${g.name}, ${STORES[g.store]}${g.installed ? '' : ', not installed'}${g.update ? ', update available' : ''}`, title: g.name,
    onclick: () => (ui.theme.click === 'play' ? start(g) : openDetails(g.id)), oncontextmenu: (e) => { e.preventDefault(); openDetails(g.id); } }, ...kids);
}
const VIEWS = {
  covers: (list) => h('div', { class: 'covers' }, list.map(card)),
  row: (list) => h('div', { class: 'row' }, list.map(card)),
  mosaic: (list) => h('div', { class: 'mosaic' }, list.map((g) => item('tile', g, cover(g), h('span', { class: 'name' }, g.name)))),
  chart: (list) => {
    const most = Math.max(...list.map((g) => g.playMinutes || 0), 1);
    return h('div', { class: 'chart' }, list.map((g) => item('meter', g, cover(g), h('span', { class: 'name' }, g.name), h('span', { class: 'hrs' }, hours(g.playMinutes) || 'No hours yet'), h('span', { class: 'track' }, h('i', { style: { width: `${(g.playMinutes || 0) / most * 100}%` } })))));
  },
  stats, days: daysChart, stores: storeBars,
  list: (list) => h('div', { class: 'list' }, list.map((g) => item('line', g, cover(g), h('span', { class: 'who' }, h('span', { class: 'name' }, g.name), h('span', { class: 's' }, icon(g.store), STORES[g.store])), h('span', { class: 'when muted' }, ago(g.lastPlayed)), h('span', { class: 'num' }, g.playing ? 'Playing now' : g.installed ? hours(g.playMinutes) : 'Not installed')))),
};
const timeNote = (g) => (g.playing ? 'Playing now' : state.sort === 'played' ? hours(g.playMinutes) || 'No hours yet' : null);
const card = (g) => item('card', g, cover(g), h('span', { class: 'name' }, g.name), timeNote(g) && h('span', { class: 'muted time' }, timeNote(g)), h('span', { class: 'mark' }, STORES[g.store]));
const playLabel = (g) => (g.installed ? 'Play' : g.canInstall ? 'Install' : 'Play');

/** Totals for a group of games. */
function stats(list) {
  const month = Date.now() - 28 * 864e5, mins = list.reduce((n, g) => n + (g.playMinutes || 0), 0), week = lastDays(7).reduce((n, d) => n + d.min, 0);
  const box = (pic, label, n, note) => h('div', { class: 'stat' }, h('span', { class: 'muted' }, icon(pic), label), h('b', {}, n.toLocaleString()), note && h('em', {}, note));
  return h('div', { class: 'stats' },
    box('all', 'Games', list.length, `${list.filter((g) => g.installed).length} installed`),
    box('clock', 'Hours played', Math.round(mins / 60), week ? `+${hours(week)} this week` : null),
    box('calendar', 'Played lately', list.filter((g) => g.lastPlayed > month).length, 'last 28 days'),
    box('favorites', 'Favorites', list.filter((g) => g.fav).length));
}
/** The last n days, oldest first; `back` skips that many days before today. */
function lastDays(n, back = 0) {
  const out = [], p = (x) => String(x).padStart(2, '0');
  for (let i = n - 1 + back; i >= back; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); out.push({ d, min: state.days[`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`] || 0 }); }
  return out;
}
/** Hours per day over four weeks, with the four weeks before as a dotted line once there are any. */
function daysChart() {
  const now = lastDays(28), before = lastDays(28, 28), some = now.some((d) => d.min), old = before.some((d) => d.min);
  const most = Math.max(...now.map((d) => d.min), ...before.map((d) => d.min)) / 60;
  const step = [0.5, 1, 2, 3, 4, 6, 8].find((x) => x * 3 >= most) || 8, top = step * 3, X = (i) => i / 27 * 1000, Y = (min) => 200 - min / 60 / top * 200;
  // Curve through every point without dipping below zero between them.
  const line = (list) => list.map((d, i) => { if (!i) return `M0 ${Y(d.min).toFixed(1)}`; const m = (X(i - 1) + X(i)) / 2; return `C${m.toFixed(1)} ${Y(list[i - 1].min).toFixed(1)} ${m.toFixed(1)} ${Y(d.min).toFixed(1)} ${X(i).toFixed(1)} ${Y(d.min).toFixed(1)}`; }).join('');
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), day = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  svg.setAttribute('viewBox', '0 0 1000 200'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const draw = (cls, d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); p.setAttribute('d', d); svg.append(p); };
  draw('fill', `${line(now)}V200H0Z`); if (old) draw('old', line(before)); draw('now', line(now));
  const dot = h('i', { class: 'dot' }), say = h('span', { class: 'say' }), total = now.reduce((n, d) => n + d.min, 0);
  const point = (i) => { dot.style.left = `${i / 27 * 100}%`; dot.style.top = `${Y(now[i].min) / 2}%`; };
  const rest = () => { point(27); say.textContent = some ? `${hours(total)} in 28 days` : ''; };
  const plot = h('div', { class: 'plot', onpointermove: (e) => { const r = plot.getBoundingClientRect(), i = clamp(Math.round((e.clientX - r.left) / r.width * 27), [0, 27]); point(i); say.textContent = `${day(now[i].d)}: ${hours(now[i].min) || 'nothing played'}`; }, onpointerleave: rest }, svg, dot);
  rest();
  return h('div', { class: 'days', role: 'img', 'aria-label': some ? `${hours(total)} played in the last 28 days` : 'No hours recorded yet' },
    h('div', { class: 'legend muted' }, say, h('span', { class: 'k' }, 'Last 28 days'), old ? h('span', { class: 'k dotted' }, 'The 28 before') : null),
    h('div', { class: 'ys muted' }, [3, 2, 1, 0].map((n) => h('span', {}, `${n * step} h`))), plot,
    h('div', { class: 'xs muted' }, [0, 9, 18, 27].map((i) => h('span', {}, i === 27 ? 'Today' : day(now[i].d)))),
    some ? null : h('p', { class: 'note' }, 'Headquarters has started keeping track. Days fill in as you play.'));
}
function storeBars(list) {
  const rows = Object.keys(STORES).map((s) => { const mine = list.filter((g) => g.store === s); return { s, n: mine.length, m: mine.reduce((a, g) => a + (g.playMinutes || 0), 0) }; }).filter((r) => r.n);
  const byHours = rows.some((r) => r.m), val = (r) => (byHours ? r.m : r.n), all = rows.reduce((n, r) => n + val(r), 0);
  return h('div', { class: 'bars' }, rows.sort((a, b) => val(b) - val(a)).slice(0, 6).map((r) => h('div', {}, h('span', {}, icon(r.s), STORES[r.s]), h('span', { class: 'num' }, byHours ? hours(r.m) || 'No hours yet' : `${r.n} ${r.n === 1 ? 'game' : 'games'}`), h('span', { class: 'track' }, h('i', { style: { width: `${val(r) / all * 100}%` } })))));
}
/** A game shown large: name, when it was last played, and what to do with it. */
function about(g, title) {
  return h('div', { class: 'about' }, title && h('p', { class: 'muted' }, title), h('h2', {}, g.name),
    h('p', { class: 'muted' }, `${STORES[g.store]}. ${g.lastPlayed ? `Last played ${ago(g.lastPlayed).replace(/^(Today|Yesterday)/, (x) => x.toLowerCase())}` : 'Not played yet'}${g.playMinutes ? `, ${hours(g.playMinutes)} in total` : ''}.`),
    h('div', { class: 'acts' },
      h('button', { class: 'btn main nav-item', type: 'button', onclick: () => start(g) }, playLabel(g)),
      h('button', { class: 'btn nav-item', type: 'button', onclick: () => openDetails(g.id) }, 'Details')));
}
const wash = (g) => h('div', { class: 'wash', 'aria-hidden': 'true' }, cover(g));
const staged = {}; // which game each stage is showing, kept while the page redraws
function stage(list, s) {
  const key = `${s.source}|${s.title}`, view = h('div', { class: 'show' });
  let armed = false;
  const show = (g) => {
    staged[key] = g.id;
    view.replaceChildren(wash(g), about(g, s.title), cover(g));
    for (const b of strip.children) b.classList.toggle('on', b.dataset.id === g.id);
  };
  const strip = h('div', { class: 'row strip' }, list.map((g) => {
    const b = item('chip', g, cover(g));
    b.onfocus = () => { if (staged[key] !== g.id) show(g); };
    // The first mouse click brings a game up; the next one, or Enter / A on a controller, opens it.
    b.onpointerdown = () => { armed = staged[key] === g.id; };
    b.addEventListener('click', (e) => { if (e.detail && !armed) { e.stopImmediatePropagation(); b.focus(); show(g); } }, true);
    return b;
  }));
  show(list.find((g) => g.id === staged[key]) || list[0]);
  return h('div', { class: 'stage' }, view, list.length > 1 ? strip : null);
}

function section(s, home) {
  let list = pickGames(s.source);
  // Before anything has been played, the big views show what's installed.
  if (!list.length && home && s.source === 'recent' && ['stage', 'spotlight', 'mosaic'].includes(s.view)) { list = pickGames('installed'); s = { ...s, title: 'Installed' }; }
  const total = list.length, half = s.size === 'half' ? ' half' : '';
  if (s.view === 'stage' && total) return h('section', { class: `section${half}`, 'data-source': s.source, 'aria-label': s.title }, stage(s.limit ? list.slice(0, s.limit) : list.slice(0, 60), s));
  if (s.view === 'spotlight') {
    const g = list[0];
    if (!g) return home ? null : emptyNote(s.source);
    return h('section', { class: `section spot${half}`, 'data-source': s.source, style: { '--store': `var(--store-${g.store})` } }, wash(g), cover(g), about(g, s.title));
  }
  if (s.limit) list = list.slice(0, s.limit);
  if (!list.length && home) return null;
  const boxed = ['list', 'chart', 'days', 'stores'].includes(s.view) ? ' boxed' : '';
  return h('section', { class: `section v-${s.view}${boxed}${half}`, 'data-source': s.source, 'aria-label': s.title },
    s.view === 'stats' || !home ? null : h('header', {}, h('h2', {}, s.title), ['days', 'stores'].includes(s.view) ? null : h('span', { class: 'count' }, String(total))),
    list.length ? (VIEWS[s.view] || VIEWS.covers)(list) : emptyNote(s.source));
}
function emptyNote(src) {
  const say = { favorites: 'No favorites yet. Open a game and choose Add to favorites.', recent: 'Games you play will show up here.', hidden: 'You haven’t hidden any games.', updates: 'No updates found.' }[src] || 'No games here yet.';
  return h('p', { class: 'empty' }, say);
}

// ---------- page ----------
function render() { renderNav(); renderMain(); if (state.panel === 'stores' && !document.activeElement?.closest('#panel input')) renderPanel(); }

const brand = () => h('div', { class: 'brand' }, h('span', { class: 'tile-logo' }, drawing(LOGO, 'logo')), h('span', { class: 'id', role: 'img', 'aria-label': 'Headquarters' }, drawing(WORD, 'word')),
  h('small', {}, state.scanning ? 'Scanning…' : `${state.games.filter((g) => g.installed && !g.hidden).length} games installed`));
const pageIcon = (page) => (isShop(page) ? 'shop' : page.startsWith('store:') ? page.slice(6) : page.startsWith('tag:') ? 'tag' : page.startsWith('genre:') ? `g-${page.slice(6)}` : page);
const closed = new Set(JSON.parse(localStorage.getItem('closed') || '[]')); // menu groups folded away
function renderNav() {
  const group = (name, links, extra) => {
    const shut = closed.has(name) && ui.theme.nav !== 'top';
    return [h('div', { class: 'group' }, h('button', { type: 'button', class: 'fold nav-item', 'aria-expanded': String(!shut), onclick: () => { if (!closed.delete(name)) closed.add(name); localStorage.setItem('closed', JSON.stringify([...closed])); renderNav(); } }, h('span', {}, name), icon('chevron')), extra), shut ? null : links];
  };
  // Folders also take games dropped on them.
  const drop = (name) => ({
    ondragover: (e) => { if (!e.dataTransfer.types.includes('text/game')) return; e.preventDefault(); e.currentTarget.classList.add('over'); },
    ondragleave: (e) => e.currentTarget.classList.remove('over'),
    ondrop: async (e) => {
      e.preventDefault(); e.currentTarget.classList.remove('over');
      const g = state.games.find((x) => x.id === e.dataTransfer.getData('text/game')); if (!g) return;
      if (name === null) return editFolder(null, [g.id]);
      if (g.tags?.includes(name)) return toast(`${g.name} is already in ${name}.`);
      if (await call('update', g.id, { tags: [...(g.tags || []), name] })) toast(`Added ${g.name} to ${name}.`);
    },
    ...(name === null ? {} : { oncontextmenu: (e) => { e.preventDefault(); editFolder(name); } }),
  });
  const link = (page, label, n, more = {}) => h('button', { type: 'button', class: 'nav-item', ...more, 'aria-current': state.page === page && (!state.q || isShop(page)) ? 'page' : null, onclick: () => go(page) }, icon(pageIcon(page)), h('span', {}, label), n === undefined ? null : h('span', { class: 'n' }, String(n)));
  const v = state.games.filter((g) => !g.hidden), n = (f) => v.filter(f).length, t = ui.theme;
  const scroll = $('#nav .links')?.scrollTop || 0;
  $('#nav').replaceChildren(
    brand(),
    h('div', { class: 'links' }, link('home', 'Home'), link('all', 'All games', v.length), link('installed', 'Installed', n((g) => g.installed)), v.some((g) => g.installed && g.store !== 'manual') ? link('updates', 'Updates', n((g) => g.update)) : null, link('favorites', 'Favorites', n((g) => g.fav)),
      state.games.some((g) => g.hidden) ? link('hidden', 'Hidden', state.games.filter((g) => g.hidden).length) : null,
      group('Item shops', Object.entries(SHOPS).map(([page, name]) => link(page, name))),
      v.length ? [group('Folders', state.folders.length ? state.folders.map((x) => link(`tag:${x}`, x, n((g) => (g.tags || []).includes(x)), drop(x))) : h('button', { type: 'button', class: 'nav-item soft', onclick: () => editFolder(), ...drop(null) }, icon('tag'), h('span', {}, 'New folder')),
        h('button', { type: 'button', class: 'plus nav-item', title: 'New folder', 'aria-label': 'New folder', onclick: () => editFolder(), ...drop(null) }, icon('add'))),
      group('Genres', genres().map(([x, count]) => link(`genre:${x}`, x, count))),
      group('Stores', Object.keys(STORES).filter((s) => v.some((g) => g.store === s)).map((s) => link(`store:${s}`, STORES[s], n((g) => g.store === s))))] : null),
    h('div', { class: 'tools' },
      state.app.state === 'ready' ? h('button', { type: 'button', class: 'nav-item update', onclick: () => call('installUpdate') }, icon('rescan'), h('span', {}, 'Restart to update')) : null,
      h('button', { type: 'button', class: 'nav-item', onclick: () => openPanel('stores') }, icon('stores'), h('span', {}, 'Manage stores')),
      h('button', { type: 'button', class: 'nav-item me', 'aria-label': `Customize. Theme: ${t.name}`, onclick: () => openPanel('customize') },
        h('i', { style: { background: t.bgImage && !isVideo(t.bgImage) ? `url("${t.bgImage}") center/cover` : t.scene === 'none' ? t.colors.accent : `${sceneImage(t)} center/cover` } }), h('span', {}, h('b', {}, 'Customize'), h('small', {}, t.name)), icon('gear'))));
  $('#nav .links').scrollTop = scroll;
}
function go(page) { state.page = page; state.q = ''; render(); $('#main').scrollTop = 0; if (isShop(page)) loadShop(); }

function renderMain() {
  const main = $('#main'), t = ui.theme, top = main.scrollTop;
  const rows = [...main.querySelectorAll('.row')].map((r) => r.scrollLeft);
  const focus = document.activeElement?.dataset?.id, typing = document.activeElement?.id === 'search', caret = typing && $('#search').selectionStart;
  const hiddenNav = t.nav === 'hidden';
  const inShop = isShop(state.page), q = inShop ? '' : state.q.trim(), title = q ? 'Search' : pageTitle(state.page), folder = !q && state.page.startsWith('tag:') ? state.page.slice(4) : null;
  const tool = (name, label, fn, p = {}) => h('button', { class: 'btn square nav-item', type: 'button', title: label, 'aria-label': label, onclick: fn, ...p }, icon(name));
  const bar = h('div', { class: 'bar' }, hiddenNav ? brand() : h('div', { class: 'here' }, icon(q ? 'search' : pageIcon(state.page)), h('h1', {}, title), state.page === 'home' || q ? null : h('span', { class: 'count' }, inShop ? (shop.data ? String(shopCount()) : '') : String(pickGames(state.page).length)),
      folder ? tool('edit', 'Edit folder', () => editFolder(folder)) : null),
    hiddenNav || t.nav === 'top' ? h('select', { class: 'nav-item', 'aria-label': 'Go to', onchange: (e) => { if (e.target.value === '+') { e.target.value = state.page; editFolder(); } else if (e.target.value === '*') editFolder(folder); else go(e.target.value); } },
      [['home', 'Home'], ...Object.entries(sourceNames()).filter(([k]) => !['uninstalled', 'recent', 'mostplayed'].includes(k)), ...Object.entries(SHOPS).map(([k, l]) => [k, `Item shop: ${l}`]), ['+', 'New folder…'], ...(folder ? [['*', `Edit ${folder}…`]] : [])].map(([k, l]) => h('option', { value: k, selected: k === state.page }, l))) : null,
    h('label', { class: 'find' }, icon('search'), h('input', { id: 'search', type: 'search', class: 'nav-item', placeholder: inShop ? 'Search the shop' : `Search ${state.games.length} games`, 'aria-label': inShop ? 'Search the shop' : 'Search games', value: state.q, oninput: (e) => { state.q = e.target.value; renderNav(); renderMain(); } })),
    inShop ? h('select', { class: 'nav-item', 'aria-label': 'Kind of item', onchange: (e) => { shop.kind = e.target.value; renderMain(); main.scrollTop = 0; } }, h('option', { value: '' }, 'All items'), (shop.data ? kindsIn(shop.data) : []).map(([k, n]) => h('option', { value: k, selected: k === shop.kind }, `${k} (${n})`)))
    : h('select', { class: 'nav-item', 'aria-label': 'Sort games', onchange: (e) => { state.sort = e.target.value; renderMain(); } },
      Object.entries({ name: 'Name', recent: 'Last played', played: 'Time played', genre: 'Genre', store: 'Store' }).map(([k, l]) => h('option', { value: k, selected: state.sort === k }, l))),
    inShop ? tool('rescan', shop.loading ? 'Loading…' : 'Refresh', () => loadShop(true), { disabled: shop.loading, 'data-busy': shop.loading }) : tool('rescan', state.scanning ? 'Scanning…' : 'Rescan', rescan, { disabled: state.scanning, 'data-busy': state.scanning }),
    hiddenNav ? [tool('stores', 'Stores', () => openPanel('stores')), tool('gear', 'Customize', () => openPanel('customize'))] : null,
    inShop ? null : h('button', { class: 'btn main nav-item', type: 'button', title: 'Add a game', 'aria-label': 'Add a game', onclick: addGame }, icon('add'), 'Add a game'));

  let body;
  const libView = t.sections.map((s) => s.view).reverse().find((v) => v === 'covers' || v === 'list') || 'covers';
  if (inShop) body = [shopBody()];
  else if (state.q.trim()) {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = state.games.filter((g) => !g.hidden && words.every((w) => `${g.name} ${STORES[g.store]} ${(g.tags || []).join(' ')} ${(g.genres || []).join(' ')}`.toLowerCase().includes(w))).sort(SORTS[state.sort]);
    body = [h('section', { class: 'section' }, h('header', {}, h('h2', {}, 'Results'), h('span', { class: 'count' }, String(hits.length))), hits.length ? VIEWS[libView](hits) : h('p', { class: 'empty' }, `Nothing matches “${state.q}”. Check the spelling, or look in Hidden.`))];
  } else if (!state.games.length) {
    body = [h('div', { class: 'empty' }, h('h2', { style: { color: 'var(--text)' } }, state.scanning ? 'Looking for your games' : 'No games found yet'),
      h('p', {}, state.scanning ? 'Checking Steam, Epic, Xbox, GOG, Ubisoft, EA and Battle.net on this PC.' : 'Headquarters found no installed games. Open Stores to see what it checked, or add a game file yourself.'),
      state.scanning ? null : [h('button', { class: 'btn', type: 'button', onclick: () => openPanel('stores') }, 'Open Stores'), h('button', { class: 'btn', type: 'button', onclick: addGame }, 'Add a game')])];
  } else if (state.page === 'home') {
    body = t.sections.map((s) => section(s, true)).filter(Boolean);
    if (body.length) body = [h('div', { class: 'home' }, body)];
    else body = [h('div', { class: 'empty' }, 'Your home page has nothing to show. Add or change sections in Customize.', h('div', {}, h('button', { class: 'btn', type: 'button', onclick: () => openPanel('customize') }, 'Customize')))];
  } else if (folder && !pickGames(state.page).length) {
    body = [h('div', { class: 'empty' }, h('h2', { style: { color: 'var(--text)' } }, 'This folder is empty'), h('p', {}, 'Choose games here, or drag them onto the folder in the menu.'), h('button', { class: 'btn', type: 'button', onclick: () => editFolder(folder) }, 'Choose games'))];
  } else if (state.sort === 'genre' && !state.page.startsWith('genre:') && pickGames(state.page).length) {
    // Sorted by genre: one block per genre, each game under its main one.
    const by = new Map();
    for (const g of pickGames(state.page)) { const x = g.genres?.[0] || NONE; by.set(x, [...(by.get(x) || []), g]); }
    body = [...by].map(([x, list]) => h('section', { class: `section v-${libView}${libView === 'list' ? ' boxed' : ''}`, 'aria-label': x }, h('header', {}, icon(`g-${x}`), h('h2', {}, x), h('span', { class: 'count' }, String(list.length))), VIEWS[libView](list)));
  } else if (state.page === 'updates') body = [updatesPage()];
  else body = [section({ title, source: state.page, view: libView, limit: 0 })];

  main.replaceChildren(bar, ...body);
  dressAll();
  main.scrollTop = top;
  main.querySelectorAll('.row').forEach((r, i) => { r.scrollLeft = rows[i] || 0; });
  if (typing) { const s = $('#search'); s.focus(); s.setSelectionRange(caret, caret); }
  else if (focus) main.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

// ---------- actions ----------
async function rescan() {
  if (state.scanning) return;
  state.scanning = true; render();
  await call('scan');
  state.scanning = false; render();
}
async function addGame() { const r = await call('addManual'); if (r?.added) { toast('Game added.'); openDetails(r.added); } }
async function start(g) {
  const cmd = playLabel(g) === 'Install' ? 'install' : 'play';
  const r = await call(cmd, g.id);
  if (r !== undefined) toast(cmd === 'play' ? `Starting ${g.name}` : `Opening ${STORES[g.store]} to install ${g.name}`);
}
/** Shrink a picked image so themes and covers stay small. */
function pickImage(maxSide) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept: 'image/*' });
    inp.onchange = async () => {
      try {
        const bmp = await createImageBitmap(inp.files[0]);
        const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
        const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.86));
      } catch { toast('That image could not be read. Try a JPG or PNG.'); resolve(null); }
    };
    inp.click();
  });
}

// ---------- game details ----------
/** Makes a folder, or changes the name and games of one. */
function editFolder(was = null, picked = []) {
  const d = $('#details'), all = state.games.filter((g) => !g.hidden).sort(byName);
  const inside = new Set([...picked, ...(was ? all.filter((g) => g.tags?.includes(was)).map((g) => g.id) : [])]);
  const count = h('span', { class: 'muted' }), tell = () => { count.textContent = `${inside.size} ${inside.size === 1 ? 'game' : 'games'}`; };
  const list = h('div', { class: 'picks' }, [...all].sort((a, b) => inside.has(b.id) - inside.has(a.id) || byName(a, b)).map((g) => h('label', { 'data-name': g.name.toLowerCase() },
    h('input', { type: 'checkbox', checked: inside.has(g.id), onchange: (e) => { inside[e.target.checked ? 'add' : 'delete'](g.id); tell(); } }), cover(g), h('span', { class: 'name' }, g.name), h('span', { class: 'muted' }, STORES[g.store]))));
  const name = h('input', { class: 'field', name: 'name', value: was || '', placeholder: 'Folder name', 'aria-label': 'Folder name', maxLength: 40, required: true });
  const save = async (e) => {
    e.preventDefault();
    const r = await call('saveFolder', { was, name: name.value, ids: [...inside], among: all.map((g) => g.id) }); if (!r) return;
    if (was && was !== r.folder) { for (const t of [ui.theme, ...ui.saved]) for (const s of t.sections || []) if (s.source === `tag:${was}`) s.source = `tag:${r.folder}`; saveUi(); }
    d.close(); go(`tag:${r.folder}`);
  };
  const remove = async () => { if (await call('removeFolder', was)) { d.close(); if (state.page === `tag:${was}`) go('home'); toast(`Deleted the folder ${was}. Its games are still in your library.`); } };
  tell();
  d.replaceChildren(h('form', { class: 'folder', onsubmit: save }, h('h2', {}, was ? 'Edit folder' : 'New folder'), name,
    h('div', { class: 'opt' }, h('input', { class: 'field', type: 'search', placeholder: 'Find a game', 'aria-label': 'Find a game', onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); }, oninput: (e) => { const q = e.target.value.trim().toLowerCase(); for (const l of list.children) l.hidden = !l.dataset.name.includes(q); } }), count), list,
    h('div', { class: 'btns' }, h('button', { class: 'btn main' }, was ? 'Save' : 'Create folder'), h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Cancel'), was ? h('button', { class: 'btn del', type: 'button', onclick: remove }, 'Delete folder') : null)));
  if (!d.open) d.showModal();
  name.focus();
}
function openDetails(id) {
  const g = state.games.find((x) => x.id === id);
  if (!g) return;
  const d = $('#details'), upd = async (p) => { if (await call('update', id, p) !== undefined) openDetails(id); };
  const act = (label, fn, cls = '') => h('button', { type: 'button', class: `btn nav-item ${cls}`, onclick: fn }, label);
  const again = async (name, ...a) => { if (await call(name, ...a)) openDetails(id); };
  const save = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    upd({ name: f.get('name') === g.originalName ? '' : f.get('name'), tags: [...f.getAll('tag'), ...f.get('newtag').split(',')].map((x) => x.trim()).filter(Boolean),
      ...(f.get('genres').trim() === (g.genres || []).join(', ') ? {} : { genres: f.get('genres').split(',') }), ...(f.has('base') ? { baseHours: f.get('base') } : {}) }).then(() => toast('Saved.'));
  };
  d.replaceChildren(h('div', { class: 'det', style: { '--store': `var(--store-${g.store})` } },
    h('div', {}, cover(g), h('div', { class: 'btns', style: { 'margin-top': '.8rem' } },
      act('Change cover', async () => { const img = await pickImage(900); if (img) again('setCover', id, img); }),
      g.coverV ? act('Reset', () => again('setCover', id, null)) : null)),
    h('div', {}, h('h2', {}, g.name), h('button', { type: 'button', class: 'btn main nav-item big-play', onclick: () => { d.close(); start(g); } }, playLabel(g) === 'Install' ? icon('installed') : h('span', { class: 'play-mark' }, icon('play')), playLabel(g)),
      g.update ? h('div', { class: 'update-note' }, icon('updates'), h('p', {}, h('b', {}, 'Update available'), h('small', { class: 'muted' }, updateNote(g))), act(`Update in ${UPDATER[g.store]}`, () => updateIn(g))) : null,
      h('p', { class: 'muted' }, [STORES[g.store], g.lastPlayed ? `last played ${ago(g.lastPlayed).replace(/^(Today|Yesterday)/, (x) => x.toLowerCase())}` : 'not played yet', g.playMinutes ? `${hours(g.playMinutes)} played` : ''].filter(Boolean).join(', ')),
      h('div', { class: 'btns' }, act(g.fav ? 'Remove from favorites' : 'Add to favorites', () => upd({ fav: !g.fav })), act(g.hidden ? 'Unhide' : 'Hide', () => upd({ hidden: !g.hidden }))),
      h('form', { onsubmit: save },
        h('label', { class: 'opt' }, 'Name', h('input', { class: 'field', name: 'name', value: g.name })),
        h('label', { class: 'opt' }, 'Genres', h('input', { class: 'field', name: 'genres', value: (g.genres || []).join(', '), placeholder: 'RPG, Adventure', title: 'Separate with commas. The first one is the main genre. Empty the box to look them up again.' })),
        h('div', { class: 'opt', role: 'group', 'aria-label': 'Folders' }, 'Folders', h('div', { class: 'ticks' }, state.folders.map((x) => h('label', {}, h('input', { type: 'checkbox', name: 'tag', value: x, checked: (g.tags || []).includes(x) }), x)), h('input', { class: 'field', name: 'newtag', placeholder: 'New folder', 'aria-label': 'New folder' }))),
        g.store !== 'steam' && g.timedBy !== 'store' ? h('label', { class: 'opt' }, 'Hours before Headquarters', h('input', { class: 'field', name: 'base', type: 'number', min: '0', step: 'any', value: g.baseMinutes ? String(Math.round(g.baseMinutes / 6) / 10) : '', placeholder: '0' })) : null,
        h('div', { class: 'btns' }, h('button', { class: 'btn' }, 'Save'))),
      h('div', { class: 'stack' },
        g.exe ? h('p', { class: 'muted path' }, `Starts with ${g.exe}`) : null,
        h('div', { class: 'btns' }, act('Start with another file', () => again('setExe', id)), g.exe ? act('Use the store’s way', () => again('setExe', id, true)) : null,
          g.path ? act('Open folder', () => call('openFolder', id)) : null,
          g.store === 'manual' ? act('Remove from Headquarters', async () => { if (await call('removeManual', id)) d.close(); }) : null),
        h('div', { class: 'btns' }, act('Close', () => d.close()))))));
  if (!d.open) d.showModal();
  $('.btn.main', d).focus();
}
$('#details').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ---------- side panel ----------
function openPanel(which) { state.panel = state.panel === which ? null : which; renderPanel(true); }
function renderPanel(focus) {
  const p = $('#panel');
  p.hidden = !state.panel;
  if (!state.panel) return p.replaceChildren();
  const open = new Set([...p.querySelectorAll('details[open]')].map((x) => x.dataset.k)), top = p.scrollTop;
  p.replaceChildren(h('header', {}, h('h2', {}, state.panel === 'stores' ? 'Stores' : 'Customize'), h('button', { class: 'btn', type: 'button', onclick: () => openPanel(state.panel) }, 'Close')),
    ...(state.panel === 'stores' ? storesPanel() : customizePanel()));
  p.setAttribute('aria-label', state.panel === 'stores' ? 'Stores' : 'Customize');
  if (open.size) p.querySelectorAll('details').forEach((x) => { x.open = open.has(x.dataset.k); });
  p.scrollTop = focus ? 0 : top;
  if (focus) $('button', p).focus();
}

function storesPanel() {
  const rows = Object.keys(STORES).filter((s) => s !== 'manual').map((s) => {
    const r = state.stores[s];
    return h('div', { class: 'store-row', style: { '--store': `var(--store-${s})` } }, h('strong', {}, STORES[s]),
      h('span', { class: 'muted' }, !r ? 'Not checked yet' : r.count ? `${r.installed} installed${r.count > r.installed ? `, ${r.count - r.installed} more owned` : ''}` : 'None found'),
      r?.message ? h('p', { class: r.ok ? '' : 'warn' }, r.message) : null);
  });
  const key = h('input', { class: 'field', type: 'password', placeholder: 'Steam Web API key', 'aria-label': 'Steam Web API key', autocomplete: 'off' });
  return [...rows,
    h('div', { class: 'btns', style: { margin: '1rem 0 1.6rem' } }, h('button', { class: 'btn main', type: 'button', disabled: state.scanning, onclick: rescan }, state.scanning ? 'Scanning…' : 'Rescan')),
    h('h3', { style: { 'font-size': '1.2rem' } }, 'Show Steam games you haven’t installed'),
    h('p', { class: 'muted' }, state.hasSteamKey ? 'Your key is saved, encrypted with your Windows account.' : 'Steam only shares your full library through a free key. Headquarters encrypts it with your Windows account and sends it only to Steam.'),
    state.hasSteamKey ? h('button', { class: 'btn', type: 'button', onclick: () => call('setSteamKey', null) }, 'Remove key')
      : h('div', { style: { display: 'grid', gap: '.6rem' } }, key, h('div', { class: 'btns' },
        h('button', { class: 'btn main', type: 'button', onclick: async () => { if (await call('setSteamKey', key.value)) toast('Key saved.'); } }, 'Save key'),
        h('button', { class: 'btn', type: 'button', onclick: () => call('openKeyPage') }, 'Get a key'))),
    h('h3', { style: { 'font-size': '1.2rem', 'margin-top': '1.8rem' } }, 'Epic hours missing?'),
    h('p', { class: 'muted' }, 'This copies a list of Epic’s files on this PC and the names of the fields inside them. It has no account details, game names or hours in it.'),
    h('button', { class: 'btn', type: 'button', onclick: async () => { if (await call('epicReport')) toast('Copied. Paste it wherever you’re getting help.'); } }, 'Copy Epic report')].filter(Boolean);
}
function updates() {
  const s = state.app.state;
  return [h('p', { style: { margin: 0 } }, h('b', {}, `Headquarters ${state.app.version || ''}`)), h('p', { class: 'muted', style: { margin: 0 }, role: 'status' }, updateText()),
    h('div', { class: 'btns' }, s === 'ready' ? h('button', { class: 'btn main', type: 'button', onclick: () => call('installUpdate') }, 'Restart to update')
      : h('button', { class: 'btn', type: 'button', disabled: !['current', 'error'].includes(s), onclick: () => call('checkUpdates') }, s === 'checking' ? 'Checking…' : 'Check for updates'))];
}

function updateText() {
  return { checking: 'Checking for updates…', current: 'You have the latest version. Headquarters checks a few times a day.', downloading: 'Downloading an update. You can keep playing.',
    ready: 'An update is ready. It installs when you restart or close Headquarters.', error: 'Couldn’t check for updates. Check your connection and try again.' }[state.app.state]
    || 'This copy runs from a folder, so it can’t update itself. Install it with the setup file to get updates automatically.';
}

// ---------- customize ----------
let lastEdit = '';
/** Change the theme. Repeated edits to one control (dragging a slider) become one undo step. */
function edit(key, fn, redraw = true) {
  if (key !== lastEdit || !undo.length) { undo.push(clone(ui.theme)); if (undo.length > 60) undo.shift(); }
  lastEdit = key;
  fn(ui.theme);
  applyTheme(ui.theme); saveUi();
  if (redraw) { renderNav(); renderMain(); }
  const u = $('#undo'); if (u) u.disabled = false;
}
function useTheme(t) { edit(`theme ${Math.random()}`, () => { ui.theme = normalizeTheme(t); }); renderPanel(); }
function stepBack() {
  if (!undo.length) return;
  ui.theme = undo.pop(); lastEdit = '';
  applyTheme(ui.theme); saveUi(); render(); if (state.panel === 'customize') renderPanel();
}
function resetTheme() { useTheme(BASE); toast('Look reset. Undo brings your theme back.'); }

function customizePanel() {
  const t = ui.theme, clear = api.seeThrough && t.shell === 'window' && t.behind === 'desktop' && !fillsWindow(t);
  const opt = (label, ...c) => h('label', { class: 'opt' }, h('span', {}, label), ...c);
  const color = (g, k, label) => opt(label, h('input', { type: 'color', value: t[g][k], oninput: (e) => { edit(`${g}.${k}`, (x) => { x[g][k] = e.target.value; }, false); note(); } }));
  // A text color of its own for one place. Until one is picked it shows, and follows, the general color.
  const ownInk = (k, label, now) => {
    const set = t.textColors[k];
    const back = btn('Reset', () => { edit(`ink ${Math.random()}`, (x) => { x.textColors[k] = ''; }, false); renderPanel(); }, { hidden: !set, 'aria-label': `Reset the color of: ${label}` });
    return h('div', { class: 'opt' }, h('span', {}, label), h('span', { class: 'reset' }, back, h('input', { type: 'color', 'aria-label': label, value: set || now, oninput: (e) => { back.hidden = false; edit(`ink ${k}`, (x) => { x.textColors[k] = e.target.value; }, false); note(); } })));
  };
  const range = (k, label, unit = 'px', show = (v) => `${v}${unit}`) => {
    const out = h('output', {}, show(t[k]));
    return h('label', { class: 'opt' }, h('span', {}, label, ' ', out), h('input', { type: 'range', min: String(RANGES[k][0]), max: String(RANGES[k][1]), value: String(t[k]), oninput: (e) => { out.textContent = show(+e.target.value); edit(k, (x) => { x[k] = +e.target.value; }, false); } }));
  };
  const select = (val, choices, fn) => h('select', { class: 'field', onchange: (e) => fn(e.target.value) }, Object.entries(choices).map(([k, l]) => h('option', { value: k, selected: k === val }, l)));
  const choice = (k, label) => opt(label, select(t[k], CHOICES[k], (v) => { edit(k, (x) => { x[k] = v; }); if (['material', 'shell', 'behind', 'scene'].includes(k)) renderPanel(); }));
  const font = (k, label) => opt(label, h('input', { class: 'field', value: t[k], list: 'fonts', onchange: (e) => edit(k, (x) => { x[k] = e.target.value || BASE[k]; }) }));
  // Shows the tint really in use. Moving it by hand always counts, so it switches the automatic tint off.
  const deskTint = () => {
    const now = deskTintFor(t, deskLight), out = h('output', {}, `${now}%`);
    return h('label', { class: 'opt' }, h('span', {}, 'Tint ', out), h('input', { type: 'range', min: '0', max: '90', value: String(now), oninput: (e) => { out.textContent = `${e.target.value}%`; $('#desk-auto').checked = false; edit('deskTint', (x) => { x.deskTint = +e.target.value; x.deskAuto = false; }, false); } }));
  };
  const group = (title, open, ...c) => h('details', { 'data-k': title, open }, h('summary', {}, title), h('div', {}, ...c));
  const btn = (label, fn, p = {}) => h('button', { class: 'btn', type: 'button', onclick: fn, ...p }, label);
  const warn = h('p', { class: 'warn', hidden: true });
  const note = () => {
    const c = textContrast(ui.theme);
    warn.hidden = c >= 4.5;
    warn.textContent = 'Text is hard to read against one of these background colors. Move them further apart.';
  };
  note();

  const swatch = (th) => {
    const mine = !!th.sections && th !== BASE; // saved themes bring their own home page and glass; built-in looks keep yours
    const n = normalizeTheme(mine ? th : { ...th, sections: t.sections, deskTint: t.deskTint, deskAuto: t.deskAuto, deskBlur: t.deskBlur });
    return h('button', { class: 'preset', type: 'button', 'aria-pressed': String(n.name === t.name), onclick: () => useTheme(n) },
      h('i', { class: 'mini', 'data-nav': n.nav, 'data-shell': n.shell, style: { background: n.scene === 'none' ? n.colors.bg : `${sceneImage(n)} center/cover` } },
        h('b', { style: n.shell === 'window' ? {} : { background: n.material === 'solid' ? n.colors.surface : `color-mix(in srgb, ${n.colors.surface} 60%, transparent)` } }),
        h('s', { style: n.shell === 'window' ? { background: n.scene === 'none' ? n.colors.bg : `color-mix(in srgb, ${n.colors.bg} 45%, transparent)` } : {} }, h('u', { style: { background: n.colors.text, width: '58%' } }), h('u', { style: { background: n.colors.accent, width: '30%', height: '.5rem', 'border-radius': `${Math.min(n.radius / 3, 4)}px` } }))), h('span', {}, n.name));
  };
  const name = h('input', { class: 'field', value: t.name, 'aria-label': 'Theme name', style: { flex: '1', 'min-width': '0' } });
  const saveTheme = () => {
    const nm = name.value.trim() || 'My theme';
    if (PRESETS.some((p) => p.name.toLowerCase() === nm.toLowerCase())) return toast(`${nm} is a built-in theme. Pick another name to save yours.`);
    t.name = nm;
    ui.saved = [...ui.saved.filter((x) => x.name !== nm), clone(t)];
    saveUi(); renderPanel(); toast(`Saved ${nm}.`);
  };
  // Your own picture goes on top; without one, the theme's painted background shows.
  const choosePicture = async () => {
    const i = await call('pickBackground'); if (!i) return;
    edit(`bg ${Math.random()}`, (x) => { if (!x.bgImage && x.bgDim === BASE.bgDim) x.bgDim = 35; x.bgImage = i; }); renderPanel();
  };
  const background = () => [
    t.bgImage ? h('div', { class: 'bg-now' }, isVideo(t.bgImage) ? h('video', { src: t.bgImage, muted: true, loop: true, autoplay: true }) : h('img', { src: t.bgImage, alt: 'Your background' })) : null,
    h('div', { class: 'btns' }, h('button', { class: `btn${t.bgImage ? '' : ' main'}`, type: 'button', onclick: choosePicture }, t.bgImage ? 'Change picture' : 'Use your own picture'), t.bgImage ? btn('Remove', () => { edit(`bg ${Math.random()}`, (x) => { x.bgImage = ''; }); renderPanel(); }) : null),
    h('p', { class: 'muted', style: { margin: 0 } }, 'PNG, JPG, WebP, animated GIF, and MP4 or WebM video without sound.'),
    t.bgImage && t.shell === 'window' && (api.seeThrough || api.demo) ? opt('Where it shows', select(fillsWindow(t) ? 'window' : 'panel', CHOICES.bgArea, (v) => { edit('bgArea', (x) => { x.bgArea = v; if (v === 'panel') x.behind = 'desktop'; }); renderPanel(); })) : null,
    t.bgImage ? choice('bgFit', 'Size') : null,
    t.bgImage || (t.shell === 'window' && t.scene !== 'none') ? [range(t.bgImage ? 'bgDim' : 'sceneDim', 'Tint', '%'), range('bgBlur', 'Blur')] : null,
    ...(t.bgImage ? [] : [choice('scene', 'Or painted'), ...(t.scene === 'none' ? [] : [color('sceneColors', 'a', 'First color'), color('sceneColors', 'b', 'Second color'), color('sceneColors', 'c', 'Third color')])]),
  ];
  const exportTheme = async () => {
    const own = t.bgImage.startsWith('cover:'), data = own ? await call('backgroundData', t.bgImage) : t.bgImage;
    if (own && !data) toast('Exported without your background, because the file is too large to include.');
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...t, bgImage: data || '' }, null, 2)], { type: 'application/json' }));
    h('a', { href: url, download: `${t.name.replace(/[^\p{L}\p{N} _-]/gu, '')}.headquarters-theme.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  const importTheme = () => {
    const f = h('input', { type: 'file', accept: '.json' });
    f.onchange = async () => {
      try { const o = JSON.parse(await f.files[0].text()); if (!o.colors && !o.sections) throw 0; if (/^data:/.test(o.bgImage) && !api.demo) o.bgImage = (await call('keepBackground', o.bgImage)) || ''; useTheme(o); toast(`Using ${ui.theme.name}.`); }
      catch { toast('That file isn’t a Headquarters theme.'); }
    };
    f.click();
  };

  const homeButton = (o) => {
    const NS = 'http://www.w3.org/2000/svg', pic = document.createElementNS(NS, 'svg');
    pic.setAttribute('viewBox', '0 0 100 64'); pic.setAttribute('aria-hidden', 'true');
    for (const [x, y, width, height, strong] of o.sketch) { const r = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x, y, width, height, rx: 1.2, class: strong ? 'strong' : '' })) r.setAttribute(k, v); pic.append(r); }
    return h('button', { class: 'preset', type: 'button', title: o.about, 'aria-pressed': String(JSON.stringify(o.sections) === JSON.stringify(t.sections)), onclick: () => { edit(`home ${Math.random()}`, (x) => { x.sections = clone(o.sections); }); go('home'); renderPanel(); } }, pic, h('span', {}, o.name));
  };
  const sections = t.sections.map((s, i) => {
    const ch = (key, fn) => edit(`sec${i}${key}`, (x) => fn(x.sections[i], x.sections));
    const move = (by) => { ch(`move${Math.random()}`, (_, all) => { const [m] = all.splice(i, 1); all.splice(i + by, 0, m); }); renderPanel(); };
    const names = sourceNames(); if (!names[s.source]) names[s.source] = s.source;
    return h('div', { class: 'sec' },
      h('input', { class: 'field', value: s.title, 'aria-label': 'Section title', oninput: (e) => ch('title', (x) => { x.title = e.target.value; }) }),
      h('div', { class: 'two' },
        h('label', {}, 'Show', select(s.source, names, (v) => { ch('source', (x) => { x.source = v; }); })),
        h('label', {}, 'As', select(s.view, CHOICES.view, (v) => { ch('view', (x) => { x.view = v; }); })),
        h('label', {}, 'Width', select(s.size || 'full', CHOICES.size, (v) => { ch('size', (x) => { if (v === 'half') x.size = v; else delete x.size; }); }))),
      h('label', { class: 'opt' }, 'Most to show', h('input', { class: 'field', type: 'number', min: '0', max: '500', value: s.limit ? String(s.limit) : '', placeholder: 'No limit', oninput: (e) => ch('limit', (x) => { x.limit = clamp(+e.target.value || 0, [0, 500]); }) })),
      h('div', { class: 'btns' }, btn('Up', () => move(-1), { disabled: i === 0 }), btn('Down', () => move(1), { disabled: i === t.sections.length - 1 }),
        btn('Remove', () => { ch(`rm${Math.random()}`, (_, all) => all.splice(i, 1)); renderPanel(); })));
  });
  const css = h('textarea', { spellcheck: 'false', 'aria-label': 'Custom CSS', placeholder: '.card .name { font-style: italic }', oninput: (e) => edit('css', (x) => { x.css = e.target.value; }, false) });
  css.value = t.css;

  return [
    h('div', { class: 'btns', style: { 'margin-bottom': '1rem' } }, btn('Undo', stepBack, { id: 'undo', disabled: !undo.length }), btn('Reset look', resetTheme)),
    h('datalist', { id: 'fonts' }, ['Montserrat', 'Archivo', 'Bahnschrift', 'Segoe UI', 'Segoe UI Variable Display', 'Impact', 'Franklin Gothic Medium', 'Georgia', 'Sitka Heading', 'Trebuchet MS', 'Verdana', 'Cascadia Mono', 'Comic Sans MS'].map((f) => h('option', { value: f }))),
    group('Themes', true, h('div', { class: 'presets' }, PRESETS.map(swatch), ui.saved.length ? [h('h3', {}, 'Yours'), ui.saved.map(swatch)] : null),
      h('div', { class: 'btns', style: { 'flex-wrap': 'nowrap' } }, name, btn('Save theme', saveTheme)),
      h('div', { class: 'btns' }, btn('Export', exportTheme), btn('Import', importTheme),
        ui.saved.some((x) => x.name === t.name) ? btn('Delete saved theme', () => { ui.saved = ui.saved.filter((x) => x.name !== t.name); saveUi(); renderPanel(); }) : null)),
    group('Home page style', true, h('div', { class: 'presets' }, HOMES.map(homeButton)), h('p', { class: 'muted', style: { margin: 0 } }, 'These work with any theme.')),
    group('Home page sections', false, ...sections, h('div', { class: 'btns' }, btn('Add section', () => { edit(`add${Math.random()}`, (x) => x.sections.push({ title: 'New section', source: 'all', view: 'covers', limit: 12 })); renderPanel(); }))),
    group('Background', true, ...background()),
    group('Glass', false, clear ? [deskTint(), opt('Blur what’s behind', h('input', { type: 'checkbox', checked: t.deskBlur, onchange: (e) => edit('deskBlur', (x) => { x.deskBlur = e.target.checked; }) })),
        opt('Keep text readable', h('input', { id: 'desk-auto', type: 'checkbox', checked: t.deskAuto, onchange: (e) => { edit('deskAuto', (x) => { x.deskAuto = e.target.checked; }); renderPanel(); } })),
        h('p', { class: 'muted', style: { margin: 0 } }, effects ? 'These cover everything see-through: the menu, the top bar and the edges. The blur comes from Windows and has one strength, so use Tint to make text easier to read.' : 'Blur needs Transparency effects turned on in Windows: Settings, Personalization, Colors.')] : null,
      choice('material', clear ? 'Panels' : 'Surface'), t.material === 'solid' && (clear || t.shell === 'open' || t.scene === 'none' || t.bgImage) ? null : [range('glassTint', clear ? 'Panel tint' : 'Tint', '%'), range('glassBlur', clear ? 'Panel blur' : 'Blur')], t.material === 'liquid' ? range('glassBend', 'Edge bend', '%') : null, t.material === 'solid' ? null : range('glassShine', 'Shine', '%'),
      opt('Floating panels', h('input', { type: 'checkbox', checked: t.floating, onchange: (e) => edit('floating', (x) => { x.floating = e.target.checked; }) })),
      h('p', { class: 'muted', style: { margin: 0 } }, t.material === 'solid' ? 'Choose Frosted or Liquid glass to see through panels and pop-ups as well.' : 'If scrolling stutters, use Frosted or Solid.')),
    group('Text colors', true, color('colors', 'text', 'All text'), ownInk('menu', t.nav === 'left' ? 'Left menu' : 'Menu', t.colors.text), ownInk('heading', 'Headings', t.colors.text), ownInk('small', 'Small gray text', mix(t.colors.text, t.colors.bg, 0.2)), warn,
      h('p', { class: 'muted', style: { margin: 0 } }, 'The last three follow All text until you pick a color for them.')),
    group('Colors', false, color('colors', 'bg', 'Background'), color('colors', 'surface', 'Panels'), color('colors', 'accent', 'Accent')),
    group('Layout', false, choice('shell', 'Window'), t.shell === 'window' && api.seeThrough && !t.bgImage ? choice('behind', 'Behind the menu') : null, choice('nav', 'Menu'), range('navWidth', 'Menu width'), range('contentPad', 'Edge spacing'), range('contentMax', 'Page width', 'px', (v) => (v < 400 ? 'Full' : `${v}px`))),
    group('Covers', false, range('cardSize', 'Cover size'), choice('ratio', 'Shape'), range('gap', 'Spacing'), range('radius', 'Corner size'), choice('corners', 'Corner shape'), choice('titles', 'Titles'), choice('storeMark', 'Store mark'), choice('hover', 'On hover'), choice('click', 'Clicking a game'),
      opt('Dim uninstalled', h('input', { type: 'checkbox', checked: t.dimUninstalled, onchange: (e) => edit('dimU', (x) => { x.dimUninstalled = e.target.checked; }) }))),
    group('Text', false, font('headFont', 'Heading font'), range('headWeight', 'Weight', ''), range('headStretch', 'Width', '%'), font('bodyFont', 'Body font'), range('textSize', 'Text size'), h('p', { class: 'muted', style: { margin: 0 } }, 'Any font installed on this PC works. Type its name.')),
    group('Store colors', false, ...Object.keys(STORES).map((s) => color('storeColors', s, STORES[s]))),
    group('Updates', true, updates()),
    group('Custom CSS', false, h('p', { class: 'muted', style: { margin: 0 } }, 'Style anything the controls above don’t reach. If the app becomes unusable, press Ctrl+Shift+0 to reset the look.'), css),
  ];
}

// ---------- keyboard and controller ----------
/** Move focus to the nearest item in a direction, so arrows and a D-pad work in any layout. */
function moveFocus(dir) {
  const root = $('#details').open ? $('#details') : document;
  const items = [...root.querySelectorAll('.nav-item:not(:disabled)')].filter((e) => e.checkVisibility());
  const cur = document.activeElement;
  if (!items.includes(cur)) return ((root === document && $('#main .section .nav-item')) || items[0])?.focus();
  const a = cur.getBoundingClientRect(), horiz = dir === 'left' || dir === 'right', sign = dir === 'right' || dir === 'down' ? 1 : -1;
  let best = null, score = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const main = horiz ? (sign > 0 ? b.left - a.left : a.right - b.right) : (sign > 0 ? b.top - a.top : a.bottom - b.bottom);
    if (main < 4) continue;
    const off = horiz ? Math.max(0, b.top - a.bottom, a.top - b.bottom) + (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 2 ? 1e4 : 0) : Math.max(0, b.left - a.right, a.left - b.right) * 2 + Math.abs(b.left - a.left) * 0.2;
    if (main + off * 2 < score) { score = main + off * 2; best = el; }
  }
  if (best && !(horiz && score > 2e4)) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === 'Digit0') { e.preventDefault(); return resetTheme(); }
  if (e.ctrlKey && e.key === ',') { e.preventDefault(); return openPanel('customize'); }
  if (e.ctrlKey && e.key === 'f') { e.preventDefault(); return $('#search').focus(); }
  const field = e.target.matches('input,select,textarea');
  if (field && !(e.target.id === 'search' && e.key === 'ArrowDown')) return;
  if (e.ctrlKey && e.key === 'z') return stepBack();
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir && !e.target.closest('#panel')) { e.preventDefault(); moveFocus(dir); }
});
const held = {};
function pollPad() {
  const pad = document.hasFocus() && [...navigator.getGamepads()].find(Boolean);
  if (pad) {
    const b = (i) => pad.buttons[i]?.pressed, [x, y] = pad.axes;
    const now = { left: b(14) || x < -0.6, right: b(15) || x > 0.6, up: b(12) || y < -0.6, down: b(13) || y > 0.6, a: b(0), b: b(1), y: b(3) };
    for (const k in now) {
      const t = performance.now();
      if (!now[k]) { held[k] = 0; continue; }
      const first = !held[k];
      if (!first && (t < held[k] || 'aby'.includes(k))) continue;
      held[k] = t + (first ? 380 : 110);
      if (k === 'a') document.activeElement?.click();
      else if (k === 'b') $('#details').open ? $('#details').close() : state.panel ? openPanel(state.panel) : go('home');
      else if (k === 'y') { if (!$('#details').open) $('#search')?.focus(); }
      else moveFocus(k);
    }
  }
  requestAnimationFrame(pollPad);
}
addEventListener('gamepadconnected', () => { if (!held.on) { held.on = 1; requestAnimationFrame(pollPad); } });

// ---------- the desktop behind the window ----------
/** The app window moved or changed size, or the wallpaper changed. */
let effects = true; // Windows' own switch for see-through effects
function framed(f) {
  if (!f) return;
  Object.assign(document.body.dataset, { max: f.max, full: f.full });
  if (f.effects !== undefined && f.effects !== effects) { effects = f.effects; if (state.panel === 'customize') renderPanel(); }
  if (JSON.stringify(f.light) !== JSON.stringify(deskLight)) { deskLight = f.light; applyTheme(ui.theme); }
}

// ---------- go ----------
(async () => {
  const s = await api.load();
  if (s.value?.ui) { ui = loadLook(s.value.ui); if (s.value.ui.v !== ui.v) saveUi(); }
  applyTheme(ui.theme);
  if (s.error) return toast(s.error);
  take(s.value);
  api.onLibrary?.(take); api.onGoto?.(go);
  api.onFrame?.(framed); api.look?.({}).then((r) => framed(r?.value));
  document.documentElement.classList.toggle('clear', !!api.seeThrough);
  if (!api.demo) rescan(); // refresh in the background; last time's library is already on screen
})();
