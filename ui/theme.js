'use strict';
// A theme is plain data. Everything the Customize panel edits lives here, and
// an exported theme file is exactly this object.
const STORES = { steam: 'Steam', epic: 'Epic Games', xbox: 'Xbox', gog: 'GOG', ubisoft: 'Ubisoft Connect', ea: 'EA app', battlenet: 'Battle.net', manual: 'Added by you' };

const BASE = {
  name: 'Headquarters',
  colors: { bg: '#0d0d0e', surface: '#19191b', text: '#f6f6f7', accent: '#ffffff' },
  storeColors: { steam: '#5b8fc7', epic: '#c9ccd1', xbox: '#4fae54', gog: '#a86bd1', ubisoft: '#3f7cf0', ea: '#ef5a4c', battlenet: '#35b1e6', manual: '#f0b13a' },
  headFont: 'Segoe UI', bodyFont: 'Segoe UI', headWeight: 600, headStretch: 100, textSize: 15,
  shell: 'window', behind: 'desktop', deskTint: 30, deskAuto: true, deskBlur: false, nav: 'left', navWidth: 264,
  cardSize: 168, ratio: '2/3', gap: 18, radius: 14, corners: 'round', titles: 'below', storeMark: 'none', hover: 'lift', click: 'details',
  contentPad: 26, contentMax: 0, dimUninstalled: true,
  material: 'solid', floating: false, glassTint: 24, glassBlur: 14, glassBend: 45, glassShine: 60,
  scene: 'desert', sceneColors: { a: '#2b6c92', b: '#a83c0c', c: '#4d0d08' },
  bgImage: '', bgDim: 60, bgBlur: 0, sceneDim: 25, bgFit: 'fill', bgArea: 'panel',
  textColors: { menu: '', heading: '', small: '' }, // empty: follows colors.text
  sections: [
    { title: 'Totals', source: 'all', view: 'stats', limit: 0 },
    { title: 'Hours per day', source: 'all', view: 'days', limit: 0 },
    { title: 'Recently played', source: 'recent', view: 'list', limit: 5, size: 'half' },
    { title: 'Hours by store', source: 'all', view: 'stores', limit: 0, size: 'half' },
    { title: 'Installed', source: 'installed', view: 'covers', limit: 0 },
  ],
  css: '',
};

// Built-in looks. They leave the home page alone, so they have no sections: that is what HOMES is for.
const DARK_ON_LIGHT = { epic: '#4a4f58', manual: '#8a5a00' };
const PRESETS = [
  BASE,
  { name: 'Alpine', colors: { bg: '#0b1017', surface: '#151c26', text: '#f2f6fb', accent: '#ffffff' }, scene: 'peaks', sceneColors: { a: '#3a6b99', b: '#234a72', c: '#0d2038' } },
  { name: 'Red silk', colors: { bg: '#120a0a', surface: '#211414', text: '#fff4f2', accent: '#ff5a45' }, scene: 'silk', sceneColors: { a: '#b3170f', b: '#7a0c0c', c: '#2a0405' } },
  { name: 'Lagoon', colors: { bg: '#081314', surface: '#112123', text: '#effafa', accent: '#79e3d4' }, scene: 'silk', sceneColors: { a: '#0e6f74', b: '#0a4468', c: '#04202c' } },
  { name: 'Last light', colors: { bg: '#130d16', surface: '#211827', text: '#fdf4f6', accent: '#ffa27d' }, scene: 'peaks', sceneColors: { a: '#ad4a45', b: '#5c2c63', c: '#231236' } },
  { name: 'Pine', colors: { bg: '#0b110d', surface: '#151e18', text: '#f1f7f1', accent: '#c6ee7a' }, scene: 'peaks', sceneColors: { a: '#4c7a66', b: '#255240', c: '#0b2419' } },
  { name: 'Graphite', colors: { bg: '#0e0f11', surface: '#1a1c1f', text: '#f4f5f6', accent: '#ffffff' }, scene: 'slash', sceneColors: { a: '#3b4048', b: '#565d68', c: '#23262b' } },
  { name: 'Daylight', colors: { bg: '#ffffff', surface: '#f4f4f3', text: '#141517', accent: '#141517' }, scene: 'desert', sceneColors: { a: '#b9dcf0', b: '#f0b98a', c: '#d9936a' }, storeColors: DARK_ON_LIGHT, glassTint: 30 },
  { name: 'Snowfield', colors: { bg: '#f7fafc', surface: '#ffffff', text: '#0d2030', accent: '#0a5fae' }, scene: 'peaks', sceneColors: { a: '#cfe6f5', b: '#a9cbe4', c: '#8bb3d3' }, storeColors: DARK_ON_LIGHT, glassTint: 30 },
  { name: 'Blush', colors: { bg: '#fffafa', surface: '#fdf0f1', text: '#331019', accent: '#b3123f' }, scene: 'silk', sceneColors: { a: '#ffc9cf', b: '#f5a6b4', c: '#ffe1cf' }, storeColors: DARK_ON_LIGHT, glassTint: 25 },
  { name: 'Living room', colors: { bg: '#0b0b0c', surface: '#1a1a1c', text: '#ffffff', accent: '#ffffff' }, scene: 'desert', sceneColors: { a: '#1e3a5c', b: '#6b2f1f', c: '#1c0c10' }, nav: 'hidden', textSize: 20, cardSize: 250, gap: 26, contentPad: 44, titles: 'none', hover: 'zoom' },
  { name: 'Maximum contrast', colors: { bg: '#000000', surface: '#000000', text: '#ffffff', accent: '#ffff00' }, shell: 'open', scene: 'none', textSize: 18, radius: 0, storeMark: 'text', hover: 'glow', dimUninstalled: false },
];

