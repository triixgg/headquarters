'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module');
const { parseVdf } = require('../src/vdf');
const { scanAll, splitArgs } = require('../src/scanners');
const { EMPTY, SCRIPT } = require('../src/probe');
const { BASE, PRESETS, HOMES, CHOICES, loadLook, normalizeTheme, textContrast } = require('../ui/theme');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'headquarters-'));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const vdfPath = (p) => p.replace(/\\/g, '\\\\'); // Steam doubles the backslashes in Windows paths
const acf = (id, name, flags = 4) => `"AppState"\n{\n "appid" "${id}"\n "name" "${name}"\n "StateFlags" "${flags}"\n "installdir" "${name}"\n "LastPlayed" "1700000000"\n}`;

function world() {
  const root = tmp(), steam = path.join(root, 'Steam'), lib2 = path.join(root, 'lib2'), pd = path.join(root, 'pd'), ea = path.join(root, 'ea');
  put(path.join(steam, 'config/loginusers.vdf'), '"users"{ "76561197960265729"{ "MostRecent" "0" } "76561197960265738"{ "MostRecent" "1" } }');
  put(path.join(steam, 'steamapps/libraryfolders.vdf'), `"libraryfolders"{ "0"{ "path" "${vdfPath(steam)}" } "1"{ "path" "${vdfPath(lib2)}" } }`);
  put(path.join(steam, 'steamapps/appmanifest_10.acf'), acf(10, 'Alpha'));
  put(path.join(steam, 'steamapps/appmanifest_228980.acf'), acf(228980, 'Steamworks Common Redistributables'));
  put(path.join(lib2, 'steamapps/appmanifest_20.acf'), acf(20, 'Beta \\"Quoted\\"', 1026));
  put(path.join(steam, 'userdata/10/config/localconfig.vdf'), '"UserLocalConfigStore"{"Software"{"Valve"{"Steam"{"apps"{"10"{"LastPlayed" "1750000000" "Playtime" "90"}}}}}}');
  const m = (o) => JSON.stringify({ AppCategories: ['public', 'games'], CatalogNamespace: 'ns', CatalogItemId: 'item', InstallLocation: 'C:\\G', ...o });
  const man = path.join(pd, 'Epic/EpicGamesLauncher/Data/Manifests');
  put(path.join(man, 'a.item'), `\uFEFF${m({ AppName: 'Fern', DisplayName: 'Fern Gully', MainGameAppName: 'Fern' })}`);
  put(path.join(man, 'b.item'), m({ AppName: 'FernDLC', DisplayName: 'Fern DLC', MainGameAppName: 'Fern' }));
  put(path.join(man, 'c.item'), m({ AppName: 'UE', DisplayName: 'Engine', AppCategories: ['engines'] }));
  put(path.join(man, 'd.item'), '{broken');
  put(path.join(pd, 'Epic/EpicGamesLauncher/Data/Catalog/catcache.bin'), Buffer.from(JSON.stringify([
    { id: 'item', namespace: 'ns', title: 'Fern Gully', categories: [{ path: 'games' }], releaseInfo: [{ appId: 'Fern' }], keyImages: [{ type: 'DieselGameBoxTall', url: 'https://x/y.jpg' }] },
    { id: 'i2', namespace: 'n2', title: 'Owned Only', categories: [{ path: 'games' }], releaseInfo: [{ appId: 'Own', platform: ['Windows'] }] },
    { id: 'i3', namespace: 'n2', title: 'Extra', categories: [{ path: 'games' }, { path: 'addons' }], releaseInfo: [{ appId: 'X' }] },
  ])).toString('base64'));
  put(path.join(ea, '__Installer/installerdata.xml'), '<x><contentIDs><contentID>71715</contentID><contentID>71715_pc</contentID></contentIDs><gameTitle locale="en_US">Speed</gameTitle></x>');
  const probe = { ...EMPTY, steam,
    xbox: [{ aumid: 'P_1!Game', pfn: 'P_1', package: 'Studio.WildAcre', startName: '', title: 'ms-resource:Name', path: '/x', logo: 'l.png' }],
    gog: [{ id: '5', name: 'Old Game', exe: 'C:\\g.exe', args: '-a "b c"', path: 'C:\\', cwd: '' }, { id: '6', name: 'DLC', exe: 'x', dependsOn: '5' }],
    ubisoft: [{ id: '4', path: 'C:/Games/Harbour/' }], ea: [{ key: 'speed', name: '', path: ea }],
    uninstall: [{ name: 'Battle.net', publisher: 'Blizzard Entertainment', path: '/bn', uninstall: '--uid=battle.net' }, { name: 'Hearthstone', publisher: 'Blizzard Entertainment', path: '/hs', uninstall: '"x.exe" --lang=enUS --uid=hs_beta' }] };
  return { root, probe, programData: pd };
}

test('reads Valve files with comments, escapes and odd casing', () => {
  const v = parseVdf('// hi\n"Root"\n{\n "Path" "C:\\\\Games" // note\n "Sub" { "a" "1" }\n}');
  assert.equal(v.root.path, 'C:\\Games'); assert.equal(v.root.sub.a, '1');
});

