'use strict';
// A theme is plain data. Everything the Customize panel edits lives here, and
// an exported theme file is exactly this object.
const STORES = { steam: 'Steam', epic: 'Epic Games', xbox: 'Xbox', gog: 'GOG', ubisoft: 'Ubisoft Connect', ea: 'EA app', battlenet: 'Battle.net', manual: 'Added by you' };

const BASE = {
  name: 'Headquarters',
  colors: { bg: '#0c0d0f', surface: '#191b1f', text: '#f4f5f6', accent: '#ffffff' },
  storeColors: { steam: '#5b8fc7', epic: '#c9ccd1', xbox: '#4fae54', gog: '#a86bd1', ubisoft: '#3f7cf0', ea: '#ef5a4c', battlenet: '#35b1e6', manual: '#f0b13a' },
  headFont: 'Montserrat', bodyFont: 'Segoe UI', headWeight: 700, headStretch: 100, textSize: 15,
  nav: 'left', navWidth: 224,
  cardSize: 172, ratio: '2/3', gap: 20, radius: 8, corners: 'round', titles: 'below', storeMark: 'none', hover: 'lift', click: 'details',
  contentPad: 36, contentMax: 0, dimUninstalled: true,
  material: 'solid', floating: false, glassTint: 45, glassBlur: 4, glassBend: 45, glassShine: 60,
  scene: 'none', sceneColors: { a: '#1d2026', b: '#262a31', c: '#14161a' },
  bgImage: '', bgDim: 60, bgBlur: 0,
  sections: [
    { title: 'Jump back in', source: 'recent', view: 'stage', limit: 12 },
    { title: 'Favourites', source: 'favorites', view: 'row', limit: 20 },
    { title: 'Installed', source: 'installed', view: 'covers', limit: 0 },
  ],
  css: '',
};

// Built-in looks. They leave the home page alone, so they have no sections: that is what HOMES is for.
const DARK_ON_LIGHT = { epic: '#4a4f58', manual: '#8a5a00' };
const PRESETS = [
  BASE,
  { name: 'Whiteout', colors: { bg: '#ffffff', surface: '#f0f0ee', text: '#101113', accent: '#101113' }, storeColors: DARK_ON_LIGHT, nav: 'top', radius: 4, hover: 'zoom' },
  { name: 'Red alert', colors: { bg: '#b3140f', surface: '#97100c', text: '#ffffff', accent: '#ffffff' }, scene: 'slash', sceneColors: { a: '#a3110d', b: '#8c0e0a', c: '#bd1a14' },
    headFont: 'Archivo', headWeight: 800, headStretch: 122, radius: 12, corners: 'cut', titles: 'none', hover: 'zoom' },
  { name: 'Blue room', colors: { bg: '#1230c4', surface: '#0e259c', text: '#ffffff', accent: '#ffe14a' },
    headFont: 'Archivo', headWeight: 700, headStretch: 75, nav: 'right', ratio: '1/1', cardSize: 190, radius: 0, titles: 'below' },
  { name: 'Concrete', colors: { bg: '#cfccc5', surface: '#e2e0da', text: '#17181a', accent: '#b23100' }, scene: 'slash', sceneColors: { a: '#c6c2ba', b: '#bbb7ae', c: '#d8d5ce' }, storeColors: DARK_ON_LIGHT,
    headFont: 'Archivo', headWeight: 800, headStretch: 100, radius: 10, corners: 'cut', storeMark: 'text' },
  { name: 'Pitch', colors: { bg: '#0b2a1c', surface: '#123a28', text: '#f0f7ee', accent: '#c9f26b' }, headWeight: 800, nav: 'top', ratio: '16/9', cardSize: 270, radius: 6, titles: 'over', hover: 'zoom' },
  { name: 'Maximum contrast', colors: { bg: '#000000', surface: '#000000', text: '#ffffff', accent: '#ffff00' }, headFont: 'Segoe UI', textSize: 18, radius: 0, storeMark: 'text', hover: 'glow', dimUninstalled: false },
  { name: 'Living room', colors: { bg: '#000000', surface: '#1c1d20', text: '#ffffff', accent: '#ffffff' }, textSize: 20, nav: 'hidden', cardSize: 260, gap: 28, contentPad: 64, radius: 10, titles: 'none', hover: 'zoom' },
  { name: 'Blackout glass', colors: { bg: '#101216', surface: '#2a2e36', text: '#f6f7f9', accent: '#ffffff' }, scene: 'slash', sceneColors: { a: '#262b34', b: '#3a414d', c: '#1b1f26' },
    material: 'liquid', floating: true, glassTint: 34, glassBend: 70, glassShine: 60, radius: 18 },
  { name: 'Ice', colors: { bg: '#dcebf5', surface: '#ffffff', text: '#0b2233', accent: '#0a4f8f' }, scene: 'slash', sceneColors: { a: '#c3def0', b: '#a5cce6', c: '#eef7fc' }, storeColors: DARK_ON_LIGHT,
    material: 'liquid', floating: true, nav: 'top', glassTint: 50, glassBend: 60, glassShine: 90, radius: 22, hover: 'zoom' },
  { name: 'After hours', colors: { bg: '#1d0f26', surface: '#40203f', text: '#fff3ee', accent: '#ff9d7a' }, scene: 'mesh', sceneColors: { a: '#7a2a4a', b: '#3a2470', c: '#8a3f2c' },
    material: 'frosted', floating: true, glassTint: 40, glassBlur: 22, glassShine: 35, radius: 16, hover: 'glow' },
  { name: 'Deep sea', colors: { bg: '#04222b', surface: '#0c3f4a', text: '#eefbfa', accent: '#7fe6d6' }, scene: 'mesh', sceneColors: { a: '#0b5a63', b: '#0a3a6b', c: '#11665a' },
    material: 'frosted', floating: true, glassTint: 42, glassBlur: 18, glassShine: 40, nav: 'right', radius: 14, ratio: '3/4', cardSize: 184, titles: 'over' },
];