// Ready-made home pages. Each works with every theme. `sketch` is the small drawing on its button: [x, y, width, height, strong?].
const cells = (x, y, w, h, n, step, strong) => Array.from({ length: n }, (_, i) => [x + i * step, y, w, h, strong]);
const HOMES = [
  { name: 'Overview', about: 'Your totals, hours per day, recent games and stores.', sections: BASE.sections,
    sketch: [...cells(4, 4, 20, 10, 4, 24, 1), [4, 17, 92, 20, 0], [4, 40, 44, 12, 0], [52, 40, 44, 12, 0], ...cells(4, 55, 13, 6, 6, 15.8, 0)] },
  { name: 'Stage', about: 'One game up front. Move along the strip to change it.', sections: [
    { title: 'Jump back in', source: 'recent', view: 'stage', limit: 12 }, { title: 'Favorites', source: 'favorites', view: 'row', limit: 20 }, { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }],
    sketch: [[4, 4, 92, 30, 0], [8, 22, 30, 7, 1], [76, 8, 15, 22, 1], ...cells(4, 38, 9, 9, 9, 10.4, 0), ...cells(4, 51, 13, 9, 6, 15.8, 0)] },
  { name: 'Cinema', about: 'A wide banner over scrolling rows.', sections: [
    { title: 'Continue playing', source: 'recent', view: 'spotlight', limit: 1 }, { title: 'Recently played', source: 'recent', view: 'row', limit: 20 }, { title: 'Favorites', source: 'favorites', view: 'row', limit: 20 },
    { title: 'Most played', source: 'mostplayed', view: 'row', limit: 20 }, { title: 'Not installed', source: 'uninstalled', view: 'row', limit: 0 }],
    sketch: [[4, 4, 92, 24, 1], ...cells(4, 32, 13, 12, 6, 15.8, 0), ...cells(4, 48, 13, 12, 6, 15.8, 0)] },
  { name: 'Mosaic', about: 'Big and small tiles for what you play most lately.', sections: [
    { title: 'Lately', source: 'recent', view: 'mosaic', limit: 8 }, { title: 'Favorites', source: 'favorites', view: 'row', limit: 20 }, { title: 'Installed', source: 'installed', view: 'covers', limit: 0 }],
    sketch: [[4, 4, 38, 38, 1], [45, 4, 16, 17, 0], [45, 25, 16, 17, 0], [64, 4, 16, 38, 1], [83, 4, 13, 17, 0], [83, 25, 13, 17, 0], ...cells(4, 46, 16, 14, 5, 19, 0)] },
  { name: 'Gallery', about: 'Every cover, nothing else.', sections: [{ title: 'All games', source: 'all', view: 'covers', limit: 0 }],
    sketch: [4, 23.5, 43].flatMap((y) => cells(4, y, 13, 17, 6, 15.8, 0)) },
  { name: 'Index', about: 'A plain list, quickest to scan.', sections: [{ title: 'Recently played', source: 'recent', view: 'list', limit: 5 }, { title: 'All games', source: 'all', view: 'list', limit: 0 }],
    sketch: [5, 14, 23, 32, 41, 50].flatMap((y) => [[4, y, 7, 6, 1], [15, y + 1, 48, 4, 0], [78, y + 1, 18, 4, 0]]) },
];

