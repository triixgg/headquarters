'use strict';
const { app, BrowserWindow, clipboard, Menu, Notification, dialog, ipcMain, nativeImage, net, protocol, screen, safeStorage, shell, Tray } = require('electron');
const { spawn, execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const { probe, EMPTY } = require('./probe');
const { scanAll } = require('./scanners');
const { JsonStore } = require('./store');
const { Tracker } = require('./tracker');
const { findArt, imageType } = require('./art');
const { startUpdates } = require('./updates');
const { findGenres } = require('./genres');
const { allFolders, clean, saveFolder, removeFolder } = require('./folders');
const { allowSnapping, keepClear, blurBehind } = require('./windows');
const backgrounds = require('./backgrounds');
const { itemShop } = require('./shop');
const { gameUpdates, storeLinks } = require('./game-updates');
const { epicReport } = require('./epic-report');
const { recordDays, forgetChange } = require('./days');

const UI = path.join(__dirname, '..', 'ui', 'index.html');
const URL_SCHEMES = new Set(['steam:', 'com.epicgames.launcher:', 'uplay:', 'origin2:']);
const EXE = /\.(exe|lnk|bat|cmd|url)$/i;

protocol.registerSchemesAsPrivileged([{ scheme: 'cover', privileges: { standard: true, secure: true, stream: true } }]);

const ICON = path.join(__dirname, '..', 'ui', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

// The app used to be called Spindle. Keep using that data folder if it's there, so
// games, themes, hours and the encrypted Steam key all carry over untouched.
const OLD_DATA = path.join(app.getPath('appData'), 'Spindle');
const RENAMED = fs.existsSync(path.join(OLD_DATA, 'spindle.json'));
if (RENAMED) app.setPath('userData', OLD_DATA);

// On Windows the desktop shows through behind the menu. Windows only allows that without its own title bar, so the
// page draws a strip to drag the window by, and Windows puts its three buttons on it.
const STRIP = 34;
const FRAME = process.platform === 'win32'
  ? { transparent: true, backgroundColor: '#00000000', titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: STRIP } }
  : { backgroundColor: '#0c0d0f' };
let paper = { at: 0, light: null };
/** With Windows' "Transparency effects" switched off, a blurred window would turn solid black, so it stays clear. */
let effects = true;
function readEffects(done) {
  execFile('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'EnableTransparency'], { windowsHide: true }, (e, o) => { effects = !!e || !/0x0\s*$/.test(o.trim()); done(); });
}
let wantBlur = false, blurred = false;
function applyBlur() {
  const on = wantBlur && effects;
  if (process.platform === 'win32' && win && !win.isDestroyed() && on !== blurred && blurBehind(win, on)) blurred = on;
}
/** How dark and how light the desktop wallpaper is (0 to 1), so the menu text can be kept readable on it. */
function wallpaper() {
  if (process.platform !== 'win32') return null;
  try {
    const f = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper'), at = fs.statSync(f).mtimeMs;
    if (at !== paper.at) {
      const px = nativeImage.createFromBuffer(fs.readFileSync(f)).resize({ width: 48, height: 27 }).toBitmap(), all = [];
      for (let i = 0; i < px.length; i += 4) all.push((px[i + 2] * 0.3 + px[i + 1] * 0.59 + px[i] * 0.11) / 255);
      all.sort((a, b) => a - b);
      paper = { at, light: all.length ? [all[Math.floor(all.length * 0.15)], all[Math.floor(all.length * 0.85)]] : null };
    }
  } catch { paper = { at: 0, light: null }; }
  return paper.light;
}
const frame = () => {
  const b = win.getBounds(), s = screen.getDisplayMatching(b), same = (a) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
  const full = win.isFullScreen() || same(s.bounds);
  return { max: full || win.isMaximized() || same(s.workArea), full, light: wallpaper(), effects };
};

let win, db, tray, tracker, updates, news, quitting = false, expectGameUntil = 0;
let fortnite;
const theShop = () => (fortnite ||= itemShop({ dir: path.join(app.getPath('userData'), 'shop'), fetch: (...a) => net.fetch(...a) }));
const pictures = () => path.join(app.getPath('userData'), 'backgrounds');
const covers = () => path.join(app.getPath('userData'), 'covers');
const hash = (s) => createHash('sha1').update(s).digest('hex');
const customCover = (id) => path.join(covers(), `custom-${hash(id)}.jpg`);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start);
}

