'use strict';
// One function per store. Each takes a context and returns an array of games:
// { id, store, name, installed, launch, install?, cover?, lastPlayed?, playMinutes?, path? }
//   launch / install : { url } | { exe, args, cwd } | { aumid }
//   cover            : { files: [on this PC], urls: [online] }, best first
//   exes             : programs that mean the game is running, besides those in path
// To support another store, write a function here and add it to SCANNERS.
const fs = require('node:fs');
const path = require('node:path');
const { parseVdf } = require('./vdf');
const { epicImage, steamArt } = require('./art');
const { timeFiles } = require('./epic-report');

const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch { return null; } };
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const enc = encodeURIComponent;

// ---------- Steam ----------
const STEAM_TOOLS = /^(Steamworks Common Redistributables|Steam Linux Runtime|Proton[ -]|SteamVR$)/i;
const STEAM_BASE = 76561197960265728n;

function steamAccount(root) {
  const users = parseVdf(read(path.join(root, 'config', 'loginusers.vdf')) || '').users || {};
  const ids = Object.keys(users).filter((k) => /^\d{17}$/.test(k));
  return ids.find((k) => users[k].mostrecent === '1') || ids[0] || null;
}

function steamCover(root, appid) {
  const cache = path.join(root, 'appcache', 'librarycache');
  const files = [path.join(cache, String(appid), 'library_600x900.jpg'), path.join(cache, `${appid}_library_600x900.jpg`)];
  // Newer Steam builds put art one folder deeper, under a hash.
  for (const sub of ls(path.join(cache, String(appid)))) {
    if (/^[0-9a-f]{40}$/i.test(sub)) files.push(path.join(cache, String(appid), sub, 'library_600x900.jpg'), path.join(cache, String(appid), sub, 'library_capsule.jpg'));
  }
  return { files, urls: steamArt(appid) };
}