// Ready-made home pages. Each works with every theme. `sketch` is the small drawing on its button: [x, y, width, height, strong?].
const cells = (x, y, w, h, n, step, strong) => Array.from({ length: n }, (_, i) => [x + i * step, y, w, h, strong]);
const HOMES = [
  { name: 'Stage', about: 'One game up front. Move along the strip to change it.', sections: BASE.sections,
    sketch: [[4, 4, 92, 30, 0], [8, 22, 30, 7, 1], [76, 8, 15, 22, 1], ...cells(4, 38, 9, 9, 9, 10.4, 0), ...cells(4, 51, 13, 9, 6, 15.8, 0)] },
  { name: 'Cinema', about: 'A wide banner over scrolling rows.', sections: [
    { title: 'Continue playing', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Recently played', source: 'recent', view: 'row', limit: 20 }, { title: 'Favourites', source: 'favorites', view: 'row', limit: 20 },
    { title: 'Most played', source: 'mostplayed', view: 'row', limit: 20 }, { title: 'Not installed', source: 'uninstalled', view: 'row', limit: 0 }],
    sketch: [[4, 4, 92, 24, 1], ...cells(4, 32, 13, 12, 6, 15.8, 0), ...cells(4, 48, 13, 12, 6, 15.8, 0)] },
  { name: 'Mosaic', about: 'Big and small tiles for what you play most lately.', sections: [
    { title: 'Lately', source: 'recent', view: 'mosaic', limit: 9 }, { title: 'Favourites', source: 'favorites', view: 'row', limit: 20 }, { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }],
    sketch: [[4, 4, 38, 38, 1], [45, 4, 16, 17, 0], [45, 25, 16, 17, 0], [64, 4, 16, 38, 1], [83, 4, 13, 17, 0], [83, 25, 13, 17, 0], ...cells(4, 46, 16, 14, 5, 19, 0)] },
  { name: 'Dashboard', about: 'Your totals, a chart of your hours, then your games.', sections: [
    { title: 'Your library', source: 'all', view: 'stats', limit: 0 }, { title: 'Most played', source: 'mostplayed', view: 'chart', limit: 8, size: 'half' }, { title: 'Recently played', source: 'recent', view: 'list', limit: 8, size: 'half' },
    { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }],
    sketch: [...cells(4, 4, 20, 12, 4, 24, 1), [4, 21, 40, 4, 1], [4, 28, 30, 4, 1], [4, 35, 18, 4, 1], [4, 42, 11, 4, 1], ...[21, 28, 35, 42].map((y) => [52, y, 44, 4, 0]), ...cells(4, 51, 13, 9, 6, 15.8, 0)] },
  { name: 'Gallery', about: 'Every cover, nothing else.', sections: [{ title: 'All games', source: 'all', view: 'covers', limit: 0 }],
    sketch: [4, 23.5, 43].flatMap((y) => cells(4, y, 13, 17, 6, 15.8, 0)) },
  { name: 'Index', about: 'A plain list, quickest to scan.', sections: [{ title: 'Recently played', source: 'recent', view: 'list', limit: 5 }, { title: 'All games', source: 'all', view: 'list', limit: 0 }],
    sketch: [5, 14, 23, 32, 41, 50].flatMap((y) => [[4, y, 7, 6, 1], [15, y + 1, 48, 4, 0], [78, y + 1, 18, 4, 0]]) },
];

const CHOICES = {
  nav: { left: 'Left', right: 'Right', top: 'Top', hidden: 'Hidden' },
  ratio: { '2/3': 'Tall', '3/4': 'Box', '1/1': 'Square', '16/9': 'Wide' },
  titles: { below: 'Below', over: 'On cover', none: 'None' },
  storeMark: { bar: 'Colour bar', text: 'Name', none: 'None' },
  hover: { lift: 'Lift', zoom: 'Zoom', glow: 'Glow', none: 'None' },
  click: { details: 'Shows details', play: 'Starts it' },
  material: { solid: 'Solid', frosted: 'Frosted glass', liquid: 'Liquid glass' },
  scene: { none: 'Plain', aurora: 'Aurora', orbs: 'Orbs', dunes: 'Dunes', bands: 'Bands', contours: 'Contours', slash: 'Slash', mesh: 'Glow' },
  corners: { round: 'Rounded', cut: 'Cut off' },
  view: { stage: 'Stage', spotlight: 'Banner', mosaic: 'Mosaic', row: 'Scrolling row', covers: 'Cover grid', list: 'List', chart: 'Hours chart', stats: 'Totals' },
  size: { full: 'Full width', half: 'Half width' },
};
const RANGES = {
  navWidth: [150, 340], cardSize: [90, 420], gap: [0, 60], radius: [0, 40], contentPad: [8, 120], contentMax: [0, 2400],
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
  for (const k of ['nav', 'ratio', 'titles', 'storeMark', 'hover', 'click', 'material', 'scene', 'corners']) if (Object.hasOwn(CHOICES[k], t[k])) out[k] = t[k];
  for (const k of ['dimUninstalled', 'floating']) if (typeof t[k] === 'boolean') out[k] = t[k];
  if (typeof t.bgImage === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(t.bgImage)) out.bgImage = t.bgImage;
  if (Array.isArray(t.sections)) {
    out.sections = t.sections.slice(0, 30).filter((s) => s && typeof s === 'object').map((s) => ({
      // The shelf of spines is gone. Themes saved with one get a cover grid in its place.
      title: s.view === 'spines' && s.title === 'On the shelf' ? 'Installed' : String(s.title ?? '').slice(0, 80), source: String(s.source ?? 'all').slice(0, 60),
      view: Object.hasOwn(CHOICES.view, s.view) ? s.view : 'covers', limit: clamp(Number(s.limit) || 0, [0, 500]),
      ...(s.size === 'half' ? { size: 'half' } : {}),
    }));
  }
  return out;
}

const hashOf = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.codePointAt(0), 16777619); return x >>> 0; };
// The built-in themes were replaced in version 0.6. These are fingerprints of the old ones as they were saved to disk.
const LOOK = 2;
const RETIRED = new Set([3417355237, 3418571884, 2943582433, 2460921495, 2848389933, 2336058814, 3283086286, 175931661, 2501016399, 6044729, 790490870, 471633868, 306664235, 3313660417, 1839872986, 2547790878]);
/** Reads saved look settings. Coming from before 0.6, an old built-in theme gives way to the new
    default, a saved theme stays in use, and unsaved changes are kept under Yours. */
