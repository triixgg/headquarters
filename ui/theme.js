'use strict';
// A theme is plain data. Everything the Customize panel edits lives here, and
// an exported theme file is exactly this object.
const STORES = { steam: 'Steam', epic: 'Epic Games', xbox: 'Xbox', gog: 'GOG', ubisoft: 'Ubisoft Connect', ea: 'EA app', battlenet: 'Battle.net', manual: 'Added by you' };

const BASE = {
  name: 'Cabinet',
  colors: { bg: '#17302f', surface: '#21413f', text: '#eaf2ec', accent: '#f0b13a' },
  storeColors: { steam: '#5b8fc7', epic: '#c9ccd1', xbox: '#4fae54', gog: '#a86bd1', ubisoft: '#3f7cf0', ea: '#ef5a4c', battlenet: '#35b1e6', manual: '#f0b13a' },
  headFont: 'Bahnschrift', bodyFont: 'Segoe UI', headWeight: 600, headStretch: 80, textSize: 15,
  nav: 'left', navWidth: 210,
  cardSize: 168, ratio: '2/3', gap: 20, radius: 4, titles: 'below', storeMark: 'bar', hover: 'lift', click: 'details',
  spineSize: 300, contentPad: 36, contentMax: 0, dimUninstalled: true,
  material: 'solid', floating: false, glassTint: 45, glassBlur: 4, glassBend: 45, glassShine: 60,
  scene: 'none', sceneColors: { a: '#1f5a55', b: '#2b4a6b', c: '#5a4a2a' },
  bgImage: '', bgDim: 60, bgBlur: 0,
  sections: [
    { title: 'Jump back in', source: 'recent', view: 'spotlight', limit: 1 },
    { title: 'On the shelf', source: 'installed', view: 'spines', limit: 0 },
    { title: 'Favourites', source: 'favorites', view: 'row', limit: 12 },
    { title: 'Not installed', source: 'uninstalled', view: 'covers', limit: 0 },
  ],
  css: '',
};

