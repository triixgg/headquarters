'use strict';
// Finds installed games that are behind their store's current version. Files on this PC say which build is installed;
// the current build comes from GOG and Blizzard themselves, and for Steam from steamcmd.net, a free community service
// that repeats Steam's public build numbers. Only the game's store number is sent. Nothing is ever downloaded or
// changed here: the store's own app does the updating. Xbox, Epic, EA and Ubisoft don't publish their builds.
const fs = require('node:fs'), path = require('node:path');
const { parseVdf } = require('./vdf');
const CHECKED = ['steam', 'gog', 'battlenet'];
const FRESH = 3 * 60 * 60_000, SOON = 60_000;
const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch { return null; } };
const num = (g) => g.id.slice(g.id.indexOf(':') + 1);
const digits = (x) => (/^\d+$/.test(x ?? '') && x !== '0' ? String(x) : null);

/** Blizzard's tables: a header such as "Region!STRING:0|BuildConfig!HEX:16", then one line per row. */
function table(text) {
  const [head, ...rows] = String(text || '').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const names = (head || '').split('|').map((x) => x.split('!')[0]);
  return rows.map((r) => Object.fromEntries(r.split('|').map((v, i) => [names[i], v])));
}
// What Battle.net's uninstaller calls a game, where that differs from its product code.
const PRODUCT = { hs_beta: 'hsb', prometheus: 'pro', heroes: 'hero', diablo3: 'd3' };

/** The build on this PC: { build, branch?, name?, pending? }, or null if it can't be told. */
function installed(g) {
  if (!g.installed || !g.path) return null;
  if (g.store === 'steam') {
    const s = parseVdf(read(g.manifest || path.join(g.path, '..', '..', `appmanifest_${num(g)}.acf`)) || '').appstate, build = digits(s?.buildid);
    if (!build) return null;
    const branch = s.userconfig?.betakey || s.mounteddepots?.betakey || 'public', target = digits(s.targetbuildid);
    // Steam has already noticed: flag 2 is "update required", or it is on its way to a newer build.
    return { build, branch, pending: (Number(s.stateflags) & 2) === 2 || (!!target && BigInt(target) > BigInt(build)) };
  }
  if (g.store === 'gog') {
    let i = null; try { i = JSON.parse(read(path.join(g.path, `goggame-${num(g)}.info`))); } catch { /* not readable */ }
    const build = digits(i?.buildId); return build ? { build } : null;
  }
  if (g.store === 'battlenet') {
    const rows = table(read(path.join(g.path, '.build.info'))), code = PRODUCT[num(g)] || num(g);
    const r = rows.find((x) => x.Product === code && x.Active === '1') || rows.find((x) => x.Product === code) || (rows.length === 1 ? rows[0] : null);
    return r && /^[0-9a-f]{32}$/i.test(r['Build Key'] || '') ? { build: r['Build Key'].toLowerCase(), branch: `${r.Product || code}/${r.Branch || 'us'}`, name: r.Version || '' } : null;
  }
  return null;
}

/** The store's current build: { build, name?, date?, known? }. Null if it doesn't say; throws if it can't be reached. */
async function current(g, here, fetch) {
  const ask = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`answered ${r.status}`); return r; };
  if (g.store === 'steam') {
    const j = await (await ask(`https://api.steamcmd.net/v1/info/${num(g)}`))?.json(), b = j?.data?.[num(g)]?.depots?.branches?.[here.branch], build = digits(b?.buildid);
    return build ? { build, date: Number(b.timeupdated) * 1000 || 0 } : null;
  }
  if (g.store === 'gog') {
    const j = await (await ask(`https://content-system.gog.com/products/${num(g)}/os/windows/builds?generation=2`))?.json();
    const all = (Array.isArray(j?.items) ? j.items : []).filter((x) => x?.public && digits(x.build_id)), mine = all.find((x) => x.build_id === here.build);
    const b = all.filter((x) => (x.branch || null) === (mine?.branch || null)).sort((a, c) => Date.parse(c.date_published) - Date.parse(a.date_published))[0];
    return b ? { build: b.build_id, name: String(b.version_name || '').slice(0, 40), date: Date.parse(b.date_published) || 0, known: !!mine, from: String(mine?.version_name || '').slice(0, 40) } : null;
  }
  const [code, region] = here.branch.split('/');
  if (!/^\w+$/.test(code)) return null;
  const rows = table(await (await ask(`https://us.version.battle.net/v2/products/${code}/versions`))?.text()), b = rows.find((x) => x.Region === region) || rows.find((x) => x.Region === 'us');
  return /^[0-9a-f]{32}$/i.test(b?.BuildConfig || '') ? { build: b.BuildConfig.toLowerCase(), name: b.VersionsName || '' } : null;
}

