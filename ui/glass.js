'use strict';
// Painted backgrounds, and the lens that makes "liquid" glass bend what is behind it.

const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

const SCENES = {
  aurora: (bg, a, b, c) => `<filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="95"/></filter><g filter="url(#f)">
    <ellipse cx="260" cy="240" rx="520" ry="230" fill="${a}" transform="rotate(-18 260 240)"/><ellipse cx="1250" cy="210" rx="480" ry="260" fill="${b}" transform="rotate(24 1250 210)"/>
    <ellipse cx="860" cy="860" rx="720" ry="230" fill="${c}" transform="rotate(-10 860 860)"/><ellipse cx="140" cy="960" rx="380" ry="220" fill="${b}"/></g>`,
  orbs: (bg, a, b, c) => {
    const grad = [a, b, c].map((x, i) => `<radialGradient id="o${i}" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="${x}"/><stop offset="1" stop-color="${mix(x, bg, 0.72)}"/></radialGradient>`).join('');
    return `${grad}${[[210, 250, 250, 0], [1290, 170, 330, 1], [760, 610, 210, 2], [90, 850, 230, 1], [1180, 860, 270, 0], [620, 110, 95, 2], [1520, 620, 120, 2]].map(([x, y, r, i]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#o${i})"/>`).join('')}`;
  },
  dunes: (bg, a, b, c) => [mix(bg, a, 0.5), a, mix(a, b, 0.5), b, mix(b, c, 0.5), c].map((fill, i) => {
    const y = 190 + i * 145, s = i % 2 ? 1 : -1;
    return `<path fill="${fill}" d="M0 ${y + 70 * s}C260 ${y - 110 * s} 470 ${y - 90 * s} 760 ${y + 20 * s}S1310 ${y + 150 * s} 1600 ${y - 50 * s}V1000H0Z"/>`;
  }).join(''),
  bands: (bg, a, b, c) => [a, b, c, a, b].map((fill, i) => `<path fill="${fill}" d="M${-420 + i * 440} 1000L${180 + i * 440} 0h${i % 2 ? 130 : 230}L${(i % 2 ? -290 : -190) + i * 440} 1000Z"/>`).join(''),
  desert: (bg, a, b, c) => {
    const lit = mix(b, '#ffb35c', 0.3), dune = (id, top, from, to) => `<linearGradient id="${id}" x1="0" y1="0" x2="${top}" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
    return `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".75" stop-color="${mix(a, lit, 0.45)}"/><stop offset="1" stop-color="${mix(a, lit, 0.75)}"/></linearGradient>${dune('d1', 0, mix(b, c, 0.35), c)}${dune('d2', 0.4, lit, mix(b, c, 0.55))}${dune('d3', 0.2, mix(b, c, 0.55), c)}${dune('d4', 0.3, b, mix(b, c, 0.8))}
    <rect width="1600" height="430" fill="url(#sky)"/>
    <path fill="url(#d1)" d="M0 372C180 330 300 366 470 350S800 300 980 344 1330 372 1600 322V1000H0Z"/>
    <path fill="url(#d2)" d="M0 470C240 400 420 420 640 505 860 590 1130 500 1600 430V1000H0Z"/>
    <path fill="url(#d3)" d="M640 505C520 590 380 640 0 700V1000H1600V640C1300 560 900 640 640 505Z"/>
    <path fill="url(#d4)" d="M0 760C330 640 620 700 900 800S1390 860 1600 760V1000H0Z"/>
    <path fill="${mix(c, '#000000', 0.25)}" d="M900 800C760 860 560 900 420 1000H1600V880C1350 900 1080 880 900 800Z"/>`;
  },
  peaks: (bg, a, b, c) => {
    const haze = (i, from, to) => `<linearGradient id="p${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
    const ridge = (i, y, step, high, seed) => { let d = `M0 1000V${y}`; for (let x = 0, k = 0; x < 1600; x += step, k++) { const up = high * (0.55 + 0.45 * Math.sin(k * 2.1 + seed)); d += `L${(x + step * 0.46).toFixed(0)} ${(y - up).toFixed(0)}L${(x + step * 0.62).toFixed(0)} ${(y - up * 0.62).toFixed(0)}L${x + step} ${(y - up * 0.12).toFixed(0)}`; } return `<path fill="url(#p${i})" d="${d}V1000Z"/>`; };
    return `${haze(0, a, mix(a, b, 0.35))}${haze(1, mix(a, b, 0.55), mix(a, b, 0.25))}${haze(2, b, mix(a, b, 0.6))}${haze(3, mix(b, c, 0.55), mix(b, c, 0.25))}${haze(4, c, mix(c, b, 0.2))}<rect width="1600" height="1000" fill="url(#p0)"/>${ridge(1, 470, 400, 250, 1)}${ridge(2, 610, 320, 230, 3)}${ridge(3, 760, 270, 200, 5.2)}${ridge(4, 930, 230, 170, 0.4)}`;
  },
  silk: (bg, a, b, c) => {
    let out = `<rect width="1600" height="1000" fill="${c}"/>`;
    for (let i = 0; i < 6; i++) {
      const y = -160 + i * 190, col = i % 2 ? b : a;
      out += `<linearGradient id="s${i}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${col}"/><stop offset=".55" stop-color="${mix(col, c, 0.55)}"/><stop offset="1" stop-color="${c}"/></linearGradient><path fill="url(#s${i})" d="M-50 ${y + 260}C260 ${y + 20} 520 ${y + 420} 860 ${y + 190}S1330 ${y - 70} 1650 ${y + 120}V${y + 520}C1330 ${y + 330} 1180 ${y + 600} 860 ${y + 590}S260 ${y + 420}-50 ${y + 660}Z"/>`;
    }
    return out;
  },
  // Broad diagonal cuts at the angle of the one through the logo.
  slash: (bg, a, b, c) => [[c, -300, 420], [a, 260, 520], [b, 900, 90], [a, 1060, 260], [b, 1440, 560], [c, 2120, 200]].map(([fill, x, w]) => `<path fill="${fill}" d="M${x - 420} 1000L${x + 580} 0h${w}L${x - 420 + w} 1000Z"/>`).join(''),
  mesh: (bg, a, b, c) => [[a, 240, 160, 900], [b, 1380, 120, 860], [c, 1240, 980, 900], [b, 160, 1000, 760]].map(([col, x, y, r], i) => `<radialGradient id="m${i}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient><rect width="1600" height="1000" fill="url(#m${i})"/>`).join(''),
  contours: (bg, a, b, c) => {
    let out = '';
    for (const [cx, cy, n, col] of [[380, 360, 13, a], [1260, 700, 14, b], [1130, 60, 7, c]]) for (let k = 1; k <= n; k++) {
      let d = '';
      for (let i = 0; i < 40; i++) {
        const t = i / 40 * Math.PI * 2, r = k * 38 * (1 + 0.16 * Math.sin(t * 3 + cx) + 0.09 * Math.sin(t * 5 + k * 0.25));
        d += `${i ? 'L' : 'M'}${(cx + r * 1.25 * Math.cos(t)).toFixed(0)} ${(cy + r * Math.sin(t)).toFixed(0)}`;
      }
      out += `<path d="${d}Z" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
    }
    return out;
  },
};
/** The theme's painted background as an image. With blur (in pixels) it is blurred inside the image itself, drawn a
 *  little too large so the edges don't fade, and then it also covers a picture chosen by the user. */
function sceneImage(t, blur = 0) {
  const soft = blur ? `<filter id="s"><feGaussianBlur stdDeviation="${blur}"/></filter>` : '', use = blur ? ' filter="url(#s)"' : '';
  let svg;
  if (blur && t.bgImage) svg = `<svg xmlns="http://www.w3.org/2000/svg">${soft}<image href="${t.bgImage}" x="-8%" y="-8%" width="116%" height="116%" preserveAspectRatio="xMidYMid slice"${use}/></svg>`;
  else if (SCENES[t.scene]) {
    const { a, b, c } = t.sceneColors, bg = t.colors.bg, m = blur * 2;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${m} ${m} ${1600 - 2 * m} ${1000 - 2 * m}" preserveAspectRatio="xMidYMid slice">${soft}<g${use}><rect width="1600" height="1000" fill="${bg}"/>${SCENES[t.scene](bg, a, b, c)}</g></svg>`;
  } else return 'none';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// ---------- lens ----------
// A displacement map: red shifts sideways, green up and down, mid-gray leaves a
// pixel alone. Only the rim is curved, the way a thick slab of glass is.
const lenses = new Map();
function lensFor(w, h, r, bend) {
  const key = `${w}x${h}x${r}x${bend}`;
  if (lenses.has(key)) return lenses.get(key).id;
  const s = 0.5, cw = Math.max(2, Math.round(w * s)), ch = Math.max(2, Math.round(h * s));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(cw, ch);
  const rim = Math.min(34, Math.min(w, h) * 0.42), rad = Math.min(r, w / 2, h / 2);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    // Signed distance to a rounded rectangle, and the direction back to its middle.
    const px = (x + 0.5) / s - w / 2, py = (y + 0.5) / s - h / 2;
    const qx = Math.abs(px) - (w / 2 - rad), qy = Math.abs(py) - (h / 2 - rad);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const inside = rad - len - Math.min(Math.max(qx, qy), 0);
    let nx = 0, ny = 0;
    if (len > 0) { nx = ox / len; ny = oy / len; } else if (qx > qy) nx = 1; else ny = 1;
    const f = Math.max(0, 1 - Math.max(0, inside) / rim) ** 2;
    const i = (y * cw + x) * 4;
    img.data[i] = 127.5 - Math.sign(px) * nx * f * 127.5;
    img.data[i + 1] = 127.5 - Math.sign(py) * ny * f * 127.5;
    img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const NS = 'http://www.w3.org/2000/svg', el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  let host = document.getElementById('lenses');
  if (!host) { host = el('svg', { id: 'lenses', width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }); document.body.append(host); }
  const id = `lens-${key.replace(/\./g, '_')}`;
  const f = el('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  f.append(el('feImage', { href: cv.toDataURL(), x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' }),
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: bend, xChannelSelector: 'R', yChannelSelector: 'G' }));
  host.append(f);
  lenses.set(key, { id, f });
  if (lenses.size > 24) { const [old, v] = lenses.entries().next().value; v.f.remove(); lenses.delete(old); }
  return id;
}