const PRESETS = [
  BASE,
  { name: 'Daylight', colors: { bg: '#dfe7ee', surface: '#ffffff', text: '#1c2745', accent: '#c4265e' },
    storeColors: { epic: '#4a4f58', manual: '#c4265e' }, headFont: 'Segoe UI Variable Display', headStretch: 100, headWeight: 650, nav: 'top', radius: 14, cardSize: 180, hover: 'zoom',
    sections: [{ title: 'Recently played', source: 'recent', view: 'row', limit: 10 }, { title: 'Everything you own', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Ledger', colors: { bg: '#23262e', surface: '#2e323c', text: '#e7e9ee', accent: '#86b6ff' },
    headFont: 'Segoe UI', headStretch: 100, textSize: 14, radius: 0, navWidth: 190, contentPad: 24, storeMark: 'text',
    sections: [{ title: 'Library', source: 'all', view: 'list', limit: 0 }] },
  { name: 'Plum arcade', colors: { bg: '#2b1245', surface: '#421d66', text: '#fbeaff', accent: '#ff7ac8' },
    headFont: 'Impact', headWeight: 400, headStretch: 100, nav: 'right', ratio: '1/1', cardSize: 200, radius: 22, titles: 'over', hover: 'glow',
    sections: [{ title: 'Up next', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Most played', source: 'mostplayed', view: 'row', limit: 10 }, { title: 'Ready to play', source: 'installed', view: 'covers', limit: 0 }] },
  { name: 'Pocket LCD', colors: { bg: '#c4cfa1', surface: '#b2bf8a', text: '#1c2710', accent: '#34451a' },
    storeColors: Object.fromEntries(['steam', 'epic', 'xbox', 'gog', 'ubisoft', 'ea', 'battlenet', 'manual'].map((s, i) => [s, i % 2 ? '#5d6f35' : '#34451a'])),
    headFont: 'Cascadia Mono', bodyFont: 'Cascadia Mono', headStretch: 100, headWeight: 700, textSize: 14, radius: 0, ratio: '1/1', cardSize: 140, gap: 14, hover: 'none', nav: 'top',
    sections: [{ title: 'Continue', source: 'recent', view: 'row', limit: 8 }, { title: 'All games', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Blueprint', colors: { bg: '#163b82', surface: '#1f4a99', text: '#f2f6ff', accent: '#ffd84d' }, scene: 'contours', sceneColors: { a: '#2c5bb0', b: '#24509f', c: '#3a68b8' },
    headFont: 'Cascadia Mono', headStretch: 100, headWeight: 400, radius: 2, storeMark: 'text',
    sections: [{ title: 'Last session', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Index', source: 'all', view: 'list', limit: 0 }] },
  { name: 'Billboard', colors: { bg: '#ffd200', surface: '#ffe676', text: '#14110a', accent: '#14110a' }, storeColors: { epic: '#4a4a4a', manual: '#14110a' },
    headFont: 'Impact', headWeight: 400, headStretch: 100, ratio: '16/9', cardSize: 270, radius: 0, titles: 'over', hover: 'zoom', nav: 'right',
    sections: [{ title: 'Now playing', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Everything', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Dune club', colors: { bg: '#5a2418', surface: '#743122', text: '#ffeadb', accent: '#ffc27a' }, scene: 'dunes', sceneColors: { a: '#6e2c1e', b: '#83402a', c: '#4a1c26' },
    headFont: 'Sitka Heading', headStretch: 100, headWeight: 600, radius: 10, spineSize: 340 },
  { name: 'High contrast', colors: { bg: '#000000', surface: '#000000', text: '#ffffff', accent: '#ffff00' }, headFont: 'Segoe UI', headStretch: 100, headWeight: 700, textSize: 18, radius: 0, storeMark: 'text', hover: 'glow', dimUninstalled: false,
    sections: [{ title: 'Recently played', source: 'recent', view: 'list', limit: 5 }, { title: 'All games', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Clear water', colors: { bg: '#d3ebf3', surface: '#ffffff', text: '#0a2836', accent: '#005f80' }, scene: 'dunes', sceneColors: { a: '#a9dbe8', b: '#79c1da', c: '#f3d3a8' },
    material: 'liquid', floating: true, glassTint: 48, glassBlur: 4, glassBend: 60, glassShine: 85, headFont: 'Segoe UI Variable Display', headStretch: 100, headWeight: 650, radius: 20, storeMark: 'none', hover: 'zoom', storeColors: { epic: '#4a4f58', manual: '#005f80' },
    sections: [{ title: 'Jump back in', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }, { title: 'Not installed', source: 'uninstalled', view: 'row', limit: 0 }] },
  { name: 'Deep current', colors: { bg: '#061a2e', surface: '#12395a', text: '#f0f8ff', accent: '#7fd6ff' }, scene: 'orbs', sceneColors: { a: '#0f5c8a', b: '#5a2f9e', c: '#0b716a' },
    material: 'liquid', floating: true, glassTint: 34, glassBlur: 4, glassBend: 70, glassShine: 70, headFont: 'Segoe UI Variable Display', headStretch: 100, radius: 22, storeMark: 'none', hover: 'glow',
    sections: [{ title: 'Jump back in', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Recently played', source: 'recent', view: 'row', limit: 12 }, { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }] },
  { name: 'Citrus soda', colors: { bg: '#ffdf85', surface: '#fff6dc', text: '#3a1500', accent: '#a8231b' }, scene: 'bands', sceneColors: { a: '#ffb84d', b: '#ff9c66', c: '#ffeeb0' }, storeColors: { epic: '#4a4f58', manual: '#a8231b' },
    material: 'liquid', floating: true, glassTint: 58, glassBlur: 5, glassBend: 80, glassShine: 95, nav: 'top', headFont: 'Trebuchet MS', headStretch: 100, headWeight: 700, radius: 28, ratio: '1/1', cardSize: 190, titles: 'over', storeMark: 'none', hover: 'zoom',
    sections: [{ title: 'Fresh', source: 'recent', view: 'row', limit: 10 }, { title: 'All games', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Rose quartz', colors: { bg: '#f8e1e8', surface: '#ffffff', text: '#431629', accent: '#9c164b' }, scene: 'aurora', sceneColors: { a: '#f2aec4', b: '#d3bdf0', c: '#ffcfb5' }, storeColors: { epic: '#5b5560', manual: '#9c164b' },
    material: 'liquid', floating: true, glassTint: 56, glassBlur: 6, glassBend: 45, glassShine: 90, nav: 'top', headFont: 'Sitka Heading', headStretch: 100, radius: 18, storeMark: 'none',
    sections: [{ title: 'Recently played', source: 'recent', view: 'row', limit: 10 }, { title: 'Collection', source: 'all', view: 'covers', limit: 0 }] },
  { name: 'Midnight aurora', colors: { bg: '#0a1024', surface: '#1a2350', text: '#f0f4ff', accent: '#9cf0d0' }, scene: 'aurora', sceneColors: { a: '#146358', b: '#3b2f8f', c: '#7a2466' },
    material: 'frosted', floating: true, glassTint: 40, glassBlur: 22, glassShine: 40, headFont: 'Segoe UI Variable Display', headStretch: 100, radius: 16 },
  { name: 'Smoked', colors: { bg: '#1c1c20', surface: '#34343b', text: '#f4f1ec', accent: '#ffb46b' }, scene: 'contours', sceneColors: { a: '#4b4d57', b: '#3a3c45', c: '#5c4a3d' },
    material: 'frosted', floating: true, glassTint: 50, glassBlur: 14, glassShine: 30, nav: 'right', radius: 8,
    sections: [{ title: 'Recently played', source: 'recent', view: 'row', limit: 12 }, { title: 'On the shelf', source: 'installed', view: 'spines', limit: 0 }] },
  { name: 'Sofa', colors: { bg: '#000000', surface: '#1d1d1f', text: '#ffffff', accent: '#ffffff' },
    headStretch: 100, headWeight: 500, textSize: 20, nav: 'hidden', cardSize: 260, gap: 28, contentPad: 64, titles: 'none', storeMark: 'none', hover: 'zoom',
    sections: [{ title: 'Continue', source: 'recent', view: 'row', limit: 12 }, { title: 'Favourites', source: 'favorites', view: 'row', limit: 20 }, { title: 'Installed', source: 'installed', view: 'row', limit: 0 }] },
];

const CHOICES = {
  nav: { left: 'Left', right: 'Right', top: 'Top', hidden: 'Hidden' },
  ratio: { '2/3': 'Tall', '3/4': 'Box', '1/1': 'Square', '16/9': 'Wide' },
  titles: { below: 'Below', over: 'On cover', none: 'None' },
  storeMark: { bar: 'Colour bar', text: 'Name', none: 'None' },
  hover: { lift: 'Lift', zoom: 'Zoom', glow: 'Glow', none: 'None' },
  click: { details: 'Shows details', play: 'Starts it' },
  material: { solid: 'Solid', frosted: 'Frosted glass', liquid: 'Liquid glass' },
  scene: { none: 'Plain', aurora: 'Aurora', orbs: 'Orbs', dunes: 'Dunes', bands: 'Bands', contours: 'Contours' },
  view: { spotlight: 'Spotlight', row: 'Scrolling row', covers: 'Cover grid', spines: 'Spines', list: 'List' },
};
const RANGES = {
  navWidth: [150, 340], cardSize: [90, 420], gap: [0, 60], radius: [0, 40], spineSize: [180, 480], contentPad: [8, 120], contentMax: [0, 2400],
  textSize: [12, 24], headWeight: [300, 900], headStretch: [75, 125], bgDim: [0, 95], bgBlur: [0, 40], glassTint: [5, 95], glassBlur: [0, 40], glassBend: [0, 100], glassShine: [0, 100],
};
const HEX = /^#[0-9a-f]{6}$/i;
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (n, [a, b]) => Math.min(b, Math.max(a, n));

/** Lowest contrast between text and anything it can sit on directly. */
const textContrast = (t) => Math.min(...[t.colors.bg, t.colors.surface, ...(t.scene === 'none' || t.bgImage ? [] : Object.values(t.sceneColors))].map((c) => contrast(t.colors.text, c)));

/** Fill gaps from the base theme and drop anything malformed, so any imported file is safe to apply. */
function normalizeTheme(t) {
  const out = clone(BASE);
  if (!t || typeof t !== 'object') return out;
  for (const k of ['name', 'headFont', 'bodyFont', 'css']) if (typeof t[k] === 'string') out[k] = t[k];
  out.name = out.name.slice(0, 60) || 'Untitled';
  for (const g of ['colors', 'storeColors', 'sceneColors']) for (const k in out[g]) if (HEX.test(t[g]?.[k])) out[g][k] = t[g][k];
  for (const k in RANGES) if (Number.isFinite(t[k])) out[k] = clamp(t[k], RANGES[k]);
  for (const k of ['nav', 'ratio', 'titles', 'storeMark', 'hover', 'click', 'material', 'scene']) if (Object.hasOwn(CHOICES[k], t[k])) out[k] = t[k];
  for (const k of ['dimUninstalled', 'floating']) if (typeof t[k] === 'boolean') out[k] = t[k];
  if (typeof t.bgImage === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(t.bgImage)) out.bgImage = t.bgImage;
  if (Array.isArray(t.sections)) {
    out.sections = t.sections.slice(0, 30).filter((s) => s && typeof s === 'object').map((s) => ({
      title: String(s.title ?? '').slice(0, 80), source: String(s.source ?? 'all').slice(0, 60),
      view: Object.hasOwn(CHOICES.view, s.view) ? s.view : 'covers', limit: clamp(Number(s.limit) || 0, [0, 500]),
    }));
  }
  return out;
}

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const inkOn = (hex) => (contrast(hex, '#ffffff') >= contrast(hex, '#111418') ? '#ffffff' : '#111418');
const fontStack = (f, fallback) => `"${f.replace(/["\\;{}]/g, '')}", ${fallback}`;

function applyTheme(t) {
  const r = document.documentElement, set = (k, v) => r.style.setProperty(`--${k}`, v);
  for (const k in t.colors) set(k, t.colors[k]);
  set('on-accent', inkOn(t.colors.accent));
  for (const k in t.storeColors) { set(`store-${k}`, t.storeColors[k]); }
  set('head-font', fontStack(t.headFont, 'Bahnschrift, "Roboto", "Segoe UI", sans-serif'));
  set('body-font', fontStack(t.bodyFont, '"Segoe UI", "Open Sans", system-ui, sans-serif'));
  set('head-weight', t.headWeight); set('head-stretch', `${t.headStretch}%`);
  r.style.fontSize = `${t.textSize}px`;
  for (const [k, v] of Object.entries({ 'nav-width': t.navWidth, card: t.cardSize, gap: t.gap, radius: t.radius, spine: t.spineSize, pad: t.contentPad, blur: t.bgBlur })) set(k, `${v}px`);
  set('ratio', t.ratio.replace('/', ' / '));
  set('content-max', t.contentMax >= 400 ? `${t.contentMax}px` : 'none');
  set('dim', `${t.bgDim}%`);
  set('bg-image', t.bgImage ? `url("${t.bgImage}")` : sceneImage(t));
  set('tint', `${t.glassTint}%`); set('shine', t.glassShine / 100);
  r.style.colorScheme = lum(t.colors.bg) < 0.25 ? 'dark' : 'light';
  Object.assign(document.body.dataset, { nav: t.nav, titles: t.titles, storemark: t.storeMark, hover: t.hover, dim: t.dimUninstalled, bg: t.bgImage ? 'photo' : t.scene === 'none' ? 'none' : 'scene', material: t.material, floating: t.floating });
  document.getElementById('custom-css').textContent = t.css;
  dressAll(t);
}
if (typeof module !== 'undefined') module.exports = { BASE, PRESETS, normalizeTheme, contrast, textContrast, inkOn };
