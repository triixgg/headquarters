'use strict';
// Temporary: which live blurs does Windows give a see-through window, and how strong are they?
const { app, BrowserWindow, nativeImage } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), say = (...a) => console.log('LOOK', ...a), tag = process.env.TAG || 'a';
fs.mkdirSync('look', { recursive: true });
const HEAD = `$ProgressPreference='SilentlyContinue'; Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public static class A{[StructLayout(LayoutKind.Sequential)]public struct P{public int s,f;public uint c;public int a;}[StructLayout(LayoutKind.Sequential)]public struct D{public int k;public IntPtr p;public int n;}[DllImport("user32.dll")]public static extern int SetWindowCompositionAttribute(IntPtr h,ref D d);[DllImport("dwmapi.dll")]public static extern int DwmSetWindowAttribute(IntPtr h,int a,ref int v,int n);[DllImport("user32.dll")]public static extern bool SetLayeredWindowAttributes(IntPtr h,uint k,byte a,uint f);[DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]public static extern IntPtr GetL(IntPtr h,int i);[DllImport("user32.dll",EntryPoint="SetWindowLongPtrW")]public static extern IntPtr SetL(IntPtr h,int i,IntPtr v);public static int Accent(long h,int s,uint c,int f){P p=new P();p.s=s;p.c=c;p.f=f;IntPtr m=Marshal.AllocHGlobal(16);Marshal.StructureToPtr(p,m,false);D d=new D();d.k=19;d.p=m;d.n=16;return SetWindowCompositionAttribute((IntPtr)h,ref d);}public static int Dwm(long h,int a,int v){return DwmSetWindowAttribute((IntPtr)h,a,ref v,4);}public static void Alpha(long h,byte a){SetL((IntPtr)h,-20,(IntPtr)(GetL((IntPtr)h,-20).ToInt64()|0x80000));SetLayeredWindowAttributes((IntPtr)h,0,a,2);}}'
`;
const ps = (s) => new Promise((done) => execFile('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(HEAD + s, 'utf16le').toString('base64')], { timeout: 40000 }, (e, o) => done(e ? `failed ${e.message.slice(-300)}` : o.trim())));
const shot = async (n) => {
  const f = path.resolve('look', `${n}.png`);
  await ps(`$i=New-Object System.Drawing.Bitmap 700,420; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(60,60,0,0,$i.Size); $i.Save('${f}')`);
  const im = nativeImage.createFromPath(f), px = im.toBitmap(), w = im.getSize().width;
  const line = (x0, x1, y) => { let hi = 0, lo = 255; for (let x = x0; x < x1; x++) { const v = px[(y * w + x) * 4 + 1]; hi = Math.max(hi, v); lo = Math.min(lo, v); } return `${lo}-${hi}`; };
  const b = im.toJPEG(75).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log(`IMG ${n} ${b.slice(i, i + 8000)}`);
  return `fine ${line(200, 420, 330)} coarse ${line(200, 420, 380)}`;
};
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const back = new BrowserWindow({ x: 0, y: 0, width: 1000, height: 640, frame: false });
  await back.loadURL('data:text/html,' + encodeURIComponent('<style>body{margin:0;background:#fff;font:16px Arial;color:#000}div{height:60px;position:absolute;left:0;right:0}</style><p style="margin:20px">' + 'Text behind the window that should blur. '.repeat(90) + '</p><div style="top:360px;background:repeating-linear-gradient(90deg,#000 0 6px,#fff 6px 12px)"></div><div style="top:420px;background:repeating-linear-gradient(90deg,#000 0 30px,#fff 30px 60px)"></div>'));
  const id = (w) => w.getNativeWindowHandle().readBigInt64LE().toString();
  const make = async (o = {}) => { const w = new BrowserWindow({ x: 160, y: 120, width: 460, height: 340, transparent: true, titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ff0000', height: 34 }, backgroundColor: '#00000000', ...o }); await w.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;font:20px Arial;color:red">App text')); return w; };
  const run = { clear: null, 'accent3': [3, 0, 0], 'accent3 tint': [3, 0x80000000, 2], 'accent4': [4, 0x01000000, 0], 'accent4 flag2': [4, 0x01000000, 2], 'accent4 tint': [4, 0x80000000, 2] };
  for (const [n, a] of Object.entries(run)) {
    const w = await make(); const r = a ? await ps(`[A]::Accent(${id(w)},${a[0]},[uint32]${a[1]},${a[2]})`) : ''; await wait(700);
    say(tag, n, r, await shot(`${tag}-${n.replace(/ /g, '_')}`)); w.destroy(); await wait(150);
  }
  { const w = await make(); const r = await ps(`[A]::Dwm(${id(w)},38,3)`); await wait(700); say(tag, 'backdrop3', r, await shot(`${tag}-backdrop3`)); w.destroy(); }
  for (const alpha of [70, 140, 210]) { // a helper window behind the app that only carries the blur, partly see-through
    const h = await make({ titleBarStyle: 'default', titleBarOverlay: false, frame: false, focusable: false }), w = await make();
    const r = await ps(`[A]::Accent(${id(h)},3,0,0);[A]::Alpha(${id(h)},${alpha})`); await wait(700); say(tag, 'helper', alpha, r.replace(/\s+/g, ' '), await shot(`${tag}-helper${alpha}`)); w.destroy(); h.destroy(); await wait(150);
  }
  { const hs = []; for (let i = 0; i < 2; i++) hs.push(await make({ frame: false, titleBarStyle: 'default', titleBarOverlay: false })); const w = await make();
    await ps([...hs, w].map((x) => `[A]::Accent(${id(x)},3,0,0)`).join(';')); await wait(700); say(tag, 'three stacked', await shot(`${tag}-stacked`)); }
  app.exit(0);
}).catch((e) => { say('failed', e.stack); app.exit(1); });