const CHOICES = {
  nav: { left: 'Left', right: 'Right', top: 'Top', hidden: 'Hidden' },
  ratio: { '2/3': 'Tall', '3/4': 'Box', '1/1': 'Square', '16/9': 'Wide' },
  titles: { below: 'Below', over: 'On cover', none: 'None' },
  storeMark: { bar: 'Color bar', text: 'Name', none: 'None' },
  hover: { lift: 'Lift', zoom: 'Zoom', glow: 'Glow', none: 'None' },
  click: { details: 'Shows details', play: 'Starts it' },
  material: { solid: 'Solid', frosted: 'Frosted glass', liquid: 'Liquid glass' },
  scene: { none: 'Plain', aurora: 'Aurora', orbs: 'Orbs', dunes: 'Dunes', bands: 'Bands', contours: 'Contours', slash: 'Slash', mesh: 'Glow', desert: 'Desert', peaks: 'Mountains', silk: 'Silk' },
  bgArea: { panel: 'Main panel', window: 'Whole window' },
  bgFit: { fill: 'Fill the space', fit: 'Show all of it', stretch: 'Stretch' },
  shell: { window: 'Rounded panel', open: 'Edge to edge' },
  behind: { desktop: 'My desktop', painted: 'Theme wallpaper' },
  corners: { round: 'Rounded', cut: 'Cut off' },
  view: { stage: 'Stage', spotlight: 'Banner', mosaic: 'Mosaic', row: 'Scrolling row', covers: 'Cover grid', list: 'List', stats: 'Totals', days: 'Hours per day', chart: 'Most hours', stores: 'By store' },
  size: { full: 'Full width', half: 'Half width' },
};
const RANGES = {
  navWidth: [150, 340], cardSize: [90, 420], gap: [0, 60], radius: [0, 40], contentPad: [8, 120], contentMax: [0, 2400],
  textSize: [12, 24], headWeight: [300, 900], headStretch: [75, 125], bgDim: [0, 95], bgBlur: [0, 40], sceneDim: [0, 95], deskTint: [0, 90], glassTint: [5, 95], glassBlur: [0, 40], glassBend: [0, 100], glassShine: [0, 100],
};
// A background is a copy kept by the app, or, in older and imported themes, the picture itself.
const PICTURE = /^(cover:\/\/bg\/[0-9a-f]{40}\.[a-z0-9]{3,4}|data:(image\/(jpeg|png|webp|gif|avif|bmp)|video\/(mp4|webm));base64,[\w+/=]+)$/;
const isVideo = (src) => /^data:video|\.(mp4|webm)$/.test(src);
const HEX = /^#[0-9a-f]{6}$/i;
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (n, [a, b]) => Math.min(b, Math.max(a, n));

/** True when the user's own picture runs behind the menu and the edges too, in place of the desktop. */
const fillsWindow = (t) => !!t.bgImage && (t.bgArea === 'window' || t.behind === 'painted' || t.shell === 'open');
const menuInk = (t) => t.textColors.menu || t.colors.text;
/** Lowest contrast between text and anything it can sit on directly. The menu's own color is left out: it sits on the desktop or a picture. */
const textContrast = (t) => Math.min(...[t.colors.text, t.textColors?.heading, t.textColors?.small].filter(Boolean).flatMap((ink) => [t.colors.bg, t.colors.surface, ...(t.scene === 'none' || t.bgImage ? [] : Object.values(t.sceneColors))].map((c) => contrast(ink, c))));

