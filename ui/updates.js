'use strict';
// The Updates page: games that are behind their store's current version. The store's own app does the updating.
const UPDATER = { steam: 'Steam', gog: 'GOG Galaxy', battlenet: 'Battle.net', epic: 'Epic Games', xbox: 'Microsoft Store', ea: 'EA app', ubisoft: 'Ubisoft Connect' };
const CHECKED = ['steam', 'gog', 'battlenet'];
const updateNote = (g) => {
  const u = g.update, day = u.date ? `Released ${new Date(u.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(u.date).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}` : '';
  return [u.to ? (u.from && u.from !== u.to ? `${u.from} to ${u.to}` : `Version ${u.to}`) : '', day].filter(Boolean).join('. ') || `${UPDATER[g.store]} has a newer version`;
};
async function updateIn(g) { if (await call('openStore', g.store, g.id) !== undefined) toast(`Opening ${UPDATER[g.store]}. Start the update for ${g.name} there.`); }
async function openStoreApp(store) { if (await call('openStore', store) !== undefined) toast(`Opening ${UPDATER[store]}`); }
const list_ = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

function updatesPage() {
  const mine = state.games.filter((g) => g.installed && !g.hidden && g.store !== 'manual'), due = pickGames('updates'), c = state.gameCheck;
  const can = mine.filter((g) => CHECKED.includes(g.store)), fine = can.filter((g) => g.versionKnown && !g.update).length, unread = can.filter((g) => !g.versionKnown && !g.update);
  const cant = [...new Set(mine.map((g) => g.store))].filter((s) => !CHECKED.includes(s));
  const mins = Math.floor((Date.now() - c.at) / 60_000), when = !c.at ? 'Not checked yet' : mins < 1 ? 'Checked just now' : mins < 60 ? `Checked ${mins} min ago` : `Checked ${Math.floor(mins / 60)} h ago`;
  const many = (n) => `${n} ${n === 1 ? 'game' : 'games'}`;
  return h('div', { class: 'updates' },
    h('div', { class: 'updates-top' }, h('p', { role: 'status' }, h('b', {}, c.checking ? 'Checking your games…' : due.length ? `${many(due.length)} can be updated` : can.length && fine ? 'No updates found' : 'Nothing to report'),
      h('span', { class: 'muted' }, [c.checking ? '' : when, fine ? `${many(fine)} up to date` : ''].filter(Boolean).join('. '))),
      h('button', { type: 'button', class: 'btn nav-item', disabled: c.checking, onclick: () => call('checkGames') }, 'Check now')),
    c.failed.length && !c.checking ? h('p', { class: 'muted' }, `${list_(c.failed.map((s) => UPDATER[s]))} versions couldn’t be looked up just now. Check your internet connection, or try again later.`) : null,
    due.length ? h('section', { class: 'section boxed', 'aria-label': 'Games to update' }, h('ul', { class: 'due' }, due.map((g) => h('li', {},
      h('button', { type: 'button', class: 'nav-item who', 'data-id': g.id, title: g.name, onclick: () => openDetails(g.id) }, cover({ ...g, update: null }), h('span', {}, h('b', {}, g.name), h('small', { class: 'muted' }, updateNote(g)))),
      h('button', { type: 'button', class: 'btn main nav-item', 'aria-label': `Update ${g.name} in ${UPDATER[g.store]}`, onclick: () => updateIn(g) }, `Update in ${UPDATER[g.store]}`))))) : null,
    cant.length ? h('section', { class: 'section', 'aria-label': 'Check these yourself' }, h('header', {}, h('h2', {}, 'Check these yourself')),
      h('p', { class: 'muted' }, `${list_(cant.map((s) => STORES[s]))} ${cant.length === 1 ? 'doesn’t' : 'don’t'} let other apps see the current version, so Headquarters can’t tell whether these games need an update.`),
      h('div', { class: 'btns' }, cant.map((s) => h('button', { type: 'button', class: 'btn nav-item', onclick: () => openStoreApp(s) }, icon(s), `Open ${UPDATER[s]} (${mine.filter((g) => g.store === s).length})`)))) : null,
    unread.length && c.at && !c.checking ? h('p', { class: 'muted' }, `The version couldn’t be read for ${list_(unread.length > 6 ? [...unread.slice(0, 5).map((g) => g.name), `${unread.length - 5} more`] : unread.map((g) => g.name))}.`) : null);
}