async function steam(ctx) {
  const root = ctx.probe.steam || ctx.steamRoot;
  if (!root || !fs.existsSync(root)) return [];
  const games = new Map();
  const add = (appid, name, extra) => {
    if (!/^\d+$/.test(String(appid)) || !name || STEAM_TOOLS.test(name)) return;
    const prev = games.get(String(appid)) || {};
    games.set(String(appid), {
      id: `steam:${appid}`, store: 'steam', name, installed: false,
      launch: { url: `steam://rungameid/${appid}` }, install: { url: `steam://install/${appid}` },
      cover: steamCover(root, appid), ...prev, ...extra,
    });
  };

  const steamid = steamAccount(root);
  let local = {};
  if (steamid) {
    const account = String(BigInt(steamid) - STEAM_BASE);
    const conf = parseVdf(read(path.join(root, 'userdata', account, 'config', 'localconfig.vdf')) || '');
    local = conf.userlocalconfigstore?.software?.valve?.steam?.apps || {};
  }

  let apiError = null;
  if (ctx.steamKey && steamid) {
    try {
      const u = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${enc(ctx.steamKey)}&steamid=${steamid}&include_appinfo=1&include_played_free_games=1`;
      const res = await ctx.fetch(u, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Steam rejected the Web API key. Check it and save it again.' : `Steam answered with error ${res.status}. Rescan later.`);
      for (const g of (await res.json()).response?.games || []) {
        add(g.appid, g.name, { playMinutes: g.playtime_forever || 0, lastPlayed: (g.rtime_last_played || 0) * 1000 });
      }
    } catch (e) { apiError = e.name === 'TimeoutError' ? 'Steam took too long to answer. Showing installed games only.' : e.message.replace(ctx.steamKey, '***'); }
  }

  const folders = parseVdf(read(path.join(root, 'steamapps', 'libraryfolders.vdf')) || read(path.join(root, 'config', 'libraryfolders.vdf')) || '').libraryfolders || {};
  const libs = new Set([path.normalize(root)]);
  for (const v of Object.values(folders)) {
    const p = typeof v === 'string' ? v : v.path;
    if (p && path.isAbsolute(p)) libs.add(path.normalize(p));
  }
  for (const lib of libs) {
    const apps = path.join(lib, 'steamapps');
    for (const f of ls(apps)) {
      if (!/^appmanifest_\d+\.acf$/.test(f)) continue;
      const s = parseVdf(read(path.join(apps, f)) || '').appstate;
      if (!s) continue;
      const mine = local[s.appid] || {};
      const extra = { manifest: path.join(apps, f), path: path.join(apps, 'common', s.installdir || ''),
        // A game that is being updated loses the "installed" flag but keeps its build number.
        installed: (Number(s.stateflags) & 4) === 4 || Number(s.buildid) > 0 };
      const last = Math.max(Number(s.lastplayed) || 0, Number(mine.lastplayed) || 0) * 1000;
      const prev = games.get(String(s.appid));
      if (last > (prev?.lastPlayed || 0)) extra.lastPlayed = last;
      if (prev?.playMinutes === undefined && mine.playtime) extra.playMinutes = Number(mine.playtime) || 0;
      add(s.appid, s.name, extra);
    }
  }
  const list = [...games.values()];
  list.warning = apiError;
  return list;
}

// ---------- Epic ----------
// Two launchers to read. The classic one keeps .item manifests and catcache.bin
// under ProgramData. The rebuilt one ("eglv2") keeps a log and JSON caches under
// LocalAppData, and may have replaced only some of the classic files.
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const isGame = (cats) => cats.some((c) => c === 'games' || c.startsWith('games/')) && !cats.some((c) => /^(addons|digitalextras|engines|plugins)/.test(c));
const epicLinks = (ns, item, app) => {
  const url = (action) => `com.epicgames.launcher://apps/${enc(`${ns}:${item}:${app}`)}?action=${action}&silent=true`;
  return { launch: { url: url('launch') }, install: { url: url('install') }, epic: { namespace: ns, itemId: item } };
};
/** Calls fn(object, key) for every object in a JSON tree. Epic's cache layouts aren't documented and do change. */
function walk(node, fn, key = '', depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return;
  if (!Array.isArray(node)) fn(node, key);
  for (const [k, v] of Object.entries(node)) walk(v, fn, k, depth + 1);
}
function findFiles(dir, name, depth = 4) {
  let out = [];
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isFile() && e.name === name) out.push(path.join(dir, name));
    else if (e.isDirectory() && depth > 0) out = out.concat(findFiles(path.join(dir, e.name), name, depth - 1));
  }
  return out;
}
/** Epic keeps { items: [{ artifactId, totalTime }] } with seconds. Accept that shape anywhere, or keyed by game. */
function epicPlaytimes(tree) {
  const mins = new Map();
  walk(tree, (o, key) => {
    const total = [o.totalTime, o.total_time, o.totalTimeSeconds, o.totalPlaytimeSeconds, o.totalPlayTime].map((x) => (typeof x === 'string' && x.trim() ? Number(x) : x)).find(Number.isFinite);
    const app = o.artifactId ?? o.artifact_id ?? o.appName ?? o.app_name ?? key;
    if (typeof app === 'string' && app && Number.isFinite(total) && total >= 0 && total < 3.2e8) mins.set(app, Math.max(mins.get(app) || 0, Math.round(total / 60)));
  });
  return mins;
}

