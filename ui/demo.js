'use strict';
// When index.html is opened in an ordinary browser there is no app behind it,
// so this stands in with invented games. Handy for working on the UI.
if (!window.headquarters) {
  const list = [
    ['steam', 'Lanternfall', 1, 2480, 1], ['steam', 'Kiln & Quarry', 1, 940, 3], ['epic', 'Night Ferry', 1, 1310, 2],
    ['xbox', 'Meridian Drift', 1, 2010, 4], ['gog', 'The Saltmarsh Letters', 1, 760, 9], ['steam', 'Hollow Orbit', 0, 3100, 40],
    ['epic', 'Brasswing', 0, 0, 0], ['ubisoft', 'Citadel of Tides', 1, 420, 12], ['ea', 'Apex Paddock', 1, 0, 6],
    ['battlenet', 'Runewarden', 1, 0, 20], ['steam', 'Moth Parade', 1, 125, 15], ['xbox', 'Cinder Rally', 1, 0, 0],
    ['epic', 'Undertow Protocol', 1, 0, 28], ['gog', 'Ashen Crown II', 1, 0, 0], ['steam', 'Little Bakery Uprising', 1, 610, 7],
    ['steam', 'Fathom Nine', 0, 0, 0], ['xbox', 'Wild Acre', 1, 0, 31], ['epic', 'Paper Admirals', 0, 0, 0],
    ['steam', 'Tin Prophet', 1, 45, 60], ['gog', 'Vellum', 0, 0, 0], ['steam', 'Glasshouse Zero', 1, 1520, 5],
    ['ea', 'Sunday Eleven', 1, 0, 0], ['epic', 'Overgrowth Station', 1, 0, 18], ['manual', 'Pocket Dungeon Jam', 1, 95, 2],
    ['steam', 'Quiet Artillery', 1, 330, 90], ['xbox', 'Bramble Knights', 1, 0, 10], ['steam', 'Signal to Nowhere', 0, 0, 0],
    ['ubisoft', 'Harbor of Wolves', 1, 0, 0], ['steam', 'Ropewalker', 1, 75, 33], ['epic', 'Dust Choir', 1, 0, 0],
  ];
  const kinds = [['Adventure', 'Puzzle'], ['Strategy', 'Management'], ['Racing', 'Action'], ['Adventure', 'RPG'], ['Horror', 'Adventure'], ['Shooter', 'Action'], ['Action', 'Platformer'], ['Strategy', 'RPG'], ['Racing', 'Sports'], ['RPG', 'MMO'], ['Puzzle', 'Casual'], ['Racing']];
  const day = 864e5, now = Date.now();
  const games = list.map(([store, name, inst, mins, ago], i) => ({
    id: `${store}:${i}`, store, name, originalName: name, installed: !!inst, canInstall: true, path: 'C:\\Games',
    playMinutes: mins || undefined, lastPlayed: ago ? now - ago * day : 0, cover: null, genres: i === 23 ? [] : kinds[i % 12], tags: [2, 14, 17].includes(i) ? ['Couch co-op'] : [], fav: [0, 3, 14, 20].includes(i),
  }));
  const stores = Object.fromEntries(['steam', 'epic', 'xbox', 'gog', 'ubisoft', 'ea', 'battlenet'].map((s) => {
    const g = games.filter((x) => x.store === s);
    return [s, { ok: true, count: g.length, installed: g.filter((x) => x.installed).length, message: null }];
  }));
  const days = {};
  for (let i = 0; i < 56; i++) { const d = new Date(now - i * day), p = (n) => String(n).padStart(2, '0'); days[`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`] = Math.max(0, Math.round((i < 28 ? 95 : 70) + 70 * Math.sin(i * 0.9) + 45 * Math.sin(i * 2.3 + 1) - (i % 9 === 4 ? 200 : 0))); }
  let key = false, folders = ['Couch co-op', 'Finished'];
  let checked = now - 25 * 60_000; const next = { 1: { from: '', to: '', date: now - 2 * day }, 4: { from: '', to: '', date: now - 9 * day } };
  games.forEach((g, i) => { if (!g.installed) return; g.versionKnown = ['steam', 'gog', 'battlenet'].includes(g.store); if (g.store === 'steam' && next[i]) g.update = { build: '2', ...next[i] }; });
  const old = games.find((g) => g.store === 'gog' && g.installed); if (old) old.update = { build: '3', from: '1.4', to: '1.5.2', date: now - 30 * day };
  const snap = () => ({ gameCheck: { at: checked, checking: false, failed: [] }, games: structuredClone(games), stores, days, folders: [...new Set([...folders, ...games.flatMap((g) => g.tags)])].sort(), scannedAt: now, hasSteamKey: key, app: { version: 'preview', state: 'folder' } });
  const get = (id) => games.find((g) => g.id === id);
  const ok = (fn) => async (...a) => { try { return { value: await fn(...a) }; } catch (e) { return { error: e.message }; } };
  const demo = () => { throw new Error('This is the browser preview. It works in the installed app.'); };
  window.headquarters = {
    demo: true,
    load: ok(() => ({ ...snap(), ui: null })), scan: ok(snap), saveUi: ok(() => {}),
    play: ok((id) => { get(id).lastPlayed = Date.now(); return snap(); }), install: ok(() => {}),
    update: ok((id, p) => { const g = get(id); Object.assign(g, p); if ('baseHours' in p) g.playMinutes = g.baseMinutes = p.baseHours * 60; if ('name' in p) g.name = p.name || g.originalName; return snap(); }),
    saveFolder: ok(({ was, name, ids, among }) => {
      folders = [...new Set([...folders.filter((f) => f !== was), name])];
      for (const g of games) { g.tags = g.tags.map((t) => (t === was ? name : t)); if (among.includes(g.id)) g.tags = [...g.tags.filter((t) => t !== name), ...(ids.includes(g.id) ? [name] : [])]; }
      return { ...snap(), folder: name };
    }),
    removeFolder: ok((name) => { folders = folders.filter((f) => f !== name); for (const g of games) g.tags = g.tags.filter((t) => t !== name); return snap(); }),
    setCover: ok((id, d) => { get(id).cover = d; return snap(); }),
    pickBackground: () => new Promise((done) => { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*,video/mp4,video/webm'; f.oncancel = () => done({ value: null }); f.onchange = () => { const r = new FileReader(); r.onload = () => done({ value: r.result }); r.readAsDataURL(f.files[0]); }; f.click(); }),
    openShop: ok(demo), openStore: ok(demo), checkGames: ok(() => { checked = Date.now(); return snap(); }),
    shop: ok(() => {
      const start = new Date(); start.setUTCHours(0, 0, 0, 0);
      const offer = (name, i, more = {}) => ({ id: name, name, kind: ['Outfit', 'Emote', 'Pickaxe', 'Back Bling'][i % 4], colors: [['#d08a3c', '#5a2410'], ['#5f8fd6', '#1c2c66'], ['#a45fd0', '#3a1560'], ['#4fae7a', '#123f30']][i % 4], image: null, price: [1200, 500, 800, 1500][i % 4], was: null, note: '', wide: false, gift: true, from: start - i * 864e5, until: +start + (i + 1) * 864e5 - 1, items: [{ name, type: 'Outfit', rarity: 'Rare', about: 'An invented item for the preview.', since: '', image: null }], ...more });
      const list = (names, from = 0) => names.map((n, i) => offer(n, i + from));
      return { date: +start, at: +start, old: false, today: true, sections: [
        { name: 'Harbor Lights', offers: [offer('Harbor Lights Bundle', 0, { kind: 'Bundle', wide: true, price: 1800, was: 2600, note: '800 V-Bucks Off', items: ['Keeper', 'Lantern Pack', 'Foghorn'].map((name, i) => ({ name, type: ['Outfit', 'Back Bling', 'Emote'][i], rarity: 'Epic', about: '', since: '', image: null })) }), ...list(['Keeper', 'Foghorn', 'Anchor Axe', 'Lantern Pack'])] },
        { name: 'Paper Party', offers: list(['Origami', 'Fold It', 'Paper Cutter', 'Crane', 'Confetti Run'], 1) },
        { name: 'Wrap Rack', offers: Array.from({ length: 34 }, (_, i) => offer(`Invented Wrap ${i + 1}`, i, { kind: 'Wrap', price: 500 })) }] };
    }),
    setSteamKey: ok((k) => { key = !!k; return snap(); }),
    setExe: ok(demo), addManual: ok(demo), removeManual: ok(demo), openFolder: ok(demo), openKeyPage: ok(demo), checkUpdates: ok(demo), installUpdate: ok(demo),
  };
}