test('finds games in every store', async () => {
  const { games, stores } = await scanAll(world());
  const g = Object.fromEntries(games.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(g).sort(), ['battlenet:hs_beta', 'ea:71715', 'epic:Fern', 'epic:Own', 'gog:5', 'steam:10', 'steam:20', 'ubisoft:4', 'xbox:P_1']);
  assert.equal(g['steam:10'].playMinutes, 90); assert.equal(g['steam:10'].lastPlayed, 1750000000000);
  assert.equal(g['steam:20'].name, 'Beta "Quoted"'); assert.equal(g['steam:20'].installed, false);
  assert.equal(g['epic:Fern'].installed, true); assert.equal(g['epic:Fern'].cover.urls[0], 'https://x/y.jpg');
  assert.equal(g['epic:Fern'].launch.url, 'com.epicgames.launcher://apps/ns%3Aitem%3AFern?action=launch&silent=true');
  assert.equal(g['epic:Own'].installed, false);
  assert.equal(g['xbox:P_1'].name, 'Wild Acre'); assert.equal(g['ubisoft:4'].name, 'Harbour'); assert.equal(g['ea:71715'].name, 'Speed');
  assert.deepEqual(g['battlenet:hs_beta'].launch.args, ['--exec=launch WTCG']);
  assert.ok(Object.values(stores).every((s) => s.ok));
});

test('a Steam key adds owned games; a bad key keeps installed ones and never leaks', async () => {
  const w = world(), key = 'A'.repeat(32);
  const good = await scanAll({ ...w, steamKey: key, fetch: async (u) => { assert.match(u, /steamid=76561197960265738/); return { ok: true, json: async () => ({ response: { games: [{ appid: 10, name: 'Alpha', playtime_forever: 500 }, { appid: 99, name: 'Owned', playtime_forever: 0 }] } }) }; } });
  const a = good.games.find((g) => g.id === 'steam:10');
  assert.equal(a.playMinutes, 500); assert.equal(a.installed, true);
  assert.equal(good.games.find((g) => g.id === 'steam:99').installed, false);
  const bad = await scanAll({ ...w, steamKey: key, fetch: async () => { throw new Error(`failed ${key}`); } });
  assert.ok(bad.games.some((g) => g.id === 'steam:10')); assert.ok(!bad.stores.steam.message.includes(key));
});

test('details', () => {
  assert.deepEqual(splitArgs('-a "b c" --x="y z"'), ['-a', 'b c', '--x=y z']);
  assert.ok(!SCRIPT.includes('"'), 'the PowerShell script is passed as one argument, so no double quotes');
});

test('themes: presets are readable and imports are made safe', () => {
  for (const p of PRESETS) { const c = textContrast(normalizeTheme(p)); assert.ok(c >= 4.5, `${p.name} ${c}`); }
  assert.equal(new Set(PRESETS.map((p) => p.name)).size, PRESETS.length);
  const t = normalizeTheme({ colors: { bg: 'url(x)' }, cardSize: 9e9, nav: '__proto__', bgImage: 'https://evil/x.png', sections: [null, { view: 'nope', limit: -4 }] });
  assert.equal(t.colors.bg, BASE.colors.bg); assert.equal(t.cardSize, 420); assert.equal(t.nav, 'left'); assert.equal(t.bgImage, '');
  assert.deepEqual(t.sections, [{ title: '', source: 'all', view: 'covers', limit: 0 }]);
});

test('home pages use views that exist, and none is a shelf', () => {
  assert.ok(!('spines' in CHOICES.view));
  for (const o of HOMES) assert.deepEqual(normalizeTheme({ sections: o.sections }).sections, o.sections, o.name);
  assert.equal(normalizeTheme({ corners: 'x' }).corners, 'round'); assert.equal(normalizeTheme({ corners: 'cut' }).corners, 'cut');
});

test('looks saved before 0.6 carry over', () => {
  const mine = { ...normalizeTheme({ name: 'Mine', colors: { bg: '#101010' } }), spineSize: 300, sections: [{ title: 'On the shelf', source: 'installed', view: 'spines', limit: 0 }, { title: 'Faves', source: 'favorites', view: 'row', limit: 3 }] };
  delete mine.corners;
  const used = loadLook({ theme: mine, saved: [mine] });
  assert.equal(used.theme.name, 'Mine', 'a saved theme stays in use'); assert.equal(used.saved.length, 1);
  assert.deepEqual(used.theme.sections, [{ title: 'Installed', source: 'installed', view: 'covers', limit: 0 }, { title: 'Faves', source: 'favorites', view: 'row', limit: 3 }]);
  const edited = loadLook({ theme: { ...mine, colors: { ...mine.colors, bg: '#202020' } }, saved: [mine] });
  assert.equal(edited.theme.name, BASE.name); assert.deepEqual(edited.saved.map((t) => t.name), ['Mine', 'Mine (my changes)']); assert.equal(edited.saved[1].colors.bg, '#202020');
  assert.deepEqual(loadLook(JSON.parse(JSON.stringify(edited))), edited, 'only happens once');
  assert.equal(loadLook(null).theme.name, BASE.name);
  assert.equal(normalizeTheme({ sections: [{ title: 'Favourites', source: 'favorites', view: 'row' }] }).sections[0].title, 'Favorites');
  assert.deepEqual([12, 0, true, 'x', undefined].map((deskBlur) => normalizeTheme({ deskBlur }).deskBlur), [true, false, true, false, false]); // pixels in 0.9
  assert.equal(normalizeTheme({ sceneDim: 400 }).sceneDim, 95);
  const older = { ...mine }; delete older.shell;
  assert.equal(loadLook({ v: 2, theme: older, saved: [older] }).theme.shell, 'open', 'themes saved edge to edge stay that way');
  assert.equal(normalizeTheme(PRESETS[1]).shell, 'window');
  const v7 = normalizeTheme(PRESETS[1]); delete v7.behind; delete v7.deskTint;
  assert.equal(normalizeTheme(v7).behind, 'desktop', '0.7 themes get the see-through menu');
  assert.equal(normalizeTheme({ ...v7, bgImage: 'data:image/png;base64,AA==' }).behind, 'painted', 'but a chosen picture keeps showing');
});

