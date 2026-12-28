'use strict';
// Things Electron can't do itself for a see-through window on Windows. Every function reports whether it worked, and
// the app carries on without the effect when it didn't.
let api;
function load() {
  if (api !== undefined) return api;
  api = null;
  if (process.platform !== 'win32') return api;
  try {
    const k = require('koffi'), user = k.load('user32.dll'), dwm = k.load('dwmapi.dll');
    k.struct('HQ_ACCENT', { state: 'int', flags: 'int', color: 'uint32', animation: 'int' });
    k.struct('HQ_ATTRIBUTE', { kind: 'int', data: 'void *', size: 'size_t' });
    api = {
      k, accent: k.alloc('HQ_ACCENT', 1),
      getLong: user.func('intptr_t GetWindowLongPtrW(intptr_t h, int i)'),
      setLong: user.func('intptr_t SetWindowLongPtrW(intptr_t h, int i, intptr_t v)'),
      setPos: user.func('bool SetWindowPos(intptr_t h, intptr_t after, int x, int y, int w, int t, uint32_t f)'),
      compose: user.func('int SetWindowCompositionAttribute(intptr_t h, HQ_ATTRIBUTE *d)'),
      dwmSet: dwm.func('int DwmSetWindowAttribute(intptr_t h, uint32_t a, int *v, uint32_t n)'),
    };
  } catch (e) { console.error('Windows effects are not available:', e.message); }
  return api;
}
const handleOf = (win) => { const h = win.getNativeWindowHandle(); return h.length === 8 ? h.readBigInt64LE() : BigInt(h.readInt32LE()); };
const attempt = (fn) => { try { return !!load() && fn(load()); } catch (e) { console.error(e.message); return false; } };

/** See-through windows lack the resizable-frame style (WS_THICKFRAME), and Windows won't snap a window without it. */
const allowSnapping = (win) => attempt((w) => {
  const h = handleOf(win);
  w.setLong(h, -16, BigInt(w.getLong(h, -16)) | 0x40000n);
  return !!w.setPos(h, 0n, 0, 0, 0, 0, 0x37);
});
/** Windows blurs whatever is behind the see-through parts, live. It has one strength, so this is on or off. */
const blurBehind = (win, on) => attempt((w) => {
  const h = handleOf(win);
  w.k.encode(w.accent, 'HQ_ACCENT', { state: on ? 3 : 0, flags: 0, color: 0, animation: 0 });
  // The blur fills the window's whole rectangle, so Windows has to round the corners (does nothing on Windows 10).
  w.dwmSet(h, 33, [on ? 2 : 0], 4);
  return !!w.compose(h, { kind: 19, data: w.accent, size: 16 });
});
module.exports = { allowSnapping, blurBehind };