function start() {
  db = new JsonStore(path.join(app.getPath('userData'), RENAMED ? 'spindle.json' : 'headquarters.json'),
    { games: [], stores: {}, manual: [], user: {}, ui: null, steamKey: null, scannedAt: 0, bounds: null, art: {}, genres: {}, latest: {}, told: {}, folders: [], log: { days: {}, seen: {} } });
  // Spelled the British way until 0.9.1.
  for (const k of Object.values(db.data.genres)) k.list = k.list.map((x) => (x === 'Tower defence' ? 'Tower defense' : x));
  backgrounds.prune(pictures(), db.data.ui);
  Menu.setApplicationMenu(null);
  if (process.platform === 'win32') app.setAppUserModelId('local.headquarters.launcher'); // so Windows shows notifications under the app's name
  news = gameUpdates({ memory: db.data.latest, fetch: (...a) => net.fetch(...a) });
  news.look(allGames());
  setInterval(() => checkGames().catch(() => {}), 3 * 60 * 60_000);
  protocol.handle('cover', serveCover);

  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 720, minHeight: 520, ...db.data.bounds,
    title: 'Headquarters', icon: ICON, show: false, ...FRAME,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => win.show());
  // Windows reports some of these late or not at all for see-through windows, so check again once things settle.
  let was = '', later;
  const tell = () => { if (win.isDestroyed()) return; if (process.platform === 'win32') keepClear(win); const f = frame(), s = JSON.stringify(f); if (s !== was) { was = s; win.webContents.send('frame', f); } };
  for (const e of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'resize', 'focus']) win.on(e, () => { tell(); clearTimeout(later); later = setTimeout(tell, 250); });
  win.on('close', (e) => {
    if (!frame().max) { db.data.bounds = win.getBounds(); db.save(); }
    // Stay in the tray while a game runs, so its hours keep counting. Quits by itself afterwards.
    if (!quitting && busy()) { e.preventDefault(); hideToTray(); }
  });
  win.on('session-end', () => { quitting = true; });
  if (process.platform === 'win32') {
    // Double-clicking the title strip: Windows asks for this (WM_SYSCOMMAND) but won't do it itself for a see-through window.
    win.hookWindowMessage(0x0112, (w) => {
      if (![0xf032, 0xf122].includes(w.readUInt32LE(0) & 0xffff) || win.isFullScreen()) return;
      setTimeout(() => { if (win.isDestroyed()) return; if (frame().max) win.unmaximize(); else win.maximize(); }, 0);
    });
    const checkEffects = () => readEffects(() => { applyBlur(); tell(); });
    checkEffects();
    allowSnapping(win); keepClear(win);
    win.on('show', () => keepClear(win));
    win.on('focus', checkEffects);
    const paperWatch = setInterval(() => { if (win.isDestroyed()) clearInterval(paperWatch); else if (win.isVisible() && !win.isMinimized()) tell(); }, 3000);
  }
  // Coming back from a store's app: see whether the update is done.
  const reread = () => { if (news.look(allGames())) push(); };
  win.on('focus', reread);
  const updateWatch = setInterval(() => { if (win.isDestroyed()) clearInterval(updateWatch); else if (win.isVisible() && allGames().some((g) => news.of(g))) reread(); }, 30_000);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (_e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') win.setFullScreen(!win.isFullScreen());
    if (i.key === 'F12') win.webContents.toggleDevTools();
  });
  win.loadFile(UI);
  updates = startUpdates({ packaged: app.isPackaged, onChange: () => push() });

  tracker = new Tracker({
    onTime: (id, ms) => { const u = (db.data.user[id] ??= {}); u.trackedMs = (u.trackedMs || 0) + ms; u.lastPlayed = Date.now(); recordDays(db.data.log, snapshot().games); db.save(); },
    onChange: () => push(),
  });
  watchGames().then(() => tracker.start(() => { if (tray && !busy()) { quitting = true; app.quit(); } }));
}