test('main process: scan, edit, launch and add a game (Electron stubbed)', async () => {
  const w = world(), exe = path.join(w.root, 'my game.exe');
  let user = path.join(w.root, 'user');
  put(exe, '');
  put(path.join(w.root, 'Spindle/spindle.json'), JSON.stringify({ user: { 'steam:20': { fav: true } } }));
  const on = {}, pushed = [], h = {}, opened = [], frame = {};
  let chosen = exe; const asked = [], jpg = Uint8Array.from([0xff, 0xd8, 1]).buffer;
  class Win { constructor() { this.webContents = { mainFrame: frame, setWindowOpenHandler() {}, on() {}, send: (n, s) => pushed.push(s) }; } once() {} on(n, f) { on[n] = f; } loadFile() {} isDestroyed() { return false; } hide() { opened.hidden = true; } isFullScreen() { return true; } isMaximized() { return false; } isVisible() { return false; } isMinimized() { return false; } getBounds() { return { x: 0, y: 0, width: 9, height: 9 }; } hookWindowMessage() {} getNativeWindowHandle() { return Buffer.alloc(8); } setTitleBarOverlay() {} }
  const stub = {
    screen: { getDisplayMatching: () => ({ bounds: {}, workArea: {} }) }, nativeImage: {},
    app: { requestSingleInstanceLock: () => true, on() {}, setAppUserModelId() {}, getApplicationNameForProtocol: () => '', whenReady: () => Promise.resolve(), isPackaged: false, getVersion: () => '1.2.3', getPath: (n) => (n === 'appData' ? w.root : user), setPath: (_n, p) => { user = p; }, quit() {} }, BrowserWindow: Win, Menu: { setApplicationMenu() {}, buildFromTemplate() {} }, Notification: { isSupported: () => false },
    dialog: { showOpenDialog: async () => ({ canceled: !chosen, filePaths: [chosen] }) }, ipcMain: { handle: (n, f) => { h[n] = f; } }, net: { isOnline: () => true, fetch: async (u) => { asked.push(u); return u === 'https://x/y.jpg' ? { ok: true, arrayBuffer: async () => jpg } : /storesearch/.test(u) && /old%20game/.test(u) ? { ok: true, json: async () => ({ items: [{ type: 'app', name: 'Old Game 2', id: 1 }, { type: 'app', name: 'Old Game®', id: 7 }] }) } : /apps\/7\//.test(u) ? { ok: true, arrayBuffer: async () => jpg } : { ok: false }; } }, Tray: class { setToolTip() {} setContextMenu() {} on() {} destroy() {} }, protocol: { registerSchemesAsPrivileged() {}, handle: (_n, f) => { h.cover = f; } },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString() },
    shell: { openExternal: async (u) => { opened.push(u); }, openPath: async () => '' },
  };
  const load = Module._load;
  Module._load = (n, ...a) => (n === 'electron' ? stub : n === './probe' ? { EMPTY, probe: async () => w.probe } : load(n, ...a));
  process.env.ProgramData = w.programData;
  try { require('../src/main'); } finally { Module._load = load; }
  await new Promise((r) => setTimeout(r, 20));
  const call = (n, ...a) => h[n]({ senderFrame: frame }, ...a);
  assert.deepEqual((await call('load')).value.games, []);
  const s = (await call('scan')).value;
  assert.equal(s.games.length, 9); assert.ok(s.games.find((g) => g.id === 'steam:20').fav, 'data from before the rename is kept'); assert.ok(!('launch' in s.games[0]));
  await new Promise((r) => setTimeout(r, 60));
  const pic = async (id) => (await h.cover({ url: `cover://g/${encodeURIComponent(id)}` })).status;
  assert.equal(await pic('epic:Fern'), 200); assert.equal(await pic('gog:5'), 200, 'found by exact title on Steam'); assert.equal(await pic('epic:Own'), 404);
  assert.ok(pushed.at(-1).games.find((g) => g.id === 'gog:5').cover);
  assert.equal((await call('update', 'gog:5', { baseHours: '12.5' })).value.games.find((g) => g.id === 'gog:5').playMinutes, 750);
  let kept = false; on.close({ preventDefault: () => { kept = true; } }); assert.equal(kept, false, 'closes normally when nothing is running');
  await call('play', 'epic:Fern'); on.close({ preventDefault: () => { kept = true; } }); assert.ok(kept && opened.hidden, 'stays in the tray after starting a game'); assert.match(opened[0], /^com\.epicgames/);
  await call('install', 'epic:Own'); assert.match(opened[1], /action=install/);
  const u = (await call('update', 'steam:10', { name: 'Renamed', tags: ['x', 'x', ' '], fav: 1 })).value.games.find((g) => g.id === 'steam:10');
  assert.equal(u.name, 'Renamed'); assert.deepEqual(u.tags, ['x']);
  assert.match((await call('play', 'nope')).error, /no longer in your library/);
  const added = (await call('addManual')).value; assert.ok(added.games.some((g) => g.name === 'my game'));
  await call('update', 'steam:10', { name: '' });
  assert.equal((await call('scan')).value.games.find((g) => g.id === 'steam:10').fav, true, 'edits survive a rescan');
  assert.match((await call('setSteamKey', 'short')).error, /32 letters/);
  assert.equal((await h.load({ senderFrame: {} })).error, 'Blocked.');
  const saved = fs.readFileSync(path.join(w.root, 'Spindle/spindle.json'), 'utf8'); assert.ok(JSON.parse(saved).manual.length === 1);
});

test('new Epic launcher: installs, titles, covers and hours', async () => {
  const w = world(), lad = path.join(w.root, 'lad'), d = path.join(lad, 'com.epicgames.eglv2'), dir = path.join(w.root, 'Fortnite'), gone = path.join(w.root, 'gone');
  fs.mkdirSync(dir);
  const line = (o) => JSON.stringify({ namespace: 'fn', itemId: 'F1', artifactId: 'Fortnite', dir, complete: true, ...o });
  put(path.join(d, 'installations.jsonl'), ['{"version":1,"entries":3}', line({ installationId: 'a', dir: gone }), line({ installationId: 'a', launchExecutable: 'Bin/FortniteLauncher.exe' }),
    line({ installationId: 'b', artifactId: 'Dead' }), '{"installationId":"b","deleted":true}', line({ installationId: 'c', artifactId: 'Dlc', parentInstallationId: 'a' }), '{torn'].join('\n'));
  put(path.join(d, 'cache/prod/catalog-cache.json'), JSON.stringify({ items: {
    F1: { item: { title: 'Fortnite', keyImages: [{ type: 'DieselGameBoxTall', url: 'https://x/f.jpg' }], categories: [{ path: 'games' }], releaseInfo: null } },
    item: { item: { title: 'Fern Gully', keyImages: [{ type: 'DieselGameBox', url: 'https://x/wide.jpg' }, { type: 'DieselGameBoxTall', url: 'https://x/new.jpg' }], categories: [{ path: 'games' }] } } } }));
  fs.rmSync(path.join(w.programData, 'Epic/EpicGamesLauncher/Data/Catalog'), { recursive: true });
  const run = async (playtime) => {
    put(path.join(d, 'cache/prod/account/x/playtime-cache.json'), JSON.stringify(playtime));
    const { games } = await scanAll({ ...w, localAppData: lad });
    return Object.fromEntries(games.filter((g) => g.store === 'epic').map((g) => [g.id, g]));
  };
  let g = await run([{ accountId: 'x', artifactId: 'Fortnite', totalTime: 7200 }]);
  assert.deepEqual(Object.keys(g).sort(), ['epic:Fern', 'epic:Fortnite']);
  assert.equal(g['epic:Fortnite'].name, 'Fortnite'); assert.equal(g['epic:Fortnite'].playMinutes, 120); assert.equal(g['epic:Fortnite'].cover.urls[0], 'https://x/f.jpg');
  assert.equal(g['epic:Fern'].cover.urls[0], 'https://x/new.jpg', 'classic manifest + new catalogue still gets art');
  g = await run({ entries: { Fern: { totalTime: 600 } } }); assert.equal(g['epic:Fern'].playMinutes, 10);
  g = await run({ surprise: 'new format' }); assert.equal(g['epic:Fern'].playMinutes, undefined);
});

// Layout as described by public projects that read these files. Not copied from a real PC; IDs are invented.
test('new Epic launcher: library with nested app IDs, unfinished installs and two accounts', async () => {
  const w = world(), lad = path.join(w.root, 'lad'), d = path.join(lad, 'com.epicgames.eglv2'), prod = path.join(d, 'cache/prod');
  const dirs = ['done', 'half'].map((n) => path.join(w.root, n)); for (const x of dirs) fs.mkdirSync(x);
  const entry = (o) => JSON.stringify({ namespace: 'n1', complete: true, launchExecutable: 'Game.exe', ...o });
  put(path.join(d, 'installations.jsonl'), ['{"version":1,"writtenAt":"2026-12-01T00:00:00Z","entries":2}', entry({ installationId: '1', itemId: 'I1', artifactId: 'Done', dir: dirs[0] }), entry({ installationId: '2', itemId: 'I2', artifactId: 'Half', dir: dirs[1], complete: false })].join('\n'));
  const item = (title) => ({ item: { title, categories: [{ path: 'public' }, { path: 'games' }, { path: 'applications' }], keyImages: [{ type: 'DieselGameBoxTall', url: `https://x/${title}.jpg` }] } });
  put(path.join(prod, 'catalog-cache.json'), JSON.stringify({ schemaVersion: 1, locale: 'en-US', items: { I1: item('Done'), I2: item('Half'), I3: item('Owned') } }));
  put(path.join(prod, 'account/a/library-cache.json'), JSON.stringify({ items: [{ appId: { namespaceId: 'n3', itemId: 'I3', appName: 'OwnedApp' }, title: 'Owned', owned: true }] }));
  put(path.join(prod, 'account/a/playtime-cache.json'), JSON.stringify({ items: [{ accountId: 'a', artifactId: 'Done', totalTime: 7200 }] }));
  put(path.join(prod, 'account/b/playtime-cache.json'), JSON.stringify({ items: [{ accountId: 'b', artifactId: 'Done', totalTime: 0 }] }));
  const g = Object.fromEntries((await scanAll({ ...w, localAppData: lad })).games.map((x) => [x.id, x]));
  assert.equal(g['epic:Done'].installed, true); assert.equal(g['epic:Done'].playMinutes, 120, 'a second account without hours changes nothing'); assert.equal(g['epic:Done'].cover.urls[0], 'https://x/Done.jpg');
  assert.equal(g['epic:Half'].installed, false, 'still downloading');
  assert.equal(g['epic:OwnedApp'].installed, false); assert.match(g['epic:OwnedApp'].install.url, /apps\/n3%3AI3%3AOwnedApp\?/);
});

test('folders: make, rename, fill, empty and delete, without touching games', () => {
  const { allFolders, saveFolder, removeFolder } = require('../src/folders');
  const d = { folders: [], user: { a: { tags: ['Old one'], fav: true }, gone: { tags: ['Old one'] } } }, among = ['a', 'b'];
  assert.deepEqual(allFolders(d), ['Old one'], 'collections from before 0.8 show up as folders');
  assert.equal(saveFolder(d, { was: null, name: '  Co-op,  nights ', ids: [], among }), 'Co-op nights');
  assert.deepEqual(allFolders(d), ['Co-op nights', 'Old one'], 'empty folders stay');
  saveFolder(d, { was: 'Old one', name: 'Classics', ids: ['b'], among });
  assert.deepEqual(d.user, { a: { tags: [], fav: true }, b: { tags: ['Classics'] }, gone: { tags: ['Classics'] } }, 'games not listed keep their folder');
  assert.throws(() => saveFolder(d, { was: null, name: 'classics', ids: [], among }), /already/);
  assert.throws(() => saveFolder(d, { was: null, name: ' ', ids: [], among }), /name/);
  removeFolder(d, 'Classics');
  assert.deepEqual(allFolders(d), ['Co-op nights']);
  assert.equal(d.user.a.fav, true);
});

test('genres: Steam tags, other stores by title, and failures left for next time', async () => {
  const { findGenres, fromTags, pickTitle } = require('../src/genres');
  assert.deepEqual(fromTags([{ tagid: 1663, weight: 5 }, { tagid: 19, weight: 9 }, { tagid: 1774, weight: 4 }, { tagid: 42, weight: 99 }]), ['Action', 'Shooter']);
  assert.equal(pickTitle('The Quest: Game of the Year Edition', [{ type: 'app', id: 1, name: 'The Quest 2' }, { type: 'app', id: 2, name: 'The Quest' }]), 2);
  assert.equal(pickTitle('The Quest', [{ type: 'app', id: 1, name: 'The Quest 2' }]), null, 'never a sequel');
  const got = {}, found = (id, g) => { got[id] = g; };
  const reply = (o) => ({ ok: true, json: async () => o });
  const fetch = async (u) => (u.includes('storesearch') ? reply({ items: u.includes('hades') ? [{ type: 'app', id: 7, name: 'Hades' }] : [] })
    : reply({ response: { store_items: [{ appid: 5, tags: [{ tagid: 1664, weight: 1 }] }, { appid: 7, tags: [{ tagid: 1716, weight: 1 }] }] } }));
  const games = [{ id: 'steam:5', name: 'P' }, { id: 'epic:x', name: 'Hades' }, { id: 'epic:f', name: 'Fortnite' }, { id: 'gog:n', name: 'Nobody Knows' }];
  await findGenres(games, fetch, found, 0);
  assert.deepEqual(got, { 'epic:f': ['Shooter', 'Action', 'Survival'], 'gog:n': [], 'steam:5': ['Puzzle'], 'epic:x': ['Roguelike'] });
  const none = {}; await findGenres(games.slice(0, 2), async () => { throw new Error('offline'); }, (id, g) => { none[id] = g; }, 0);
  assert.deepEqual(none, {}, 'offline is not remembered as no genre');
});

test('backgrounds: any picture, GIF or video is copied unchanged and served, and nothing else is', async () => {
  const b = require('../src/backgrounds'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-')), dir = path.join(root, 'backgrounds');
  const make = (n, bytes) => { const f = path.join(root, n); fs.writeFileSync(f, Buffer.concat([Buffer.from(bytes, 'latin1'), Buffer.alloc(64, 7)])); return f; };
  const gif = await b.addFile(dir, make('wrong name.png', 'GIF89a')), mp4 = await b.addFile(dir, make('a.mp4', '\0\0\0\x18ftypisom'));
  assert.match(gif, /^cover:\/\/bg\/[0-9a-f]{40}\.gif$/); assert.equal(normalizeTheme({ bgImage: gif }).bgImage, gif);
  const r = await b.serve(dir, gif); assert.equal(r.headers.get('content-type'), 'image/gif'); assert.equal((await r.arrayBuffer()).byteLength, 70, 'not re-encoded');
  const part = await b.serve(dir, mp4, 'bytes=4-7'); assert.equal(part.status, 206); assert.equal(await part.text(), 'ftyp'); assert.equal(part.headers.get('content-range'), 'bytes 4-7/76');
  await assert.rejects(b.addFile(dir, make('x.png', 'MZ not a picture')), /can’t be used/);
  for (const bad of ['cover://bg/../../secret.gif', 'cover://bg/', 'file:///c:/x.gif']) assert.equal((await b.serve(dir, bad)).status, 404);
  assert.equal(b.addData(dir, b.asData(dir, gif)), gif, 'survives export and import');
  b.prune(dir, null); assert.equal(fs.readdirSync(dir).length, 2, 'nothing goes when settings are missing');
  b.prune(dir, { theme: {}, saved: [{ bgImage: gif }] }); assert.deepEqual(fs.readdirSync(dir), [gif.slice(11)]);
});

test('item shop: Festival items are left out; the rest of the real answer shape is tidied, saved, and survives the service being away', async () => {
  const { itemShop } = require('../src/shop'), dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'shop-')), 'shop');
  const br = { name: 'Test Skin', type: { displayValue: 'Outfit' }, rarity: { displayValue: 'Rare' }, images: { icon: 'https://evil.example/x.png', smallIcon: 'https://fortnite-api.com/s.png' } };
  const e = (o) => ({ regularPrice: 800, finalPrice: 800, offerId: JSON.stringify(o).length + 'v2', layout: { id: 'A', name: 'Late', index: 9 }, layoutId: 'A.98', sortPriority: -1, tileSize: 'Size_1_x_1', inDate: '2026-12-27T00:00:00Z', outDate: '2026-12-30T23:59:59.999Z', colors: { color1: '2da99bff', color2: 'red;}' }, ...o });
  const answer = { status: 200, data: { date: '2026-12-29T00:00:00Z', entries: [e({ brItems: [br] }), e({ layoutId: 'A.99', bundle: { name: 'Big Bundle', image: 'https://fortnite-api.com/b.png' }, regularPrice: 2600, finalPrice: 1800, banner: { value: '800 V-Bucks Off' }, brItems: [br, br], tileSize: 'Size_2_x_1' }),
    e({ layout: { id: 'B', name: 'Early', index: 1 }, layoutId: 'B.99', brItems: [{ ...br, name: 'Wave', type: { displayValue: 'Emote' } }] }),
    e({ tracks: [{ title: 'Song', artist: 'Someone' }] }), e({ instruments: [{ name: 'Drums', type: { displayValue: 'Drum Kit' } }] }), e({ brItems: [{ ...br, name: 'Guitar Axe', type: { displayValue: 'Pickaxe' } }], instruments: [{ name: 'Guitar', type: { displayValue: 'Guitar' } }] }),
    e({ layoutId: 'A.97', bundle: { name: 'Band Bundle' }, brItems: [br], instruments: [{ name: 'Bass', type: { displayValue: 'Bass' } }] }), e({ layout: null, layoutId: 'alc.0', brItems: [br] }), e({ brItems: null, devName: '' }), null].filter(Boolean) } };
  let clock = Date.parse('2026-12-29T10:00:00Z'), up = true; const asked = [];
  const fetch = async (u) => { asked.push(u); if (!up) throw new Error('offline'); return u.endsWith('/v2/shop') ? { ok: true, json: async () => answer } : { ok: true, arrayBuffer: async () => Uint8Array.from([0xff, 0xd8, 1]).buffer }; };
  const shop = itemShop({ dir, fetch, now: () => clock }), got = await shop.get();
  assert.deepEqual(got.sections.map((s) => [s.name, s.offers.map((o) => o.name)]), [['Early', ['Wave']], ['Late', ['Big Bundle', 'Test Skin', 'Band Bundle']], ['More items', ['Test Skin']]]);
  const [big, skin] = got.sections[1].offers; assert.deepEqual([big.kind, big.was, big.price, big.wide, big.note, big.items.length], ['Bundle', 2600, 1800, true, '800 V-Bucks Off', 2]);
  assert.equal(skin.image, null, 'pictures only come from known places'); assert.deepEqual(skin.colors, ['#2da99b']);
  assert.ok(got.today && !got.old); await shop.get(); assert.equal(asked.length, 1, 'not asked again within minutes');
  assert.equal(await shop.image('https://evil.example/x.png'), null); assert.equal((await shop.image('https://fortnite-api.com/b.png')).length, 3); await shop.image('https://fortnite-api.com/b.png'); assert.equal(asked.length, 2);
  up = false; clock += 864e5; const later = await itemShop({ dir, fetch, now: () => clock }).get(); assert.ok(later.old && !later.today && later.sections.length === 3, 'the saved copy shows offline');
  await assert.rejects(itemShop({ dir: `${dir}2`, fetch, now: () => clock }).get(), /internet connection/);
});

