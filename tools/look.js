'use strict';
// Runs the app on a real Windows desktop with invented games, uses it with the mouse, and photographs the screen.
const { app, BrowserWindow, nativeImage } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const out = path.resolve('look'); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = `$ProgressPreference='SilentlyContinue'; Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -Name U -Namespace N -MemberDefinition '[DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(int a,int b,string c,int d);[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);[DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,int f,int e);'
function At($x,$y){[void][N.U]::SetCursorPos($x,$y);Start-Sleep -m 120}; function Down{[N.U]::mouse_event(2,0,0,0,0);Start-Sleep -m 120}; function Up{[N.U]::mouse_event(4,0,0,0,0);Start-Sleep -m 60}
`;
// Never blocking: the app runs in this same process and has to answer the mouse meanwhile.
const ps = (s) => new Promise((done, fail) => execFile('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(HEAD + s, 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 40000 }, (e, o) => (e ? fail(e) : done(o.trim()))));
const say = (...a) => console.log('LOOK', ...a);
const shot = async (n) => {
  const f = path.join(out, `${n}.png`);
  await ps(`$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$b.Size); $i.Save('${f}')`);
  const b = nativeImage.createFromPath(f).toJPEG(72).toString('base64');
  for (let i = 0; i < b.length; i += 8000) console.log(`IMG ${n} ${b.slice(i, i + 8000)}`);
};
const drag = (x, y, x2, y2) => ps(`At ${x} ${y}; Down; At ${(x + x2) >> 1} ${(y + y2) >> 1}; At ${x2} ${y2}; Up`);
const click = (x, y, n = 1) => ps(`At ${x} ${y}; ${'[N.U]::mouse_event(2,0,0,0,0);[N.U]::mouse_event(4,0,0,0,0);Start-Sleep -m 60;'.repeat(n)}`);
const data = path.resolve('look-data'); fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, 'headquarters.json'), JSON.stringify({ bounds: { x: 40, y: 30, width: 900, height: 640 }, user: {}, manual: ['Lanternfall', 'Night Ferry', 'Kiln & Quarry', 'Meridian Drift', 'Glasshouse Zero', 'Apex Paddock'].map((name, i) => ({ id: `manual:${i}`, store: 'manual', name, installed: true, launch: { exe: 'x' } })) }));
app.setPath('userData', data);
// Invented installs of real games, some of them old, so the real stores can be asked about them.
const { execFileSync } = require('node:child_process');
const steamDir = 'C:\\Program Files (x86)\\Steam\\steamapps', acf = (id, name, build) => { fs.mkdirSync(path.join(steamDir, 'common', name), { recursive: true }); fs.writeFileSync(path.join(steamDir, `appmanifest_${id}.acf`), `"AppState"\n{\n"appid" "${id}"\n"name" "${name}"\n"StateFlags" "4"\n"installdir" "${name}"\n"buildid" "${build}"\n}`); };
acf(413150, 'Stardew Valley', 1000); acf(646570, 'Slay the Spire', 999999999);
const reg = (k, v) => { for (const [n, x] of Object.entries(v)) execFileSync('reg', ['add', k, '/v', n, '/d', x, '/f']); };
const gogGame = (id, name, build) => { const d = `C:\\Games\\${name}`; fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, `goggame-${id}.info`), JSON.stringify({ gameId: id, buildId: build })); reg(`HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\${id}`, { gameName: name, path: d, exe: `${d}\\game.exe` }); };
gogGame('1423049311', 'Cyberpunk 2077', '60148683633405433');
const un = (key, v) => reg(`HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${key}`, { Publisher: 'Blizzard Entertainment', ...v });
const d4 = 'C:\\Games\\Diablo IV'; fs.mkdirSync(d4, { recursive: true }); fs.writeFileSync(path.join(d4, '.build.info'), `Branch!STRING:0|Active!DEC:1|Build Key!HEX:16|Version!STRING:0|Product!STRING:0\nus|1|${'a'.repeat(32)}|1.0.0.1|fenris\n`);
un('Battle.net', { DisplayName: 'Battle.net', InstallLocation: 'C:\\Games\\Battle.net', UninstallString: 'x.exe --uid=battle.net' }); un('Diablo IV', { DisplayName: 'Diablo IV', InstallLocation: d4, UninstallString: 'x.exe --uid=fenris' });
// The real Steam, asked the way the app asks.
const genres = async () => {
  const { TAGS, findGenres } = require('../src/genres'), t = Date.now();
  try {
    const list = await (await fetch('https://store.steampowered.com/tagdata/populartags/english')).json(), name = new Map(list.map((x) => [x.tagid, x.name]));
    say('tags', Object.entries(TAGS).map(([id, g]) => `${id} ${name.get(Number(id)) || 'MISSING'}=${g}`).join('; '));
  } catch (e) { say('tag list failed', e.message); }
  const games = [['steam:620', 'Portal 2'], ['steam:730', 'Counter-Strike 2'], ['steam:413150', 'Stardew Valley'], ['steam:1245620', 'ELDEN RING'], ['steam:646570', 'Slay the Spire'],
    ['epic:a', 'Hades'], ['epic:b', 'Fortnite'], ['gog:c', 'The Witcher 3: Wild Hunt - Game of the Year Edition'], ['xbox:d', 'Forza Horizon 5'], ['ea:e', 'Dead Space'], ['ubisoft:f', 'Anno 1800'], ['epic:g', 'Rocket League'], ['manual:h', 'Zzqx Not A Game']];
  await findGenres(games.map(([id, name]) => ({ id, name })), fetch, (id, g) => say('genres', games.find((x) => x[0] === id)[1], '->', g.join(', ') || '(none)'));
  const { findArt, imageType } = require('../src/art');
  for (const n of ['Apex Legends', 'Battlefield 6', 'Battlefield™ 6', 'EA SPORTS™ College Football 27', 'EA SPORTS FC 26', 'Among Us 3D']) {
    const u = await findArt({ id: `ea:${n}`, name: n }, fetch, async (x) => { const q = await fetch(x); return q.ok && !!imageType(Buffer.from(await q.arrayBuffer())); }).catch((e) => e.message); say('cover', n, '->', String(u).slice(0, 170));
  }
  say('genre lookup took', Date.now() - t, 'ms');
};
process.on('uncaughtException', (e) => { say('uncaught', e.stack); app.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); app.exit(1); });
app.whenReady().then(async () => {
  await Promise.all([wait(2500), genres()]);
  const win = BrowserWindow.getAllWindows()[0], js = (s) => win.webContents.executeJavaScript(s), box = () => JSON.stringify(win.getBounds());
  win.webContents.on('console-message', (e) => say('console', e.level, e.message));
  const paint = async (n, css) => {
    const w = new BrowserWindow({ width: 1280, height: 800, x: 0, y: 0, frame: false, show: true }); await w.loadURL('data:text/html,<body>'); await w.webContents.executeJavaScript(`document.body.style.cssText=${JSON.stringify(`margin:0;height:100vh;background:${css}`)}`);
    await wait(500); const f = path.join(out, `wall-${n}.bmp.png`); fs.writeFileSync(f, (await w.webContents.capturePage()).toPNG()); w.destroy();
    say('wallpaper', n, await ps(`[N.U]::SystemParametersInfo(20,0,'${f}',3)`)); await wait(900);
  };
  const theme = async (n) => { await js(`setTheme(${JSON.stringify(n)})`.replace('setTheme', '((n)=>{ui.theme=normalizeTheme(PRESETS.find((p)=>p.name===n));applyTheme(ui.theme);render()})')); await wait(700); };
  await ps(`(New-Object -ComObject Shell.Application).MinimizeAll()`); await wait(800);
  await paint('alpine', await js(`sceneImage(normalizeTheme(PRESETS[1]))+' center/cover'`));
  win.restore(); win.show(); win.focus(); await wait(1200);
  say('start', box(), 'data', await js('JSON.stringify(document.body.dataset)')); await shot('1-start');
  let b = win.getBounds();
  await drag(b.x + 450, b.y + 14, b.x + 500, b.y + 44); await wait(300); say('drag strip +50,+30', box());
  b = win.getBounds(); await drag(b.x + b.width - 2, b.y + 300, b.x + b.width - 62, b.y + 300); await wait(300); say('resize right -60', box());
  b = win.getBounds(); await drag(b.x + 300, b.y + b.height - 2, b.x + 300, b.y + b.height - 42); await wait(300); say('resize bottom -40', box());
  b = win.getBounds(); await drag(b.x + 1, b.y + 300, b.x + 31, b.y + 300); await wait(300); say('resize left +30', box());
  b = win.getBounds(); await click(b.x + 90, b.y + 150); await wait(400); say('menu click opens', await js('state.page'));
  await click(b.x + 450, b.y + 12, 2); await wait(900); say('double-click strip maximized', box(), win.isMaximized(), await js('document.body.dataset.max')); await shot('2-max');
  { const c = win.getBounds(); await click(c.x + 450, c.y + 12, 2); await wait(900); say('double-click again', box()); }
  { const c = win.getBounds(); await click(c.x + c.width - 70, c.y + 14); await wait(900); say('window button maximizes', box(), await js('document.body.dataset.max')); }
  const m = win.getBounds(); await click(m.x + m.width - 70, m.y + 20); await wait(900); say('window button restores', box());
  await ps(`[N.U]::keybd_event(0x5B,0,0,0);[N.U]::keybd_event(0x25,0,1,0);[N.U]::keybd_event(0x25,0,3,0);[N.U]::keybd_event(0x5B,0,2,0)`); await wait(1200); say('Win+Left snap', box()); { win.setBounds({ x: 200, y: 100, width: 800, height: 560 }); await wait(400); await ps(`function M($x,$y){[void][N.U]::SetCursorPos($x,$y);[N.U]::mouse_event(1,0,0,0,0);Start-Sleep -m 60}; M 600 112;[N.U]::mouse_event(2,0,0,0,0);M 620 130;M 800 200;M 1000 300;M 1020 300;M 1023 300;Start-Sleep -m 500;[N.U]::mouse_event(4,0,0,0,0)`); await wait(900); say('dragged to right edge', box()); }
  await ps(`[System.Windows.Forms.SendKeys]::SendWait('{ESC}')`); win.setBounds({ x: 40, y: 30, width: 900, height: 640 }); win.focus(); await wait(500);
  await js(`go('all')`); await wait(300); say('new folder', await js(`call('saveFolder',{was:null,name:'Weekend',ids:[],among:[]}).then(()=>state.folders.join())`)); await wait(300);
  const at = (s) => js(`(()=>{const r=document.querySelector(${JSON.stringify(s)}).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+Math.min(r.height/2,60))]})()`);
  { const w = win.getContentBounds(), f = await at('.card[data-id="manual:3"]'), t = await at('#nav .links .nav-item[class="nav-item"]:nth-of-type(5)').catch(() => null) || [120, 300];
    const to = await js(`(()=>{const r=[...document.querySelectorAll('#nav .nav-item')].find((b)=>b.textContent.startsWith('Weekend')).getBoundingClientRect();return [Math.round(r.x+60),Math.round(r.y+r.height/2)]})()`);
    await ps(`At ${w.x + f[0]} ${w.y + f[1]}; Down; At ${w.x + f[0] - 8} ${w.y + f[1]}; At ${w.x + f[0] - 20} ${w.y + f[1]}; At ${w.x + to[0] + 60} ${w.y + to[1]}; At ${w.x + to[0] + 20} ${w.y + to[1]}; At ${w.x + to[0]} ${w.y + to[1]}; Start-Sleep -m 300; Up`); await wait(700);
    say('dragged onto folder', await js(`JSON.stringify(state.games.filter((g)=>g.tags?.length).map((g)=>[g.name,g.tags]))`)); }
  say('genres in app', await js(`JSON.stringify(genres())`));
  win.setFullScreen(true); await wait(900); say('fullscreen strip', await js(`getComputedStyle(document.querySelector('#strip')).height`)); win.setFullScreen(false); await wait(700);
  await js(`go('home')`); await theme('Last light'); await js(`applyTheme(ui.theme);openPanel('customize')`); await js(`document.querySelectorAll('#panel details').forEach((d)=>{d.open=['Glass','Updates'].includes(d.dataset.k)})`); await wait(900); await shot('3-customize'); say('edge', await js(`JSON.stringify([240,244,248,252,256,280,284].map((x)=>{const e=document.elementFromPoint(x,330);return x+':'+(e?.id||e?.className||e?.tagName)}))`), 'tint', await js(`document.documentElement.style.getPropertyValue('--desk-tint')`), JSON.stringify(await js('deskLight'))); await js(`openPanel('customize')`);
  // Another window behind the app: it has to show through sharp without blur, and smeared with it.
  const text = new BrowserWindow({ x: 0, y: 0, width: 1024, height: 700, frame: false }); await text.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;font:15px Arial;background:repeating-linear-gradient(90deg,#c33 0 80px,#fff 80px 160px)">' + '<b>Another app behind the window.</b> '.repeat(500))); win.moveTop(); win.focus();
  const detail = async (n) => {
    const f = path.join(out, `d.png`), r = win.getBounds(); await ps(`$i=New-Object System.Drawing.Bitmap 230,30; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(${r.x + 14},${r.y + r.height - 130},0,0,$i.Size); $i.Save('${f}')`);
    const px = nativeImage.createFromPath(f).toBitmap(); let sum = 0; for (let i = 4; i < px.length; i += 4) sum += Math.abs(px[i + 1] - px[i - 3]); say('detail behind,', n, (sum / (px.length / 4)).toFixed(2));
  };
  const blur = async (on) => { await js(`ui.theme.deskBlur=${on};ui.theme.deskAuto=false;ui.theme.deskTint=20;applyTheme(ui.theme)`); await wait(900); };
  await theme('Headquarters'); await blur(false); await detail('blur off'); await shot('8-clear');
  await js(`ui.theme.scene='aurora';ui.theme.bgBlur=12;ui.theme.sections=HOMES[2].sections;applyTheme(ui.theme);render()`); await blur(true); await detail('blur on'); await shot('9-blur');
  win.blur(); text.focus(); win.moveTop(); await wait(500); await detail('blur on, other window active'); win.focus();
  win.maximize(); await wait(900); await detail('blur on, maximized'); win.unmaximize(); await wait(900); await detail('blur on, restored');
  win.minimize(); await wait(600); win.restore(); await wait(900); await detail('blur on, after minimize'); win.hide(); await wait(400); win.show(); await wait(700); await detail('blur on, after tray');
  await blur(false); win.setFullScreen(true); await wait(800); win.setFullScreen(false); await wait(900); await detail('blur off, after full screen'); win.maximize(); await wait(900); await detail('blur off, maximized'); win.unmaximize(); await wait(900); win.minimize(); await wait(500); win.restore(); await wait(900); await detail('blur off, after minimize'); await wait(3200);
  await detail('blur off again'); text.destroy();
  // The user's own background, through the real file picker handler, from real files.
  const { dialog } = require('electron'), seen = () => js(`(()=>{const e=document.querySelector('#bg').firstChild,a=document.querySelector('#main').getBoundingClientRect(),c=document.querySelector('#bg').getBoundingClientRect();return JSON.stringify([e?.localName,e?.naturalWidth||e?.videoWidth,e?.currentTime,[a.x-c.x,a.y-c.y,a.right-c.right,a.bottom-c.bottom].map(Math.round).join()])})()`);
  await theme('Headquarters'); await js(`ui.theme.sections=HOMES[2].sections;applyTheme(ui.theme);render();openPanel('customize');document.querySelectorAll('#panel details').forEach((d)=>{d.open=d.dataset.k==='Background'})`);
  for (const [n, f] of [['gif', 'tools/media/test.gif'], ['mp4', 'tools/media/test.mp4']]) {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path.resolve(f)] });
    await js(`[...document.querySelectorAll('#panel button')].find((b)=>/picture/.test(b.textContent)).click()`); await wait(1500);
    const area = async () => { const r = win.getBounds(); return (await win.webContents.capturePage({ x: 270, y: 60, width: r.width - 290, height: r.height - 80 })).toBitmap(); };
    const one = await area(); await wait(600); const two = await area(); say('own background', n, await seen(), 'moves', !one.equals(two)); await shot(`own-${n}`);
  }
  say('saved as', await js('ui.theme.bgImage'), 'export', await js(`api.backgroundData(ui.theme.bgImage).then((r)=>String(r.value||r.error).slice(0,30))`)); await js(`openPanel('customize')`);
  // A picture behind the whole window, with its own menu text color.
  const photo = await js(`(()=>{const c=document.createElement('canvas');c.width=1600;c.height=1000;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,1600,1000);g.addColorStop(0,'#f7d774');g.addColorStop(.5,'#d9577a');g.addColorStop(1,'#27408b');x.fillStyle=g;x.fillRect(0,0,1600,1000);for(let i=0;i<40;i++){x.fillStyle='rgba(255,255,255,.25)';x.beginPath();x.arc(i*137%1600,i*211%1000,20+i*3,0,7);x.fill()}return c.toDataURL('image/png')})()`);
  win.setBounds({ x: 10, y: 5, width: 1004, height: 710 });
  const whole = (area, more = '') => js(`undo.length=0;ui.theme=normalizeTheme({...PRESETS[0],behind:'desktop',bgImage:${JSON.stringify(photo)},bgDim:20,bgArea:'${area}'});${more};applyTheme(ui.theme);state.panel=null;document.querySelector('#panel').hidden=true;go('all')`);
  const size = () => js(`(()=>{const r=document.querySelector('#bg').getBoundingClientRect();return [r.width,r.height,innerWidth,innerHeight,document.body.dataset.behind].join()})()`);
  await whole('panel'); await wait(1000); say('picture in panel', await size()); await shot('fill-1');
  await whole('window', `ui.theme.material='liquid';ui.theme.textColors.menu='#fff2a8'`); await wait(1200); say('picture in window', await size(), await js(`getComputedStyle(document.querySelector('#nav button:not([aria-current])')).color`)); await shot('fill-2');
  await js(`ui.theme.textColors={menu:'#101418',heading:'#ffd84d',small:'#a8ffce'};applyTheme(ui.theme);openPanel('customize');document.querySelectorAll('#panel details').forEach((d)=>{d.open=['Background','Text colors'].includes(d.dataset.k)})`); await wait(1000); await shot('fill-3'); await js(`openPanel('customize')`);
  // Updates for games, from the real stores.
  win.setBounds({ x: 10, y: 5, width: 1004, height: 710 }); await js(`undo.length=0;ui.theme=normalizeTheme(PRESETS[0]);applyTheme(ui.theme);go('updates')`);
  for (let i = 0; i < 60 && !(await js('state.gameCheck.at>0&&!state.gameCheck.checking')); i++) await wait(500);
  const due = () => js(`JSON.stringify([state.gameCheck.failed,state.games.filter((g)=>g.store!=='manual').map((g)=>[g.name,g.installed,g.versionKnown,g.update&&updateNote(g)])])`);
  say('updates', await due()); await wait(1500); await shot('updates-1');
  acf(413150, 'Stardew Valley', 999999999); win.blur(); await wait(300); win.focus(); await wait(33000); say('after updating Stardew', await due());
  await js(`openDetails('gog:1423049311')`); await wait(1200); await shot('updates-2'); await js(`document.querySelector('#details').close();go('installed')`); await wait(1200); await shot('updates-3');
  say('links', ['steam://x', 'ms-windows-store://x', 'goggalaxy://x', 'https://x'].map((u) => `${u} ${app.getApplicationNameForProtocol(u) || '(none)'}`).join('; '), await js(`api.openStore('gog','gog:1423049311').then((r)=>JSON.stringify(r))`));
  // Today's real item shop.
  win.setBounds({ x: 10, y: 5, width: 1004, height: 710 }); await js(`undo.length=0;ui.theme=normalizeTheme(PRESETS[0]);applyTheme(ui.theme);go('shop:fortnite')`);
  for (let i = 0; i < 30 && !(await js('!!shop.data||!!shop.error')); i++) await wait(500);
  const pics = () => js(`(()=>{const v=[...document.querySelectorAll('.offer img')].filter((e)=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight});return v.filter((e)=>e.complete&&e.naturalWidth).length+' of '+v.length+' visible pictures'})()`);
  await wait(5000); say('item shop', await js(`shop.error||JSON.stringify([new Date(shop.data.date).toISOString(),shop.data.today,shop.data.old,shop.data.sections.length,shopCount(),kindsIn(shop.data)])`), await pics()); await shot('shop-1');
  say('shop names', await js(`JSON.stringify(shop.data.sections.slice(0,9).map((s)=>[s.name,s.offers.slice(0,4).map((o)=>o.name+' '+o.price)]))`), 'without a picture', await js(`shop.data.sections.flatMap((s)=>s.offers).filter((o)=>!o.image).map((o)=>o.name+'/'+o.kind).join()`));
  await js(`document.querySelector('.offer.wide').click()`); await wait(1800); say('details scrolled', await js(`document.querySelector('#details').scrollTop`)); await shot('shop-2'); await js(`document.querySelector('#details').close();shop.kind='Pickaxe';renderMain()`); await wait(4000); say('pickaxes', await pics()); say('festival left', await js(`JSON.stringify(shop.data.sections.flatMap((s)=>s.offers.map((o)=>[s.name,o.name,o.kind,o.items.map((i)=>i.type).join('+')])).filter((x)=>/guitar|bass|drum|keytar|mic\\b|microphone|jam|festival|track|instrument/i.test(x.join(' '))))`)); await shot('shop-3');
  await js(`shop.kind='';state.q='bundle';renderMain()`); say('search bundle', await js(`document.querySelectorAll('.offer').length`)); await js(`go('home')`); win.setBounds({ x: 95, y: 45, width: 810, height: 600 }); await wait(500);
  await paint('white', '#ffffff'); win.show(); win.focus(); await theme('Headquarters'); await wait(3500); await shot('4-white-wallpaper'); say('tint on white', await js(`document.documentElement.style.getPropertyValue('--desk-tint')`));
  await paint('black', '#050505'); win.show(); win.focus(); await theme('Daylight'); await wait(3500); await shot('5-black-wallpaper'); say('tint on black', await js(`document.documentElement.style.getPropertyValue('--desk-tint')`));
  say('epic report', (await js(`api.epicReport().then((r)=>r.value||r.error)`)).replace(/\n/g, ' / ').slice(0, 300));
  await js(`openDetails('manual:0')`); await wait(300); await shot('7-details'); await js(`document.querySelector('#details').close()`);
  await theme('Maximum contrast'); await shot('6-open');
  b = win.getBounds(); await click(b.x + b.width - 20, b.y + 14); await wait(800); say('close button', win.isDestroyed());
  app.exit(0);
});
app.on('will-quit', (e) => e.preventDefault());
require('../src/main.js');