// ---------- running in the background ----------
const busy = () => tracker?.active.size > 0 || Date.now() < expectGameUntil;
function showWindow() { if (!win) return; tray?.destroy(); tray = null; win.show(); if (win.isMinimized()) win.restore(); win.focus(); }
function hideToTray() {
  win.hide();
  if (tray) return;
  tray = new Tray(ICON);
  tray.setToolTip('Headquarters is timing your game');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Headquarters', click: showWindow }, { label: 'Quit', click: () => { quitting = true; app.quit(); } }]));
  tray.on('click', showWindow);
}
/** Send the latest library to the window without it asking. */
function push() { if (win && !win.isDestroyed()) win.webContents.send('library', snapshot()); }

/** Tell the tracker what to look for. Steam keeps its own hours, so it's left out. */
function watchGames() {
  const target = (f) => { if (!/\.lnk$/i.test(f || '')) return f; try { return shell.readShortcutLink(f).target; } catch { return null; } };
  return tracker.setGames(allGames().filter((g) => g.installed && g.store !== 'steam').map((g) => ({
    id: g.id, store: g.store, dir: g.store === 'manual' ? null : g.path,
    exes: [...(g.exes || []), target(db.data.user[g.id]?.exe), target(g.launch?.exe)].filter((f) => f && base(f) !== 'battle.net.exe'),
  })));
}
const base = (f) => f.split(/[\\/]/).pop().toLowerCase();

// ---------- library ----------
const allGames = () => [...db.data.games, ...db.data.manual];
const find = (id) => {
  const g = allGames().find((x) => x.id === id);
  if (!g) throw new Error('That game is no longer in your library. Rescan to refresh it.');
  return g;
};
/** What the UI gets: no launch commands or keys, just what it displays. */
function snapshot() {
  return {
    games: allGames().map(({ launch, install, cover, epic, exes, manifest, ...g }) => {
      const { trackedMs = 0, baseMinutes = 0, ...u } = db.data.user[g.id] || {};
      const storeMinutes = g.playMinutes;
      return { ...g, ...u, update: news?.of(g) || null, versionKnown: !!news?.known(g), name: u.name || g.name, originalName: g.name, canInstall: !!install,
        genres: u.genres || db.data.genres[g.id]?.list || [], ownGenres: !!u.genres,
        lastPlayed: Math.max(g.lastPlayed || 0, u.lastPlayed || 0),
        // The store's own total wins unless Headquarters has counted more.
        playMinutes: Math.max(storeMinutes || 0, baseMinutes + Math.round(trackedMs / 60_000)) || undefined, baseMinutes,
        timedBy: storeMinutes ? 'store' : 'headquarters', playing: !!tracker?.active.has(g.id),
        cover: cover || u.coverV || db.data.art[g.id]?.url ? `cover://g/${encodeURIComponent(g.id)}?v=${u.coverV || db.data.art[g.id]?.at || 0}` : null };
    }),
    stores: db.data.stores, folders: allFolders(db.data), days: db.data.log.days, scannedAt: db.data.scannedAt, hasSteamKey: !!db.data.steamKey,
    gameCheck: news ? { ...news.status } : { at: 0, checking: false, failed: [] },
    app: { version: app.getVersion(), state: updates?.status.state, next: updates?.status.version },
  };
}