/** Fill gaps from the base theme and drop anything malformed, so any imported file is safe to apply. */
function normalizeTheme(t) {
  const out = clone(BASE);
  if (!t || typeof t !== 'object') return out;
  for (const k of ['name', 'headFont', 'bodyFont', 'css']) if (typeof t[k] === 'string') out[k] = t[k];
  out.name = out.name.slice(0, 60) || 'Untitled';
  for (const g of ['colors', 'storeColors', 'sceneColors']) for (const k in out[g]) if (HEX.test(t[g]?.[k])) out[g][k] = t[g][k];
  for (const k in out.textColors) if (HEX.test(t.textColors?.[k])) out.textColors[k] = t.textColors[k];
  for (const k in RANGES) if (Number.isFinite(t[k])) out[k] = clamp(t[k], RANGES[k]);
  for (const k of ['nav', 'ratio', 'titles', 'storeMark', 'hover', 'click', 'material', 'scene', 'corners', 'shell', 'behind', 'bgFit', 'bgArea']) if (Object.hasOwn(CHOICES[k], t[k])) out[k] = t[k];
  if (!('shell' in t) && 'css' in t) out.shell = 'open'; // saved before 0.7, when every theme was edge to edge
  if (!('behind' in t) && t.bgImage) out.behind = 'painted'; // a picture picked before 0.8 keeps showing
  out.deskBlur = t.deskBlur === true || t.deskBlur > 0; // a number of pixels in 0.9
  for (const k of ['dimUninstalled', 'floating', 'deskAuto']) if (typeof t[k] === 'boolean') out[k] = t[k];
  if (typeof t.bgImage === 'string' && PICTURE.test(t.bgImage)) out.bgImage = t.bgImage;
  if (Array.isArray(t.sections)) {
    out.sections = t.sections.slice(0, 30).filter((s) => s && typeof s === 'object').map((s) => ({
      // The shelf of spines is gone. Themes saved with one get a cover grid in its place.
      title: s.view === 'spines' && s.title === 'On the shelf' ? 'Installed' : s.title === 'Favourites' ? 'Favorites' : String(s.title ?? '').slice(0, 80), // British spelling until 0.9.1
      source: s.source === 'genre:Tower defence' ? 'genre:Tower defense' : String(s.source ?? 'all').slice(0, 60),
      view: Object.hasOwn(CHOICES.view, s.view) ? s.view : 'covers', limit: clamp(Number(s.limit) || 0, [0, 500]),
      ...(s.size === 'half' ? { size: 'half' } : {}),
    }));
  }
  return out;
}

const hashOf = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.codePointAt(0), 16777619); return x >>> 0; };
// The built-in themes were replaced in versions 0.6 and 0.7. These are fingerprints of the old ones as they were
// saved to disk. Those from 0.6 leave out the home page, which was chosen separately by then.
const LOOK = 3;
const RETIRED = new Set([3417355237, 3418571884, 2943582433, 2460921495, 2848389933, 2336058814, 3283086286, 175931661, 2501016399, 6044729, 790490870, 471633868, 306664235, 3313660417, 1839872986, 2547790878]);
const RETIRED_06 = new Set([2287705578, 86074709, 1093327935, 3821159822, 730063354, 1779689976, 2723171708, 958206878, 3934506974, 3256920776, 1787064090, 92169412]);
const HOME_06 = '[{"title":"Jump back in","source":"recent","view":"stage"';
/** Reads saved look settings. Coming from before 0.7, an old built-in theme gives way to the new
    default, a saved theme stays in use, and unsaved changes are kept under Yours. */
