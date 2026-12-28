'use strict';
// Finds each game's genres. Steam's players tag every game, and Steam shares those tags without a key.
// Games from other stores are looked up on Steam by title.
const { plain, bare, pickTitle, steamItems } = require('./art');
// Steam's tag numbers. Several tags can mean one genre.
const TAGS = {
  19: 'Action', 21: 'Adventure', 122: 'RPG', 1774: 'Shooter', 1663: 'Shooter', 3814: 'Shooter', 9: 'Strategy', 1676: 'Strategy', 1677: 'Strategy',
  599: 'Simulation', 699: 'Racing', 701: 'Sports', 1664: 'Puzzle', 1625: 'Platformer', 1667: 'Horror', 1743: 'Fighting', 1662: 'Survival',
  1716: 'Roguelike', 3959: 'Roguelike', 3810: 'Sandbox', 1695: 'Open world', 128: 'MMO', 1754: 'MMO', 597: 'Casual', 1666: 'Card games', 32322: 'Card games',
  1621: 'Music', 1752: 'Music', 3799: 'Visual novel', 1687: 'Stealth', 12472: 'Management', 4328: 'Management', 1645: 'Tower defence',
};
const GENRES = [...new Set(Object.values(TAGS))].sort();
// Big games that aren't on Steam, or are listed there under another name.
const KNOWN = {
  fortnite: ['Shooter', 'Action', 'Survival'], valorant: ['Shooter', 'Action'], 'league of legends': ['Strategy', 'Action'], 'teamfight tactics': ['Strategy'], 'legends of runeterra': ['Card games', 'Strategy'],
  minecraft: ['Sandbox', 'Survival', 'Adventure'], 'minecraft launcher': ['Sandbox', 'Survival', 'Adventure'], 'minecraft for windows': ['Sandbox', 'Survival', 'Adventure'], roblox: ['Sandbox', 'Casual'], 'genshin impact': ['RPG', 'Open world', 'Action'], 'honkai star rail': ['RPG', 'Strategy'], 'zenless zone zero': ['Action', 'RPG'],
  'world of warcraft': ['MMO', 'RPG'], 'world of warcraft classic': ['MMO', 'RPG'], hearthstone: ['Card games', 'Strategy'], starcraft: ['Strategy'], 'starcraft ii': ['Strategy'], 'heroes of the storm': ['Strategy', 'Action'], 'diablo iii': ['RPG', 'Action'], 'warcraft iii reforged': ['Strategy'], 'escape from tarkov': ['Shooter', 'Survival'],
  'rocket league': ['Sports', 'Racing'], 'fall guys': ['Platformer', 'Casual'],
  'grand theft auto v': ['Action', 'Open world', 'Shooter'], 'alan wake 2': ['Horror', 'Adventure', 'Action'],
};
/** Turns Steam's weighted tags into at most four genres, strongest first. */
function fromTags(tags) {
  const top = (Array.isArray(tags) ? tags : []).filter((t) => t?.tagid).sort((a, b) => (b.weight || 0) - (a.weight || 0)).slice(0, 12);
  return [...new Set(top.map((t) => TAGS[t.tagid]).filter(Boolean))].slice(0, 4);
}
async function askSteam(appids, fetch) {
  const items = await steamItems(appids, { include_tag_count: 20 }, fetch);
  return new Map(items.map((i) => [String(i.appid ?? i.id), fromTags(i.tags)]));
}
async function search(name, fetch) {
  const res = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(bare(name))}&cc=us&l=english`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Steam answered ${res.status}`);
  return pickTitle(name, (await res.json()).items);
}
/** Calls found(id, genres) for every game that got an answer. An empty list means Steam doesn't know it. */
async function findGenres(games, fetch, found, pause = 350) {
  const wanted = new Map(), add = (appid, id) => wanted.set(String(appid), [...(wanted.get(String(appid)) || []), id]);
  let misses = 0;
  for (const g of games) {
    const steam = /^steam:(\d+)$/.exec(g.id), known = KNOWN[plain(g.name)];
    if (known) { found(g.id, known); continue; }
    if (steam) { add(steam[1], g.id); continue; }
    if (misses > 2) continue; // offline, or Steam wants a break: the rest wait for the next scan
    try { const app = await search(g.name, fetch); misses = 0; if (app) add(app, g.id); else found(g.id, []); } catch { misses++; }
    await new Promise((r) => setTimeout(r, pause));
  }
  const ids = [...wanted.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    let got; try { got = await askSteam(ids.slice(i, i + 50), fetch); } catch { return; }
    for (const [appid, genres] of got) for (const id of wanted.get(appid) || []) found(id, genres);
  }
}
module.exports = { GENRES, TAGS, findGenres, fromTags, pickTitle };