let scanning = null;
function scan() {
  return (scanning ??= (async () => {
    let p = { ...EMPTY }, warning = null;
    try { p = await probe(); } catch (e) { warning = e.message; }
    let steamKey = null;
    if (db.data.steamKey) { try { steamKey = safeStorage.decryptString(Buffer.from(db.data.steamKey, 'base64')); } catch { /* other Windows user */ } }
    const { games, stores } = await scanAll({
      probe: p, steamKey, fetch: (u, o) => net.fetch(u, o),
      steamRoot: path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam'),
      programData: process.env.ProgramData || 'C:\\ProgramData', localAppData: process.env.LOCALAPPDATA,
    });
    if (warning) for (const s of ['xbox', 'gog', 'ubisoft', 'ea', 'battlenet']) stores[s] = { ok: false, count: 0, installed: 0, message: warning };
    // If a store couldn't be read this time, keep what we knew about it.
    const failed = new Set(Object.keys(stores).filter((s) => !stores[s].ok));
    db.data.games = [...games, ...db.data.games.filter((g) => failed.has(g.store))];
    db.data.stores = stores;
    db.data.scannedAt = Date.now();
    recordDays(db.data.log, snapshot().games);
    db.save();
    watchGames().catch(() => {});
    checkGames().catch(() => {});
    fillCovers().catch(() => {});
    fillGenres().catch(() => {});
    return snapshot();
  })().finally(() => { scanning = null; }));
}

// ---------- updates for games ----------
/** Compare installed games with their stores, and say so once for each new version. */
async function checkGames(force = false) {
  const going = news.check(allGames(), force);
  push();
  await going;
  const have = new Set(allGames().map((g) => g.id));
  for (const k of Object.keys(db.data.latest)) if (!have.has(k)) delete db.data.latest[k];
  const fresh = snapshot().games.filter((g) => g.update && !g.hidden && db.data.told[g.id] !== g.update.build);
  for (const g of fresh) db.data.told[g.id] = g.update.build;
  db.save(); push();
  if (fresh.length && !win.isDestroyed() && !win.isFocused() && Notification.isSupported()) {
    const names = fresh.slice(0, 3).map((g) => g.name).join(', ');
    const n = new Notification({ title: fresh.length === 1 ? `${fresh[0].name} has an update` : `${fresh.length} games have updates`, body: fresh.length === 1 ? 'Open Headquarters to go to its store.' : `${names}${fresh.length > 3 ? ` and ${fresh.length - 3} more` : ''}`, icon: ICON });
    n.on('click', () => { showWindow(); win.webContents.send('goto', 'updates'); });
    n.show();
  }
}
/** Bring up a store's own app, on the game's page where the store allows it. */
async function openStore(store, id) {
  const g = id ? find(id) : null;
  if (g) store = g.store;
  for (const url of storeLinks(store, g)) if (process.platform !== 'win32' || store === 'xbox' || app.getApplicationNameForProtocol(url)) return shell.openExternal(url);
  // Battle.net can also be started from its file.
  const exe = store === 'battlenet' && allGames().find((x) => x.store === 'battlenet')?.launch?.exe;
  if (exe) return run({ exe });
  throw new Error(store === 'gog' ? 'GOG Galaxy isn’t installed. Download the new version from your library on gog.com.' : 'That store’s app wasn’t found on this PC. Open it from the Start menu.');
}

