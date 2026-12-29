'use strict';
// The Item shops pages. Only Fortnite for now.
const SHOPS = { 'shop:fortnite': 'Fortnite' };
const shop = { data: null, loading: false, error: '', kind: '', all: new Set(), body: null, key: '' };
const isShop = (page) => Object.hasOwn(SHOPS, page);
const shopPic = (u) => (u.startsWith('data:') ? u : `cover://shop/?u=${encodeURIComponent(u)}`);
const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m7.5 8 4.5 8.5L16.5 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const coin = () => { const s = h('span', { class: 'coin' }); s.innerHTML = COIN; return s; };
const price = (o) => h('span', { class: 'price', 'aria-label': o.price ? `${o.price} V-Bucks${o.was ? `, was ${o.was}` : ''}` : 'Free' }, o.price ? [coin(), h('b', {}, o.price.toLocaleString()), o.was ? h('s', {}, o.was.toLocaleString()) : null] : h('b', {}, 'Free'));
/** The shop changes at midnight UTC. */
const nextShop = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
const until = (ms) => { const m = Math.max(0, Math.ceil((ms - Date.now()) / 60_000)); return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.floor(m / 60)} h${m % 60 && m < 1440 ? ` ${m % 60} min` : ''}` : `${Math.round(m / 1440)} days`; };
const kindsIn = (d) => { const n = new Map(); for (const s of d.sections) for (const o of s.offers) n.set(o.kind, (n.get(o.kind) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); };
const shopCount = () => (shop.data ? shop.data.sections.reduce((n, s) => n + s.offers.length, 0) : 0);

async function loadShop(force = false) {
  if (shop.loading) return;
  shop.loading = true; shop.error = ''; if (isShop(state.page)) renderMain();
  const r = await api.shop(force);
  shop.loading = false;
  if (r.error) shop.error = r.error; else shop.data = r.value;
  if (isShop(state.page)) renderMain();
}

function offerPicture(o) {
  const [a = '#3a4256', b = '#1a1e2a'] = o.colors;
  const box = h('span', { class: 'pic', style: { background: `radial-gradient(circle at 50% 35%, ${a}, ${b} 90%)` } });
  if (o.image) box.append(h('img', { src: shopPic(o.image), alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }));
  return box;
}
function offerTile(o) {
  const tag = o.note || (o.until && o.until <= nextShop() ? 'Last day' : o.from >= nextShop() - 864e5 ? 'New today' : '');
  return h('button', { type: 'button', class: `offer nav-item${o.wide ? ' wide' : ''}`, 'data-id': `offer:${o.id}`, title: o.name, onclick: () => openOffer(o) },
    offerPicture(o), tag ? h('span', { class: `flag${o.was ? ' sale' : ''}` }, tag) : null,
    h('span', { class: 'say' }, h('span', { class: 'name' }, o.name), h('small', {}, o.kind), price(o)));
}
/** Long sections start folded. */
const FEW = 24;
function shopBody() {
  const d = shop.data;
  if (!d) return h('div', { class: 'empty', role: 'status' }, h('h2', { style: { color: 'var(--text)' } }, shop.error ? 'The shop didn’t load' : 'Opening the item shop'), h('p', {}, shop.error || 'Getting today’s items…'), shop.error ? h('button', { class: 'btn', type: 'button', onclick: () => loadShop(true) }, 'Try again') : null);
  const words = state.q.toLowerCase().split(/\s+/).filter(Boolean), key = JSON.stringify([shopDay(), d.at, d.old, d.today, shop.kind, words, [...shop.all]]);
  if (shop.body && shop.key === key) return shop.body; // the same tiles again, so pictures don't flash
  const fits = (s, o) => (!shop.kind || o.kind === shop.kind) && words.every((w) => `${o.name} ${o.kind} ${s.name} ${o.items.map((i) => `${i.name} ${i.type}`).join(' ')}`.toLowerCase().includes(w));
  const found = d.sections.map((s, i) => ({ ...s, id: `shop-${i}`, offers: s.offers.filter((o) => fits(s, o)) })).filter((s) => s.offers.length);
  shop.key = key;
  shop.body = h('div', { class: 'shop' },
    h('div', { class: 'shop-top' }, h('p', {}, h('b', { id: 'shop-day' }, shopDay()), h('span', { class: 'muted', id: 'shop-next' }, shopNote())),
      found.length > 1 ? h('select', { class: 'field nav-item', 'aria-label': 'Jump to a section', onchange: (e) => { document.getElementById(e.target.value)?.scrollIntoView({ behavior: 'smooth' }); e.target.value = ''; } }, h('option', { value: '' }, 'Jump to…'), found.map((s) => h('option', { value: s.id }, s.name))) : null,
      h('button', { class: 'btn nav-item', type: 'button', onclick: () => call('openShop') }, 'Open fortnite.com')),
    found.length ? found.map((s) => { const cut = s.offers.length > FEW + 6 && !shop.all.has(s.name); return h('section', { class: 'section', id: s.id, 'aria-label': s.name }, h('header', {}, h('h2', {}, s.name), h('span', { class: 'count' }, String(s.offers.length))),
      h('div', { class: 'offers' }, (cut ? s.offers.slice(0, FEW) : s.offers).map(offerTile)),
      cut ? h('button', { class: 'btn nav-item more', type: 'button', onclick: () => { shop.all.add(s.name); renderMain(); } }, `Show all ${s.offers.length}`) : null); })
      : h('p', { class: 'empty' }, state.q ? `Nothing in today’s shop matches “${state.q}”.` : 'Nothing of that kind is in today’s shop.'),
    h('p', { class: 'muted fine' }, 'Shop details come from fortnite-api.com, a community service that isn’t run by Epic Games. Buy items in Fortnite or on fortnite.com.'));
  return shop.body;
}
/** Today's date on this PC, or for an older shop the day it was fetched. The shop itself is dated in UTC, which can be a day ahead. */
const shopDay = () => new Date(shop.data.today ? Date.now() : shop.data.at).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const shopNote = () => { const d = shop.data; return d.old ? `Saved copy from ${new Date(d.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}. The shop can’t be reached right now.` : d.today ? `Changes at ${new Date(nextShop()).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}, in ${until(nextShop())}` : 'The new shop isn’t out yet. This is the last one.'; };

function openOffer(o) {
  const d = $('#details'), game = state.games.find((g) => g.name === 'Fortnite' && g.installed), i = o.items[0];
  const facts = [o.kind, o.items.length === 1 && i.rarity ? i.rarity : ''].filter(Boolean).join(', ');
  d.replaceChildren(h('div', { class: 'det offer-det' }, h('div', {}, offerPicture(o)),
    h('div', {}, h('h2', {}, o.name), h('p', { class: 'muted' }, facts), h('p', { class: 'cost' }, price(o), o.note ? h('span', { class: 'flag' }, o.note) : null),
      o.items.length === 1 && i.about ? h('p', {}, i.about) : null,
      h('p', { class: 'muted' }, [o.until > Date.now() ? `Leaves the shop in ${until(o.until)}.` : '', o.gift ? 'Can be gifted.' : '', o.items.length === 1 ? i.since : ''].filter(Boolean).join(' ')),
      h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn main nav-item', onclick: () => call('openShop') }, 'Buy on fortnite.com'), game ? h('button', { type: 'button', class: 'btn nav-item', onclick: () => { d.close(); start(game); } }, 'Play Fortnite') : null, h('button', { type: 'button', class: 'btn nav-item', onclick: () => d.close() }, 'Close')),
      o.items.length > 1 ? h('ul', { class: 'inside' }, o.items.map((x) => h('li', {}, x.image ? h('img', { src: shopPic(x.image), alt: '', loading: 'lazy', onerror: (e) => e.target.remove() }) : h('i'), h('span', {}, h('b', {}, x.name), h('small', { class: 'muted' }, [x.type, x.rarity].filter(Boolean).join(', ')))))) : null)));
  d.scrollTop = 0;
  if (!d.open) d.showModal();
  dressAll();
}
setInterval(() => {
  if (!isShop(state.page) || document.hidden || !shop.data) return;
  const n = $('#shop-next'); if (n) { n.textContent = shopNote(); $('#shop-day').textContent = shopDay(); }
  // A new shop comes out at midnight UTC: fetch it while the page is open.
  if (new Date(shop.data.date).toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10)) loadShop();
}, 30_000);
