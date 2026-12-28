'use strict';
const { app, BrowserWindow, nativeImage } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), tag = process.env.TAG || 'a', say = (...a) => console.log('LOOK', tag, ...a);
const { allowSnapping, blurBehind } = require('../src/windows');
const k = require('koffi'), dwm = k.load('dwmapi.dll');
k.struct('MARGINS', { l: 'int', r: 'int', t: 'int', b: 'int' });
const extend = dwm.func('int DwmExtendFrameIntoClientArea(intptr_t h, MARGINS *m)'), attr = dwm.func('int DwmSetWindowAttribute(intptr_t h, uint32_t a, _In_ int *v, uint32_t n)');
const id = (w) => w.getNativeWindowHandle().readBigInt64LE();
fs.mkdirSync('look', { recursive: true });
const ps = (s) => new Promise((done) => execFile('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Drawing;${s}`], { timeout: 40000 }, (e, o) => done(e ? `failed ${e.message.slice(-300)}` : o.trim())));
const shot = async (n) => {
  const f = path.resolve('look', `${n}.png`);
  await ps(`$i=New-Object System.Drawing.Bitmap 700,420; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(60,60,0,0,$i.Size); $i.Save('${f}')`);
  const im = nativeImage.createFromPath(f), px = im.toBitmap(), w = im.getSize().width;
  let hi = 0, lo = 255; for (let x = 200; x < 420; x++) { const v = px[(330 * w + x) * 4 + 1]; hi = Math.max(hi, v); lo = Math.min(lo, v); }
  const b = im.toJPEG(75).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log(`IMG ${tag}-${n} ${b.slice(i, i + 8000)}`);
  return `${lo}-${hi}`;
};
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const back = new BrowserWindow({ x: 0, y: 0, width: 1000, height: 640, frame: false });
  await back.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:repeating-linear-gradient(90deg,#000 0 6px,#fff 6px 12px)">'));
  const make = async (before) => { const w = new BrowserWindow({ show: false, x: 160, y: 120, width: 460, height: 340, transparent: true, titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ff0000', height: 34 }, backgroundColor: '#00000000' }); before?.(w); await w.loadURL('data:text/html,<body style="margin:0;font:20px Arial;color:red">App text'); w.show(); await wait(600); return w; };
  const zero = (w) => extend(id(w), { l: 0, r: 0, t: 0, b: 0 });
  const runs = {
    plain: [], 'snap before': [allowSnapping], 'snap after': [null, allowSnapping],
    'snap after+zero margins': [null, (w) => { allowSnapping(w); zero(w); }],
    'snap after+nc off': [null, (w) => { allowSnapping(w); attr(id(w), 2, [1], 4); }],
    'snap after+no backdrop': [null, (w) => { allowSnapping(w); attr(id(w), 38, [1], 4); }],
    'blur after': [null, (w) => blurBehind(w, true)], 'snap+blur after': [null, (w) => { allowSnapping(w); blurBehind(w, true); }],
    'snap+zero+blur': [null, (w) => { allowSnapping(w); zero(w); blurBehind(w, true); }],
  };
  for (const [n, [a, b]] of Object.entries(runs)) {
    const w = await make(a); const r = b?.(w); await wait(600); const f = n.replace(/\W+/g, '_'), o = [r, await shot(f)];
    w.setSize(470, 345); await wait(500); o.push('resized', await shot(`${f}-r`)); w.blur(); back.focus(); w.moveTop(); await wait(400); o.push('inactive', await shot(`${f}-i`)); w.maximize(); await wait(500); w.unmaximize(); await wait(600); o.push('after max', await shot(`${f}-m`));
    say(n, ...o); w.destroy(); await wait(150);
  }
  app.exit(0);
}).catch((e) => { say('failed', e.stack); app.exit(1); });