// ---------- launching ----------
async function run(cmd) {
  if (cmd.url) {
    if (!URL_SCHEMES.has(new URL(cmd.url).protocol)) throw new Error('This game has a launch link Headquarters does not recognize.');
    return shell.openExternal(cmd.url);
  }
  if (cmd.aumid) return startProcess('explorer.exe', [`shell:AppsFolder\\${cmd.aumid}`]);
  if (!fs.existsSync(cmd.exe)) throw new Error(`${cmd.exe} is missing. Rescan, or pick a new file in the game's details.`);
  if (!/\.exe$/i.test(cmd.exe)) return openPath(cmd.exe);
  try { return await startProcess(cmd.exe, cmd.args || [], cmd.cwd || path.dirname(cmd.exe)); }
  catch (e) {
    if (e.code !== 'EACCES' && e.code !== 'UNKNOWN') throw e;
    return openPath(cmd.exe); // needs administrator approval: let Windows ask for it
  }
}
async function openPath(p) { const err = await shell.openPath(p); if (err) throw new Error(err); }
function startProcess(exe, args, cwd) {
  return new Promise((resolve, reject) => {
    const c = spawn(exe, args, { cwd, detached: true, stdio: 'ignore' });
    c.once('error', reject);
    c.once('spawn', () => { c.unref(); resolve(); });
  });
}

// ---------- covers ----------
async function localImage(f) {
  try { const b = await fs.promises.readFile(f), type = imageType(b); return type ? new Response(b, { headers: { 'content-type': type } }) : null; } catch { return null; }
}
const cachePath = (url) => path.join(covers(), hash(url));
/** Download an image once. False if the address doesn't lead to one. */
async function download(url) {
  if (!url?.startsWith('https://')) return false;
  if (fs.existsSync(cachePath(url))) return true;
  try {
    const res = await net.fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!imageType(buf)) return false;
    fs.mkdirSync(covers(), { recursive: true });
    fs.writeFileSync(cachePath(url), buf);
    return true;
  } catch { return false; }
}
async function serveCover(req) {
  try {
    if (new URL(req.url).host === 'shop') { const b = await theShop().image(new URL(req.url).searchParams.get('u')); return b ? new Response(b, { headers: { 'content-type': imageType(b), 'cache-control': 'max-age=86400' } }) : new Response(null, { status: 404 }); }
    if (new URL(req.url).host === 'bg') return await backgrounds.serve(pictures(), req.url, req.headers?.get('range'));
    const id = decodeURIComponent(new URL(req.url).pathname.slice(1));
    const g = allGames().find((x) => x.id === id);
    if (g) {
      const files = [...(db.data.user[id]?.coverV ? [customCover(id)] : []), ...(g.cover?.files || [])];
      for (const f of files) { const r = await localImage(f); if (r) return r; }
      for (const u of [...(g.cover?.urls || []), db.data.art[id]?.url]) if (await download(u)) return (await localImage(cachePath(u))) || new Response(null, { status: 404 });
    }
  } catch { /* fall through to the drawn cover */ }
  return new Response(null, { status: 404 });
}
const LOOKUP = 2; // raise when title matching improves, so earlier misses are tried again right away
/** Look online for covers the stores didn't leave on this PC. Misses are retried after a week. */
async function fillCovers() {
  const week = 7 * 864e5, queue = [];
  for (const g of db.data.games) {
    const known = db.data.art[g.id];
    if (db.data.user[g.id]?.coverV || known?.url || (known?.v === LOOKUP && Date.now() - known.at < week)) continue;
    queue.push(g);
  }
  let found = 0;
  await Promise.all([1, 2, 3].map(async () => {
    for (let g; (g = queue.shift());) {
      let has = false;
      for (const f of g.cover?.files || []) if (await localImage(f)) { has = true; break; }
      if (!has) for (const u of g.cover?.urls || []) if (await download(u)) { has = true; break; }
      if (has) continue;
      const url = await findArt(g, (u, o) => net.fetch(u, o), download);
      if (url || net.isOnline()) db.data.art[g.id] = { url, at: Date.now(), v: LOOKUP };
      if (url) found++;
    }
  }));
  db.save();
  if (found) push();
}