/** What's new for a game, or null when it is up to date or nobody can say. */
function compare(store, here, now) {
  if (!here) return null;
  const same = now && now.branch === here.branch ? now : null;
  const behind = same && same.build !== here.build && ((store === 'battlenet' && same.was === here.build) || (store === 'gog' && same.known && same.was === here.build) || (store === 'steam' && BigInt(same.build) > BigInt(here.build)));
  if (!behind && !here.pending) return null;
  return { build: behind ? same.build : 'pending', from: here.name || (behind && same.from) || '', to: (behind && same.name) || '', date: (behind && same.date) || 0 };
}

/** `memory` is kept between runs: { [game id]: what its store last said }. */
function gameUpdates({ memory, fetch, now = Date.now }) {
  const here = new Map(), status = { at: 0, checking: false, failed: [] };
  const able = (games) => games.filter((g) => g.installed && CHECKED.includes(g.store));
  /** Read this PC again. Returns whether anything changed. */
  const look = (games) => {
    const was = JSON.stringify([...here]); here.clear();
    for (const g of able(games)) here.set(g.id, installed(g));
    return JSON.stringify([...here]) !== was;
  };
  let running = null;
  const check = (games, force = false) => (running ??= (async () => {
    look(games); status.checking = true;
    const failed = new Set();
    const queue = able(games).filter((g) => {
      const h = here.get(g.id), k = memory[g.id];
      // Asked again when the build here changed, so a finished update is compared with the newest version.
      return h && !(k && k.branch === h.branch && k.was === h.build && now() - k.at < (force ? SOON : FRESH) && now() >= k.at);
    });
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let g; (g = queue.shift());) {
        const h = here.get(g.id);
        try { memory[g.id] = { ...((await current(g, h, fetch)) || { build: h.build }), branch: h.branch, was: h.build, at: now() }; } catch { failed.add(g.store); }
      }
    }));
    status.failed = [...failed]; status.at = now();
  })().finally(() => { running = null; status.checking = false; }));
  const of = (g) => (g.installed && here.has(g.id) ? compare(g.store, here.get(g.id), memory[g.id]) : null);
  /** True when this game's version could be read and its store answered. */
  const known = (g) => !!here.get(g.id) && !!memory[g.id];
  return { look, check, of, known, status };
}

const BNET = { wow: 'WoW', wow_classic: 'WoW', wow_classic_era: 'WoW', hs_beta: 'WTCG', heroes: 'Hero', prometheus: 'Pro', diablo3: 'D3', osi: 'OSI', fenris: 'Fen', s1: 'S1', s2: 'S2', w3: 'W3', auks: 'AUKS', anbs: 'ANBS' };
/** Where a game is updated: links to try in its store's app, best first. Without a game, the app itself. */
function storeLinks(store, g) {
  const id = g ? num(g) : '';
  return {
    steam: [g ? `steam://nav/games/details/${id}` : 'steam://nav/downloads'], gog: [...(g ? [`goggalaxy://openGameView/${id}`] : []), 'goggalaxy://'],
    battlenet: [`battlenet://${BNET[id] || ''}`], epic: ['com.epicgames.launcher://apps'], xbox: ['ms-windows-store://downloadsandupdates'], ea: ['origin2://library/open'], ubisoft: ['uplay://'],
  }[store] || [];
}
module.exports = { gameUpdates, installed, compare, storeLinks, table, CHECKED };