let glassTheme = null;
const calm = matchMedia('(prefers-reduced-transparency: reduce)');
function dress(el) {
  const t = glassTheme;
  if (!t || t.material === 'solid' || (t.shell === 'window' && el.id === 'nav') || (t.shell === 'window' && el.matches('.bar')) || calm.matches) { el.style.removeProperty('backdrop-filter'); return; }
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  const dark = lum(t.colors.bg) < 0.25;
  // Pull what's behind toward the theme's light or dark side, so text stays readable over any cover.
  const tone = dark ? 'saturate(1.5) brightness(.62)' : 'saturate(1.35) contrast(.62) brightness(1.28)';
  const lens = t.material === 'liquid' && t.glassBend ? `url(#${lensFor(w, h, Math.round(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0), t.glassBend * 1.6)}) ` : '';
  el.style.setProperty('backdrop-filter', `${lens}blur(${t.glassBlur + (el.matches('#panel,#details') ? 16 : 0)}px) ${tone}`);
}
const glassWatch = new ResizeObserver((list) => { for (const e of list) dress(e.target); });
const glassPanes = () => document.querySelectorAll('#nav,#panel,#details,.bar');
/** Call after panes are added or the theme changes. */
function dressAll(t) {
  if (t) glassTheme = t;
  for (const el of glassPanes()) { glassWatch.observe(el); dress(el); }
}
calm.addEventListener('change', () => dressAll());