/** Look up genres for games that have none yet. Unknown titles are tried again after a month. */
let sorting = false;
async function fillGenres() {
  if (sorting) return;
  sorting = true;
  try {
    const month = 30 * 864e5, know = db.data.genres;
    const need = allGames().filter((g) => { const k = know[g.id]; return !k || (!k.list.length && (k.v !== LOOKUP || Date.now() - k.at > month)); }).map((g) => ({ id: g.id, name: db.data.user[g.id]?.name || g.name }));
    if (!need.length) return;
    await findGenres(need, (u, o) => net.fetch(u, o), (id, list) => { know[id] = { list, at: Date.now(), v: LOOKUP }; });
    db.save(); push();
  } finally { sorting = false; }
}

// ---------- calls from the UI ----------
// Errors come back as { error } so the UI can show the plain message.
/** Matches the window buttons to the theme. Returns whether the window fills the screen. */
const look = (o) => {
  if (process.platform === 'win32' && /^#[0-9a-f]{6}$/i.test(o?.symbol)) win.setTitleBarOverlay({ color: '#00000000', symbolColor: o.symbol, height: STRIP });
  if (process.platform === 'win32') keepClear(win);
  if (typeof o?.blur === 'boolean') { wantBlur = o.blur; applyBlur(); }
  return frame();
};

const handle = (name, fn) => ipcMain.handle(name, async (e, ...a) => {
  if (e.senderFrame !== win.webContents.mainFrame) return { error: 'Blocked.' };
  try { return { value: await fn(...a) }; } catch (err) { return { error: err.message }; }
});
const meta = (id) => { find(id); return (db.data.user[id] ??= {}); };
const pick = async (title) => {
  const r = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: [{ name: 'Games and shortcuts', extensions: ['exe', 'lnk', 'bat', 'cmd', 'url'] }] });
  return r.canceled ? null : r.filePaths[0];
};