test('themes: a picture can fill the window, and text colors are optional and checked', () => {
  const { fillsWindow, menuInk } = require('../ui/theme'), pic = 'data:image/png;base64,AA==', old = normalizeTheme({ behind: 'desktop', bgImage: pic });
  assert.deepEqual([old.bgArea, old.textColors], ['panel', { menu: '', heading: '', small: '' }], 'saved themes look the same as before');
  assert.equal(fillsWindow(old), false); assert.equal(fillsWindow(normalizeTheme({ ...old, bgArea: 'window' })), true); assert.equal(fillsWindow(normalizeTheme({ bgArea: 'window' })), false, 'only with a picture');
  const t = normalizeTheme({ bgArea: 'nope', textColors: { menu: '#ff8800', heading: 'red;}', extra: '#000000' } });
  assert.deepEqual([t.bgArea, t.textColors, menuInk(t), menuInk(old)], ['panel', { menu: '#ff8800', heading: '', small: '' }, '#ff8800', old.colors.text]);
  assert.ok(textContrast(normalizeTheme({ textColors: { small: '#111111' } })) < 4.5, 'an unreadable choice is noticed');
});

test('game updates: installed builds are compared with each store, and nothing is guessed', async () => {
  const { gameUpdates, storeLinks } = require('../src/game-updates'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
  const file = (p, s) => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; };
  const steam = (id, build, flags = 4, more = '') => ({ id: `steam:${id}`, store: 'steam', installed: true, path: path.join(root, 'steamapps/common/x'), manifest: file(`steamapps/appmanifest_${id}.acf`, `"AppState"\n{\n "appid" "${id}"\n "StateFlags" "${flags}"\n "buildid" "${build}"\n${more}}`) });
  const old = 'a'.repeat(32), cur = 'b'.repeat(32);
  const info = (key) => `Branch!STRING:0|Active!DEC:1|Build Key!HEX:16|Version!STRING:0|Product!STRING:0\neu|1|${key}|1.0|fenris\n`;
  file('d4/.build.info', info(old)); file('gog/goggame-5.info', '{"gameId":"5","buildId":"100"}'); file('odd/goggame-6.info', '{"gameId":"6","buildId":"999"}'); file('none/goggame-7.info', '{"gameId":"7"}');
  const gog = (n, dir) => ({ id: `gog:${n}`, store: 'gog', installed: true, path: path.join(root, dir) });
  const games = [steam(1, 10), steam(2, 20), steam(3, 5, 4, ' "UserConfig"\n {\n "BetaKey" "beta"\n }\n'), steam(4, 7, 6), steam(5, 30), gog(5, 'gog'), gog(6, 'odd'), gog(7, 'none'),
    { id: 'battlenet:fenris', store: 'battlenet', installed: true, path: path.join(root, 'd4') }, { id: 'epic:x', store: 'epic', installed: true, path: root }];
  const asked = []; let up = true, clock = 1e12;
  const builds = { items: [{ build_id: '100', branch: null, public: true, version_name: '1.0', date_published: '2026-01-01T00:00:00+0000' }, { build_id: '101', branch: null, public: true, version_name: '1.1', date_published: '2026-02-01T00:00:00+0000' }, { build_id: '102', branch: 'beta', public: true, date_published: '2026-03-01T00:00:00+0000' }, { build_id: '103', branch: null, public: false, date_published: '2026-04-01T00:00:00+0000' }] };
  const fetch = async (u) => {
    asked.push(u); if (!up) throw new Error('offline');
    if (u.includes('gog.com')) return { ok: true, status: 200, json: async () => builds };
    if (u.includes('battle.net')) return { ok: true, status: 200, text: async () => `Region!STRING:0|BuildConfig!HEX:16|VersionsName!String:0\n## seqn = 1\nus|${old}|1.0\neu|${cur}|1.1\n` };
    const id = u.split('/').pop(); if (id === '5') return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => ({ data: { [id]: { depots: { branches: { public: { buildid: { 1: '11', 2: '19', 3: '9', 4: '7' }[id], timeupdated: '1700000000' }, beta: { buildid: '5' } } } } } }) };
  };
  const memory = {}, n = gameUpdates({ memory, fetch, now: () => clock }); await n.check(games);
  const due = () => games.filter((g) => n.of(g)).map((g) => g.id);
  assert.deepEqual(due(), ['steam:1', 'steam:4', 'gog:5', 'battlenet:fenris'], 'behind, or flagged by Steam itself; not beta players, newer builds or unknown ones');
  assert.deepEqual([n.of(games[5]).from, n.of(games[5]).to, n.of(games[8]).to, n.of(games[0]).date], ['1.0', '1.1', '1.1', 1.7e12]);
  assert.ok(!asked.some((u) => /epic|\/x$/.test(u)) && !n.known(games[7]) && !n.known(games[9]));
  const count = asked.length; await n.check(games); assert.equal(asked.length, count, 'not asked again right away');
  // Updated in the store: the note goes away without asking anyone.
  steam(1, 11); steam(4, 7); file('d4/.build.info', info(cur)); file('gog/goggame-5.info', '{"buildId":"101"}'); assert.ok(n.look(games)); assert.deepEqual(due(), []); assert.equal(asked.length, count);
  up = false; clock += 864e5; await n.check(games); assert.deepEqual(n.status.failed.sort(), ['battlenet', 'gog', 'steam']); assert.deepEqual(due(), []);
  assert.deepEqual(storeLinks('steam', games[0]), ['steam://nav/games/details/1']); assert.deepEqual(storeLinks('battlenet', games[8]), ['battlenet://Fen']);
});

