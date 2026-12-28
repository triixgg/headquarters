'use strict';
// Photographs windows with different see-through methods over a bright striped wallpaper.
const { app, BrowserWindow, nativeImage } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const out = path.resolve('look'); fs.mkdirSync(out, { recursive: true });
const ps = (s) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', s], { encoding: 'utf8', timeout: 60000 }).trim(); } catch (e) { return `failed: ${e.message.slice(0, 300)}`; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => { const r = grab(n); const f = path.join(out, `${n}.png`); if (fs.existsSync(f)) { const b = nativeImage.createFromPath(f).resize({ width: 480 }).toJPEG(60).toString('base64'); for (let i = 0; i < b.length; i += 4000) console.log(`IMG ${n} ${b.slice(i, i + 4000)}`); } return r; };
const grab = (n) => ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$b.Size); $i.Save('${path.join(out, n + '.png')}'); foreach($x in 80,150,220,290){ $i.GetPixel($x,400).Name }`).replace(/\s+/g, ' ');
const page = (n) => 'data:text/html,' + encodeURIComponent(`<style>html,body{margin:0;height:100%;background:transparent}main{position:absolute;inset:10px 10px 10px 220px;background:#0d0d0e;border-radius:20px;color:#fff;font:600 28px Segoe UI;padding:30px}p{color:#fff;font:600 16px Segoe UI;margin:60px 24px}</style><p>Menu text</p><main>${n}</main>`);
process.on('unhandledRejection', (e) => { console.error(e); app.exit(1); });
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  console.log('LOOK Windows', os.release(), JSON.stringify(app.getGPUFeatureStatus()));
  const W = 1200, H = 800, buf = Buffer.alloc(W * H * 4), C = [[40, 60, 230], [60, 200, 60], [230, 120, 40], [40, 200, 240]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = C[(x / 70 | 0) % 4], i = (y * W + x) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; }
  const wp = path.join(out, 'wallpaper.png'); fs.writeFileSync(wp, nativeImage.createFromBitmap(buf, { width: W, height: H }).toPNG());
  console.log('LOOK setup', ps(`Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' EnableTransparency 1 -Type DWord; Add-Type -Name W -Namespace N -MemberDefinition '[DllImport(\\"user32.dll\\",CharSet=CharSet.Auto)] public static extern int SystemParametersInfo(int a,int b,string c,int d);'; [N.W]::SystemParametersInfo(20,0,'${wp}',3); (Get-Process explorer -ErrorAction SilentlyContinue).Count`));
  await wait(3000); console.log('LOOK 0-desktop', shot('0-desktop'));
  const base = { x: 50, y: 50, width: 800, height: 620, backgroundColor: '#00000000' };
  const modes = {
    '1-acrylic': { backgroundMaterial: 'acrylic' },
    '2-acrylic-hidden-title': { backgroundMaterial: 'acrylic', titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 36 } },
    '3-mica': { backgroundMaterial: 'mica' },
    '4-transparent': { transparent: true, frame: false },
    '5-transparent-overlay': { transparent: true, titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 36 } },
  };
  for (const [n, o] of Object.entries(modes)) {
    const w = new BrowserWindow({ ...base, ...o }); await w.loadURL(page(n)); w.focus(); await wait(1500);
    console.log('LOOK', n, 'focused', w.isFocused(), shot(n));
    const other = new BrowserWindow({ x: 900, y: 500, width: 120, height: 200 }); other.focus(); await wait(1200);
    console.log('LOOK', n, 'inactive', !w.isFocused(), shot(`${n}-inactive`)); other.destroy();
    w.focus(); w.maximize(); await wait(1500); console.log('LOOK', n, 'maximised', w.isMaximized(), shot(`${n}-max`));
    w.unmaximize(); await wait(1000); console.log('LOOK', n, 'restored', shot(`${n}-restored`)); w.destroy();
  }
  app.exit(0);
});