function loadLook(raw) {
  const saved = (Array.isArray(raw?.saved) ? raw.saved : []).map(normalizeTheme);
  if (!raw?.theme) return { v: LOOK, theme: clone(BASE), saved };
  const theme = normalizeTheme(raw.theme), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (raw.v >= LOOK || saved.some((t) => same(t, theme))) return { v: LOOK, theme, saved };
  if (RETIRED_06.has(hashOf(JSON.stringify({ ...raw.theme, sections: 0 })))) {
    // Keep a home page that was picked on purpose; the old default gives way to the new one.
    return { v: LOOK, theme: JSON.stringify(theme.sections).startsWith(HOME_06) ? clone(BASE) : { ...clone(BASE), sections: theme.sections }, saved };
  }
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

let deskLight = null; // how dark and light the desktop wallpaper is, when known
/** The theme's tint, raised only as far as the menu text needs on this wallpaper. */
function deskTintFor(t, light) {
  const ink = menuInk(t);
  // More tint can't help a text color that is close to the tint itself.
  if (!t.deskAuto || !light || contrast(ink, t.colors.bg) < 4.5) return t.deskTint;
  const gray = light[lum(ink) > 0.4 ? 1 : 0], hex = `#${Math.round(gray * 255).toString(16).padStart(2, '0').repeat(3)}`;
  let tint = t.deskTint;
  while (tint < 85 && contrast(ink, mix(hex, t.colors.bg, tint / 100)) < 4.5) tint += 5;
  return tint;
}
let shown = '';
/** The user's own picture, GIF or video. It is a real element, because blurring a CSS background would freeze a GIF. */
function showPicture(t) {
  const box = document.getElementById('bg');
  if (t.bgImage !== shown) {
    shown = t.bgImage;
    if (!shown) box.replaceChildren();
    else {
      const el = document.createElement(isVideo(shown) ? 'video' : 'img');
      if (el.localName === 'video') Object.assign(el, { muted: true, loop: true, autoplay: true, playsInline: true });
      else el.alt = '';
      el.onerror = () => { if (box.contains(el)) toast('That background can’t be shown. Try a different file.'); };
      el.src = shown; box.replaceChildren(el);
    }
  }
  const el = box.firstChild;
  if (el) Object.assign(el.style, { objectFit: { fill: 'cover', fit: 'contain', stretch: 'fill' }[t.bgFit], filter: t.bgBlur ? `blur(${t.bgBlur}px)` : '', inset: `${-2 * t.bgBlur}px`, width: `calc(100% + ${4 * t.bgBlur}px)`, height: `calc(100% + ${4 * t.bgBlur}px)` });
}
function applyTheme(t) {
  const r = document.documentElement, set = (k, v) => r.style.setProperty(`--${k}`, v);
  for (const k in t.colors) set(k, t.colors[k]);
  set('on-accent', inkOn(t.colors.accent));
  const own = (k, v) => (v ? set(k, v) : r.style.removeProperty(`--${k}`)), ink = menuInk(t);
  own('menu-text', t.textColors.menu); own('head-text', t.textColors.heading); own('small-text', t.textColors.small);
  // The soft edge round menu text: the theme's background, or plain black or white if that is too close to the text.
  set('halo', contrast(ink, t.colors.bg) >= 3 ? t.colors.bg : contrast(ink, '#000000') > contrast(ink, '#ffffff') ? '#000000' : '#ffffff');
  for (const k in t.storeColors) { set(`store-${k}`, t.storeColors[k]); }
  set('head-font', fontStack(t.headFont, '"Segoe UI", "Open Sans", sans-serif'));
  set('body-font', fontStack(t.bodyFont, '"Segoe UI", "Open Sans", system-ui, sans-serif'));
  set('head-weight', t.headWeight); set('head-stretch', `${t.headStretch}%`);
  set('text-size', `${t.textSize}px`);
  r.style.fontSize = `${t.textSize}px`;
  for (const [k, v] of Object.entries({ 'nav-width': t.navWidth, card: t.cardSize, gap: t.gap, radius: t.radius, pad: t.contentPad, blur: t.bgBlur })) set(k, `${v}px`);
  set('corner', t.corners === 'cut' ? 'bevel' : 'round');
  set('ratio', t.ratio.replace('/', ' / '));
  set('content-max', t.contentMax >= 400 ? `${t.contentMax}px` : 'none');
  set('dim', `${t.bgDim}%`); set('main-dim', `${t.bgImage ? t.bgDim : t.sceneDim}%`); set('main-image', t.bgBlur ? sceneImage(t, t.bgBlur) : 'var(--bg-image)');
  set('bg-image', sceneImage(t));
  set('desk-tint', `${deskTintFor(t, deskLight)}%`);
  set('tint', `${t.glassTint}%`); set('glass-blur', `${t.glassBlur}px`); set('shine', t.glassShine / 100);
  r.style.colorScheme = lum(t.colors.bg) < 0.25 ? 'dark' : 'light';
  Object.assign(document.body.dataset, { shell: t.shell, behind: window.headquarters?.seeThrough && t.shell === 'window' && !fillsWindow(t) ? t.behind : 'painted', menutext: !!t.textColors.menu, smalltext: !!t.textColors.small, nav: t.nav, titles: t.titles, storemark: t.storeMark, hover: t.hover, dim: t.dimUninstalled, bg: t.bgImage ? 'photo' : t.scene === 'none' ? 'none' : 'scene', material: t.material, floating: t.floating });
  document.getElementById('custom-css').textContent = t.css;
  window.headquarters?.look?.({ symbol: ink, blur: t.deskBlur && document.body.dataset.behind === 'desktop' });
  dressAll(t);
  showPicture(t);
}
if (typeof module !== 'undefined') module.exports = { BASE, PRESETS, HOMES, CHOICES, loadLook, normalizeTheme, contrast, textContrast, inkOn, fillsWindow, menuInk };