async function epic(ctx) {
  const classic = [path.join(ctx.programData, 'Epic', 'EpicGamesLauncher', 'Data')];
  const modern = ctx.localAppData ? [path.join(ctx.localAppData, 'com.epicgames.eglv2')] : [];
  if (ctx.probe.epicData && path.isAbsolute(ctx.probe.epicData)) { classic.push(ctx.probe.epicData); modern.push(ctx.probe.epicData); }

  // Catalog: item id -> { title, cats, art, app, namespace }
  const catalog = new Map(), owned = new Map();
  const learn = (it, id) => {
    if (!it || typeof it !== 'object' || !(it.id || id)) return null;
    const c = { id: it.id || id, namespace: it.namespace, title: it.title, cats: arr(it.categories).map((x) => String(x?.path ?? x)), art: epicImage(it.keyImages), addon: !!it.mainGameItem,
      app: arr(it.releaseInfo).find((r) => r?.appId && (!r.platform || arr(r.platform).includes('Windows')))?.appId };
    catalog.set(c.id, c);
    return c;
  };
  for (const d of classic) {
    const raw = read(path.join(d, 'Catalog', 'catcache.bin'));
    if (!raw) continue;
    let list = []; try { list = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); } catch { /* format changed */ }
    for (const it of arr(list)) { const c = learn(it); if (c?.app && !c.addon) owned.set(c.app, c); }
  }
  for (const d of modern) for (const f of findFiles(path.join(d, 'cache'), 'catalog-cache.json')) {
    for (const [id, v] of Object.entries(json(f)?.items || {})) learn(v?.item || v, id);
  }
  for (const d of modern) for (const f of findFiles(path.join(d, 'cache'), 'library-cache.json')) {
    walk(json(f), (o) => {
      const c = catalog.get(o.catalogItemId || o.itemId);
      if (c && !c.addon) { const app = o.artifactId || o.appName || c.app; if (app) owned.set(app, { ...c, namespace: c.namespace || o.namespaceId || o.namespace }); }
    });
  }

  const games = new Map();
  const put = (app, g) => games.set(app, { ...games.get(app), id: `epic:${app}`, store: 'epic', ...g });
  for (const [app, c] of owned) if (c.title && isGame(c.cats)) put(app, { name: c.title, installed: false, ...epicLinks(c.namespace, c.id, app) });

  const manifest = (f) => {
    const m = json(f);
    if (!m?.AppName || !arr(m.AppCategories).includes('games')) return null;
    return m.MainGameAppName && m.MainGameAppName !== m.AppName ? null : m; // null: an add-on
  };
  for (const d of classic) for (const f of ls(path.join(d, 'Manifests'))) {
    const m = f.endsWith('.item') && manifest(path.join(d, 'Manifests', f));
    if (m) put(m.AppName, { name: m.DisplayName, installed: !m.bIsIncompleteInstall, path: m.InstallLocation, exes: m.LaunchExecutable ? [m.LaunchExecutable] : [], ...epicLinks(m.CatalogNamespace, m.CatalogItemId, m.AppName) });
  }
  for (const d of modern) {
    // Append-only log: the last line for each installation is its current state.
    const latest = new Map();
    for (const line of (read(path.join(d, 'installations.jsonl')) || read(path.join(d, 'installations.jsonl.prev')) || '').split('\n')) {
      let e; try { e = JSON.parse(line); } catch { continue; }
      if (e?.installationId) latest.set(e.installationId, e);
    }
    const v1 = path.join(d, 'import-scan', 'v1-items'); // classic manifests kept from the move
    const kept = new Map(ls(v1).map((f) => manifest(path.join(v1, f))).filter(Boolean).map((m) => [m.AppName, m]));
    for (const e of latest.values()) {
      if (e.deleted || e.parentInstallationId || !e.dir || !e.artifactId || !fs.existsSync(e.dir)) continue;
      const c = catalog.get(e.itemId), old = kept.get(e.artifactId);
      if (c && (c.addon || (c.cats.length && !isGame(c.cats)))) continue;
      put(e.artifactId, { name: c?.title || old?.DisplayName || games.get(e.artifactId)?.name || e.dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop(),
        installed: e.complete !== false, path: e.dir, exes: e.launchExecutable ? [e.launchExecutable] : [], ...epicLinks(e.namespace, e.itemId, e.artifactId) });
    }
  }

  const saved = ctx.localAppData ? [path.join(ctx.localAppData, 'EpicGamesLauncher', 'Saved')] : [];
  const files = [...new Set([...modern, ...saved].flatMap((d) => [...findFiles(path.join(d, 'cache'), 'playtime-cache.json'), ...timeFiles([d])]))];
  const times = new Map(); // one file per Epic account, so a second account's 0 mustn't replace real hours
  for (const f of files) for (const [app, mins] of epicPlaytimes(json(f))) times.set(app, Math.max(times.get(app) || 0, mins));
  const list = [...games.values()].filter((g) => g.name);
  for (const g of list) {
    const art = catalog.get(g.epic.itemId)?.art || owned.get(g.id.slice(5))?.art;
    if (art) g.cover = { urls: [art] };
    const mins = times.get(g.id.slice(5)) ?? times.get(g.epic.itemId);
    if (mins !== undefined) g.playMinutes = mins;
  }
  if (!list.length) list.warning = 'No Epic games found. Open the Epic Games Launcher once, then rescan.';
  else {
    const n = list.filter((g) => g.playMinutes).length;
    list.warning = n ? `Hours read from Epic for ${n} ${n === 1 ? 'game' : 'games'}.`
      : files.length ? 'Epic’s hours file was found but Headquarters couldn’t read any hours from it. Headquarters times your games itself.'
        : 'Epic keeps no hours on this PC that Headquarters can read. Headquarters times your games itself.';
  }
  return list;
}

// ---------- Xbox / Microsoft Store ----------
async function xbox(ctx) {
  return arr(ctx.probe.xbox).map((x) => {
    const plain = (s) => (s && !/^ms-resource:/i.test(s) ? s : '');
    return {
      id: `xbox:${x.pfn}`, store: 'xbox', installed: true, path: x.path,
      name: plain(x.startName) || plain(x.title) || x.package.split('.').pop().replace(/([a-z])([A-Z])/g, '$1 $2'),
      launch: { aumid: x.aumid },
      cover: x.logo && !/^ms-resource:/i.test(x.logo) ? { files: [path.join(x.path, x.logo)] } : undefined,
    };
  });
}

