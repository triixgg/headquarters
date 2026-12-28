'use strict';
// Runs the app on a real Windows desktop with invented games, uses it with the mouse, and photographs the screen.
const { app, BrowserWindow, nativeImage } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const out = path.resolve('look'); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HEAD = `$ProgressPreference='SilentlyContinue'; Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -Name U -Namespace N -MemberDefinition '[DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(int a,int b,string c,int d);[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);[DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,int f,int e);'
function At($x,$y){[void][N.U]::SetCursorPos($x,$y);Start-Sleep -m 120}; function Down{[N.U]::mouse_event(2,0,0,0,0);Start-Sleep -m 120}; function Up{[N.U]::mouse_event(4,0,0,0,0);Start-Sleep -m 60}
`;
const ps = (s) => execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(HEAD + s, 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 40000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const say = (...a) => console.log('LOOK', ...a);
const shot = (n) => {
  const f = path.join(out, `${n}.png`);
  ps(`$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$b.Size); $i.Save('${f}')`);
  const b = nativeImage.createFromPath(f).toJPEG(72).toString('base64');
  for (let i = 0; i < b.length; i += 8000) console.log(`IMG ${n} ${b.slice(i, i + 8000)}`);
};
const drag = (x, y, x2, y2) => ps(`At ${x} ${y}; Down; At ${(x + x2) >> 1} ${(y + y2) >> 1}; At ${x2} ${y2}; Up`);
const click = (x, y, n = 1) => ps(`At ${x} ${y}; ${'[N.U]::mouse_event(2,0,0,0,0);[N.U]::mouse_event(4,0,0,0,0);Start-Sleep -m 60;'.repeat(n)}`);
const data = path.resolve('look-data'); fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, 'spindle.json'), JSON.stringify({ bounds: { x: 40, y: 30, width: 900, height: 640 }, user: {}, manual: ['Lanternfall', 'Night Ferry', 'Kiln & Quarry', 'Meridian Drift', 'Glasshouse Zero', 'Apex Paddock'].map((name, i) => ({ id: `manual:${i}`, store: 'manual', name, installed: true, launch: { exe: 'x' } })) }));
app.setPath('userData', data);
process.on('unhandledRejection', (e) => { console.error(e); app.exit(1); });
app.whenReady().then(async () => {
  await wait(2500);
  const win = BrowserWindow.getAllWindows()[0], js = (s) => win.webContents.executeJavaScript(s), box = () => JSON.stringify(win.getBounds());
  win.webContents.on('console-message', (e) => say('console', e.level, e.message));
  const paint = async (n, css) => {
    const w = new BrowserWindow({ width: 1280, height: 800, x: 0, y: 0, frame: false, show: true }); await w.loadURL('data:text/html,<body>'); await w.webContents.executeJavaScript(`document.body.style.cssText=${JSON.stringify(`margin:0;height:100vh;background:${css}`)}`);
    await wait(500); const f = path.join(out, `wall-${n}.bmp.png`); fs.writeFileSync(f, (await w.webContents.capturePage()).toPNG()); w.destroy();
    say('wallpaper', n, ps(`[N.U]::SystemParametersInfo(20,0,'${f}',3)`)); await wait(900);
  };
  const theme = async (n) => { await js(`setTheme(${JSON.stringify(n)})`.replace('setTheme', '((n)=>{ui.theme=normalizeTheme(PRESETS.find((p)=>p.name===n));applyTheme(ui.theme);render()})')); await wait(700); };
  ps(`(New-Object -ComObject Shell.Application).MinimizeAll()`); await wait(800);
  await paint('alpine', await js(`sceneImage(normalizeTheme(PRESETS[1]))+' center/cover'`));
  win.restore(); win.show(); win.focus(); await wait(1200);
  say('start', box(), 'data', await js('JSON.stringify(document.body.dataset)')); shot('1-start');
  let b = win.getBounds();
  drag(b.x + 450, b.y + 14, b.x + 500, b.y + 44); await wait(300); say('drag strip +50,+30', box());
  b = win.getBounds(); drag(b.x + b.width - 2, b.y + 300, b.x + b.width - 62, b.y + 300); await wait(300); say('resize right -60', box());
  b = win.getBounds(); drag(b.x + 300, b.y + b.height - 2, b.x + 300, b.y + b.height - 42); await wait(300); say('resize bottom -40', box());
  b = win.getBounds(); drag(b.x + 1, b.y + 300, b.x + 31, b.y + 300); await wait(300); say('resize left +30', box());
  b = win.getBounds(); click(b.x + 90, b.y + 150); await wait(400); say('menu click opens', await js('state.page'));
  click(b.x + 450, b.y + 12, 2); await wait(900); say('double-click strip maximised', win.isMaximized(), await js('document.body.dataset.max')); shot('2-max');
  const m = win.getBounds(); click(m.x + m.width - 70, m.y + 20); await wait(900); say('window button restores', !win.isMaximized(), box());
  ps(`[N.U]::keybd_event(0x5B,0,0,0);[N.U]::keybd_event(0x25,0,0,0);[N.U]::keybd_event(0x25,0,2,0);[N.U]::keybd_event(0x5B,0,2,0)`); await wait(1200); say('Win+Left snap', box());
  ps(`[System.Windows.Forms.SendKeys]::SendWait('{ESC}')`); win.setBounds({ x: 40, y: 30, width: 900, height: 640 }); win.focus(); await wait(500);
  win.setFullScreen(true); await wait(900); say('fullscreen strip', await js(`getComputedStyle(document.querySelector('#strip')).height`)); win.setFullScreen(false); await wait(700);
  await js(`go('home')`); await theme('Last light'); await js(`openPanel('customize')`); await wait(400); shot('3-customize'); await js(`openPanel('customize')`);
  await paint('white', '#ffffff'); win.show(); win.focus(); await theme('Headquarters'); shot('4-white-wallpaper');
  await paint('black', '#050505'); win.show(); win.focus(); await theme('Daylight'); shot('5-black-wallpaper');
  await theme('Maximum contrast'); shot('6-open');
  b = win.getBounds(); click(b.x + b.width - 20, b.y + 14); await wait(800); say('close button', win.isDestroyed());
  app.exit(0);
});
app.on('will-quit', (e) => e.preventDefault());
require('../src/main.js');