test('covers: titles with ™ match, and newer Steam games use the address Steam gives', async () => {
  const { findArt, plain } = require('../src/art');
  assert.equal(plain('Apex Legends™'), plain('Apex Legends'));
  assert.equal(plain('Pokémon® Go'), 'pokemon go');
  const reply = (o) => ({ ok: true, json: async () => o });
  const fetch = async (u) => (u.includes('storesearch') ? reply({ items: [{ type: 'app', id: 1, name: 'Battlefield™ 2042' }, { type: 'app', id: 9, name: 'Battlefield™ 6' }] })
    : reply({ response: { store_items: [{ appid: 9, assets: { asset_url_format: 'steam/apps/9/${FILENAME}?t=5', library_capsule: 'abc/library_600x900.jpg' } }] } }));
  const url = await findArt({ id: 'ea:x', name: 'Battlefield 6' }, fetch, async (u) => u.includes('/abc/'));
  assert.equal(url, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/9/abc/library_600x900.jpg?t=5');
});

test('Epic: hours files under other names are read, and the report holds no values', () => {
  const { epicReport, timeFiles } = require('../src/epic-report');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'epic-')), f = path.join(root, 'cache/0123456789abcdef0123456789abcdef/user-play_time.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ email: 'someone@example.com', items: [{ accountId: '0123456789abcdef0123456789abcdef', artifactId: 'SecretGame', totalTime: 4242 }] }));
  assert.deepEqual(timeFiles([root]), [f]);
  const text = epicReport({ roots: [['New', root], ['Old', path.join(root, 'nope')]], games: [{ playMinutes: 0 }] });
  assert.match(text, /totalTime: number above 0/); assert.match(text, /Old: not there/);
  for (const secret of ['someone@', '0123456789abcdef', 'SecretGame', '4242', root]) assert.ok(!text.includes(secret), secret);
});