// ---------- GOG ----------
async function gog(ctx) {
  return arr(ctx.probe.gog).filter((g) => g.name && g.exe && !g.dependsOn).map((g) => ({
    id: `gog:${g.id}`, store: 'gog', name: g.name, installed: true, path: g.path,
    launch: { exe: g.exe, args: splitArgs(g.args), cwd: g.cwd || g.path },
  }));
}
function splitArgs(s) {
  return (s || '').match(/(?:[^\s"]+|"[^"]*")+/g)?.map((a) => a.replace(/"/g, '')) || [];
}

// ---------- Ubisoft Connect ----------
async function ubisoft(ctx) {
  return arr(ctx.probe.ubisoft).filter((u) => u.path && /^\d+$/.test(u.id)).map((u) => ({
    id: `ubisoft:${u.id}`, store: 'ubisoft', installed: true, path: u.path,
    name: u.path.replace(/[\\/]+$/, '').split(/[\\/]/).pop(),
    launch: { url: `uplay://launch/${u.id}/0` },
  }));
}

// ---------- EA app ----------
async function ea(ctx) {
  const rows = [
    ...arr(ctx.probe.ea),
    ...arr(ctx.probe.uninstall).filter((u) => /Electronic Arts/i.test(u.publisher) && !/^EA (app|Desktop)$/i.test(u.name)),
  ];
  const games = new Map();
  for (const r of rows) {
    if (!r.path) continue;
    const xml = read(path.join(r.path, '__Installer', 'installerdata.xml'));
    const ids = [...(xml || '').matchAll(/<contentID>\s*([\w.:-]+)\s*<\/contentID>/gi)].map((m) => m[1]);
    if (!ids.length) continue;
    const title = xml.match(/<gameTitle locale="en_US">\s*([^<]+?)\s*</i)?.[1];
    if (games.has(ids[0])) continue;
    games.set(ids[0], {
      id: `ea:${ids[0]}`, store: 'ea', installed: true, path: r.path,
      name: (r.name || title || r.key).replace(/[™®]/g, '').replace(/&amp;/g, '&'),
      launch: { url: `origin2://game/launch?offerIds=${ids.map(enc).join(',')}&autoDownload=1` },
    });
  }
  return [...games.values()];
}

// ---------- Battle.net ----------
// uninstall uid -> code Battle.net expects after "launch"
const BNET = {
  wow: 'WoW', wow_classic: 'WoW_wow_classic', wow_classic_era: 'WoW_wow_classic_era',
  hs_beta: 'WTCG', heroes: 'Hero', prometheus: 'Pro', diablo3: 'D3', osi: 'OSI', fenris: 'Fen',
  s1: 'S1', s2: 'S2', w3: 'W3', auks: 'AUKS', anbs: 'ANBS',
};
async function battlenet(ctx) {
  const rows = arr(ctx.probe.uninstall).filter((u) => /Blizzard|Activision/i.test(u.publisher));
  const client = rows.find((r) => /^Battle\.net$/i.test(r.name));
  if (!client?.path) return [];
  const exe = path.join(client.path, 'Battle.net.exe');
  return rows.flatMap((r) => {
    const uid = r.uninstall.match(/--uid=([\w-]+)/i)?.[1]?.toLowerCase();
    if (!uid || uid === 'battle.net' || r === client) return [];
    // An unknown code still opens Battle.net, where the game can be started by hand.
    return [{ id: `battlenet:${uid}`, store: 'battlenet', name: r.name, installed: true, path: r.path,
      launch: { exe, args: BNET[uid] ? [`--exec=launch ${BNET[uid]}`] : [], cwd: client.path } }];
  });
}

const SCANNERS = { steam, epic, xbox, gog, ubisoft, ea, battlenet };

/** Runs every scanner. One store failing never hides the others. */
async function scanAll(ctx) {
  const stores = {}, games = [];
  await Promise.all(Object.entries(SCANNERS).map(async ([store, fn]) => {
    try {
      const found = await fn(ctx);
      games.push(...found);
      stores[store] = { ok: true, count: found.length, installed: found.filter((g) => g.installed).length, message: found.warning || null };
    } catch (e) { stores[store] = { ok: false, count: 0, installed: 0, message: e.message }; }
  }));
  return { games, stores };
}
module.exports = { scanAll, SCANNERS, splitArgs };
