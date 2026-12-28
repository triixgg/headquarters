'use strict';
// Temporary: which see-through windows can Windows snap?
const { app, BrowserWindow } = require('electron');
const { execFile } = require('node:child_process');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), say = (...a) => console.log('LOOK', ...a);
const HEAD = `$ProgressPreference='SilentlyContinue'
Add-Type -Name U -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);[DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,int f,int e);[DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] public static extern IntPtr GetL(IntPtr h,int i);[DllImport("user32.dll",EntryPoint="SetWindowLongPtrW")] public static extern IntPtr SetL(IntPtr h,int i,IntPtr v);[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int t,int f);'
`;
const ps = (s) => new Promise((done) => execFile('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(HEAD + s, 'utf16le').toString('base64')], { timeout: 30000 }, (e, o) => done(e ? `failed ${e.message.slice(-200)}` : o.trim())));
const page = 'data:text/html,' + encodeURIComponent('<style>body{margin:0;background:rgb(0 0 0/.3);color:#fff}#s{height:34px;app-region:drag}</style><div id=s></div>hi');
const keys = (k) => ps(`[N.U]::keybd_event(0x5B,0,1,0);Start-Sleep -m 60;[N.U]::keybd_event(${k},0,1,0);Start-Sleep -m 60;[N.U]::keybd_event(${k},0,3,0);[N.U]::keybd_event(0x5B,0,3,0)`);
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const over = { titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 34 } };
  const id = (w) => w.getNativeWindowHandle().readBigUInt64LE().toString();
  const style = (w) => ps(`'{0:x}' -f [N.U]::GetL([IntPtr]${id(w)},-16).ToInt64()`);
  const add = (bits) => (w) => ps(`$h=[IntPtr]${id(w)};$v=[N.U]::GetL($h,-16).ToInt64() -bor ${bits};[void][N.U]::SetL($h,-16,[IntPtr]$v);[N.U]::SetWindowPos($h,[IntPtr]::Zero,0,0,0,0,0x37)`);
  const see = { transparent: true, ...over };
  const modes = {
    setResizable: [see, async (w) => { w.setResizable(false); w.setResizable(true); }], thickFrame: [{ ...see, thickFrame: true }],
    'thick kept?': [see, async (w) => { const o = [await add('0x40000')(w)]; for (const [k, f] of Object.entries({ max: () => w.maximize(), unmax: () => w.unmaximize(), full: () => w.setFullScreen(true), unfull: () => w.setFullScreen(false), min: () => w.minimize(), restore: () => w.restore(), hide: () => w.hide(), show: () => w.show(), overlay: () => w.setTitleBarOverlay({ color: '#00000000', symbolColor: '#ff0000', height: 34 }) })) { f(); await wait(350); o.push(k, await style(w)); } return o.join(' '); }],
  };
  for (const [n, [o, fix]] of Object.entries(modes)) {
    const w = new BrowserWindow({ x: 200, y: 100, width: 600, height: 450, backgroundColor: '#00000000', ...o }); await w.loadURL(page); w.focus(); await wait(400);
    const s0 = await style(w), r = fix ? await fix(w) : ''; await wait(200);
    const s1 = await style(w), b = () => { const x = w.getBounds(); return [x.x, x.y, x.width, x.height].join(); }, size = b();
    await ps(`[void][N.U]::SetCursorPos(500,116);Start-Sleep -m 100;[N.U]::mouse_event(2,0,0,0,0);[N.U]::mouse_event(4,0,0,0,0)`); await wait(200);
    await keys('0x25'); await wait(900); const left = b();
    await ps(`(New-Object -ComObject WScript.Shell).SendKeys('{ESC}')`); w.setBounds({ x: 200, y: 100, width: 600, height: 450 }); w.focus(); await wait(300);
    await ps(`function M($x,$y){[void][N.U]::SetCursorPos($x,$y);[N.U]::mouse_event(1,0,0,0,0);Start-Sleep -m 60}; M 500 116;[N.U]::mouse_event(2,0,0,0,0);M 480 130;M 400 200;M 200 300;M 60 300;M 10 300;M 1 300;M 0 300;Start-Sleep -m 500;[N.U]::mouse_event(4,0,0,0,0)`); await wait(800);
    say(n, '| style', s0, '->', s1, r, '| start', size, '| Win+Left', left, '| dragged to edge', b()); w.destroy(); await wait(200);
  }
  app.exit(0);
}).catch((e) => { say('failed', e.stack); app.exit(1); });