handle('load', () => ({ ...snapshot(), ui: db.data.ui }));
handle('scan', scan);
handle('look', look);
handle('pickBackground', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose a background', properties: ['openFile'], filters: [{ name: 'Pictures, GIFs and videos', extensions: ['png', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'avif', 'bmp', 'mp4', 'm4v', 'webm'] }, { name: 'All files', extensions: ['*'] }] });
  return r.canceled ? null : backgrounds.addFile(pictures(), r.filePaths[0]);
});
handle('keepBackground', (data) => backgrounds.addData(pictures(), data));
handle('backgroundData', (ref) => backgrounds.asData(pictures(), ref));
handle('saveUi', (ui) => { db.data.ui = ui; db.save(); });
handle('play', async (id) => {
  const g = find(id), u = meta(id);
  await run(u.exe ? { exe: u.exe } : g.launch);
  u.lastPlayed = Date.now(); u.launches = (u.launches || 0) + 1;
  if (g.store !== 'steam') expectGameUntil = Date.now() + 5 * 60_000; // store apps can take a while to start it
  db.save();
  return snapshot();
});
handle('install', (id) => { const g = find(id); if (!g.install) throw new Error('Install this one from its own store app.'); return run(g.install); });
handle('update', (id, p) => {
  const u = meta(id);
  if ('fav' in p) u.fav = !!p.fav;
  if ('hidden' in p) u.hidden = !!p.hidden;
  if ('name' in p) u.name = String(p.name).trim().slice(0, 200) || undefined;
  if ('baseHours' in p) u.baseMinutes = Math.round(Math.min(Math.max(Number(p.baseHours) || 0, 0), 100_000) * 60);
  if ('baseHours' in p) forgetChange(db.data.log, snapshot().games.find((g) => g.id === id));
  if (Array.isArray(p.tags)) u.tags = [...new Set(p.tags.map(clean).filter(Boolean))];
  // An empty box goes back to the genres that were looked up.
  if (Array.isArray(p.genres)) { const own = [...new Set(p.genres.map(clean).filter(Boolean))].slice(0, 8); if (own.length) u.genres = own; else delete u.genres; }
  db.save();
  return snapshot();
});
handle('saveFolder', (p) => { const folder = saveFolder(db.data, { was: p.was, name: p.name, ids: p.ids, among: allGames().map((g) => g.id).filter((id) => p.among.includes(id)) }); db.save(); return { ...snapshot(), folder }; });
handle('removeFolder', (name) => { removeFolder(db.data, name); db.save(); return snapshot(); });
handle('setCover', (id, dataUrl) => {
  const u = meta(id);
  if (dataUrl === null) { delete u.coverV; fs.rmSync(customCover(id), { force: true }); }
  else {
    const m = /^data:image\/jpeg;base64,([\w+/=]+)$/.exec(dataUrl);
    if (!m) throw new Error('That image could not be read. Try a JPG or PNG.');
    fs.mkdirSync(covers(), { recursive: true });
    fs.writeFileSync(customCover(id), Buffer.from(m[1], 'base64'));
    u.coverV = Date.now();
  }
  db.save();
  return snapshot();
});
handle('setExe', async (id, clear) => {
  const u = meta(id);
  if (clear) delete u.exe;
  else { const f = await pick('Choose the file that starts this game'); if (f) u.exe = f; }
  db.save();
  watchGames();
  return snapshot();
});
handle('addManual', async () => {
  const f = await pick('Choose a game to add');
  if (!f || !EXE.test(f)) return null;
  const id = `manual:${hash(f.toLowerCase()).slice(0, 12)}`;
  if (!db.data.manual.some((g) => g.id === id)) {
    db.data.manual.push({ id, store: 'manual', name: path.basename(f).replace(EXE, ''), installed: true, path: path.dirname(f), launch: { exe: f, args: [], cwd: path.dirname(f) } });
    db.save();
    watchGames();
  }
  return { ...snapshot(), added: id };
});
handle('removeManual', (id) => {
  db.data.manual = db.data.manual.filter((g) => g.id !== id);
  delete db.data.user[id];
  fs.rmSync(customCover(id), { force: true });
  db.save();
  return snapshot();
});
handle('openFolder', async (id) => { const g = find(id); if (g.path) await openPath(g.path); });
handle('setSteamKey', (key) => {
  if (!key) db.data.steamKey = null;
  else {
    if (!/^[0-9A-F]{32}$/i.test(key.trim())) throw new Error('A Steam Web API key is 32 letters and numbers. Check that you copied all of it.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows can't encrypt the key on this account, so it was not saved.");
    db.data.steamKey = safeStorage.encryptString(key.trim()).toString('base64');
  }
  db.save();
  return scan();
});
handle('checkUpdates', async () => { await updates.check(); return snapshot(); });
handle('installUpdate', () => {
  if (tracker.active.size) throw new Error('A game is running. The update will install when you close Headquarters.');
  quitting = true;
  updates.install();
});
// Copies a description of Epic's files, with no values in it, so missing hours can be worked out.
handle('epicReport', () => {
  const local = process.env.LOCALAPPDATA || '', data = process.env.ProgramData || 'C:\\ProgramData';
  const text = epicReport({ games: snapshot().games.filter((g) => g.store === 'epic').map((g) => ({ playMinutes: g.timedBy === 'store' ? g.playMinutes : 0 })),
    roots: [['New launcher', path.join(local, 'com.epicgames.eglv2')], ['Classic launcher, this user', path.join(local, 'EpicGamesLauncher')], ['Classic launcher, shared', path.join(data, 'Epic', 'EpicGamesLauncher')]] });
  clipboard.writeText(text);
  return text;
});
handle('checkGames', async () => { await checkGames(true); return snapshot(); });
handle('openStore', async (store, id) => { await openStore(store, id); });
handle('shop', (force) => theShop().get(!!force));
handle('openShop', () => shell.openExternal('https://www.fortnite.com/item-shop'));
handle('openKeyPage', () => shell.openExternal('https://steamcommunity.com/dev/apikey'));