test('daily hours: counts play, not corrections or edits', () => {
  const { recordDays, forgetChange, dayOf } = require('../src/days');
  const t0 = new Date(2026, 11, 1, 12).getTime(), h = 36e5, log = { days: {}, seen: {} };
  recordDays(log, [{ id: 'a', playMinutes: 5000 }], t0); assert.deepEqual(log.days, {}, 'earlier hours have no day');
  recordDays(log, [{ id: 'a', playMinutes: 5060 }], t0 + 2 * h); recordDays(log, [{ id: 'a', playMinutes: 5060 }], t0 + 30 * h);
  assert.deepEqual(log.days, { '2026-12-01': 60 });
  recordDays(log, [{ id: 'a', playMinutes: 5180, lastPlayed: t0 + 26 * h }], t0 + 72 * h);
  assert.equal(log.days['2026-12-02'], 120, 'goes to the day it was last played');
  recordDays(log, [{ id: 'a', playMinutes: 9000 }], t0 + 73 * h); assert.equal(log.days['2026-12-04'], undefined, 'a jump longer than the time that passed is a correction');
  forgetChange(log, { id: 'a', playMinutes: 9030 }, t0 + 74 * h); recordDays(log, [{ id: 'a', playMinutes: 9030 }], t0 + 75 * h);
  assert.equal(Object.keys(log.days).length, 2); assert.equal(dayOf(t0), '2026-12-01');
});