function loadLook(raw) {
  const saved = (Array.isArray(raw?.saved) ? raw.saved : []).map(normalizeTheme);
  if (!raw?.theme) return { v: LOOK, theme: clone(BASE), saved };
  const theme = normalizeTheme(raw.theme), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (raw.v >= LOOK || saved.some((t) => same(t, theme))) return { v: LOOK, theme, saved };
  if (!RETIRED.has(hashOf(JSON.stringify(raw.theme)))) {
    const taken = new Set([...PRESETS, ...saved].map((t) => t.name.toLowerCase()));
    let name = `${theme.name.slice(0, 40)} (my changes)`;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${theme.name.slice(0, 40)} (my changes ${n})`;
    saved.push({ ...theme, name });
  }
  return { v: LOOK, theme: clone(BASE), saved };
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
  set('head-font', fontStack(t.headFont, '"Segoe UI", "Open Sans", sans-serif'));
  set('body-font', fontStack(t.bodyFont, '"Segoe UI", "Open Sans", system-ui, sans-serif'));
  set('head-weight', t.headWeight); set('head-stretch', `${t.headStretch}%`);
  r.style.fontSize = `${t.textSize}px`;
  for (const [k, v] of Object.entries({ 'nav-width': t.navWidth, card: t.cardSize, gap: t.gap, radius: t.radius, pad: t.contentPad, blur: t.bgBlur })) set(k, `${v}px`);
  set('corner', t.corners === 'cut' ? 'bevel' : 'round');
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
if (typeof module !== 'undefined') module.exports = { BASE, PRESETS, HOMES, CHOICES, loadLook, normalizeTheme, contrast, textContrast, inkOn };