test('tracker times the right game', async () => {
  const { Tracker } = require('../src/tracker');
  const r = tmp(), a = path.join(r, 'A'), b = path.join(r, 'B');
  for (const f of ['A/Bin/Game.exe', 'A/Only.exe', 'A/CrashReportClient.exe', 'B/Game.exe', 'B/_CommonRedist/x.exe']) put(path.join(r, f), '');
  let t = 0, procs = [], files = {}; const time = {}; let changes = 0, lookups = 0;
  const k = new Tracker({ now: () => t, interval: 30_000, onChange: () => changes++, onTime: (id, ms) => { time[id] = (time[id] || 0) + ms; },
    processes: async () => procs.map(([name, pid]) => ({ name, pid })), paths: async (p) => { lookups++; return new Map(p.filter((x) => files[x]).map((x) => [x, files[x]])); } });
  await k.setGames([{ id: 'a', dir: a }, { id: 'b', dir: b }, { id: 'x', store: 'xbox', dir: 'C:\\WindowsApps\\p', exes: ['Halo.exe'] }, { id: 'm', exes: ['D:\\m\\mine.exe'] }]);
  assert.ok(!k.byName.has('crashreportclient.exe') && !k.byName.has('x.exe'));
  files = { 1: path.join(b, 'Game.exe'), 3: 'E:\\XboxGames\\Halo\\Content\\Halo.exe', 4: 'D:\\other\\mine.exe' };
  procs = [['game.exe', 1], ['only.exe', 2], ['halo.exe', 3], ['mine.exe', 4], ['chrome.exe', 5]];
  await k.tick(); t = 30_000; await k.tick(); t = 9e6; await k.tick();
  assert.deepEqual(time, { b: 90_000, a: 90_000, x: 90_000 }, 'sleep is capped; same-named program elsewhere is ignored');
  assert.equal(lookups, 1, 'each program is looked up once');
  procs = []; await k.tick(); assert.equal(k.active.size, 0); assert.equal(changes, 2);
});

test('updates: download, wait, install only when asked', async () => {
  const { startUpdates } = require('../src/updates');
  const { EventEmitter } = require('node:events');
  const u = new EventEmitter(); let checks = 0, installs = 0, offline = false;
  u.checkForUpdates = async () => { checks++; if (offline) throw new Error('offline'); }; u.quitAndInstall = () => installs++;
  const k = startUpdates({ packaged: true, load: () => u, onChange() {}, timer() {} });
  assert.equal(checks, 1); u.emit('update-not-available'); assert.equal(k.status.state, 'current');
  offline = true; await k.check(); assert.equal(k.status.state, 'error'); offline = false;
  k.install(); assert.equal(installs, 0);
  await k.check(); u.emit('update-available', { version: '9.0.0' }); u.emit('update-downloaded', { version: '9.0.0' });
  assert.deepEqual(k.status, { state: 'ready', version: '9.0.0' });
  const n = checks; await k.check(); assert.equal(checks, n); k.install(); assert.equal(installs, 1);
  assert.equal(startUpdates({ packaged: false, load: () => assert.fail(), onChange() {} }).status.state, 'folder');
});
