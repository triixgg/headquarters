'use strict';
// Pictures, GIFs and videos chosen as a background. Each is copied unchanged into the app's own folder and named after
// its contents, so themes stay small and the original can be moved or deleted.
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm' };
const LIMIT = 300 * 1024 * 1024, EXPORT_LIMIT = 40 * 1024 * 1024;
const NAME = /^[0-9a-f]{40}\.(jpg|png|webp|gif|bmp|avif|mp4|webm)$/;
const REF = 'cover://bg/';

/** What a file really is, judged by its first bytes. */
function kindOf(b) {
  const s = (a, z) => b.toString('latin1', a, z);
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (s(1, 4) === 'PNG') return 'png';
  if (s(0, 3) === 'GIF') return 'gif';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'webp';
  if (s(0, 2) === 'BM') return 'bmp';
  if (b.readUInt32BE?.(0) === 0x1a45dfa3) return 'webm';
  if (s(4, 8) === 'ftyp') return /^avi[fs]/.test(s(8, 12)) ? 'avif' : /^(hei|hev|mif|msf)/.test(s(8, 12)) ? null : 'mp4';
  return null;
}
const WRONG = 'That file can’t be used as a background. Try a PNG, JPG, GIF, WebP, MP4 or WebM.';

async function addFile(dir, file) {
  const size = (await fs.promises.stat(file)).size;
  if (size > LIMIT) throw new Error('That file is over 300 MB. Pick a smaller one.');
  const f = await fs.promises.open(file), head = Buffer.alloc(16);
  try { await f.read(head, 0, 16, 0); } finally { await f.close(); }
  const kind = kindOf(head);
  if (!kind) throw new Error(WRONG);
  const sum = createHash('sha1'); await pipeline(fs.createReadStream(file), sum);
  const name = `${sum.digest('hex')}.${kind}`, to = path.join(dir, name);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(to)) { await fs.promises.copyFile(file, `${to}.tmp`); await fs.promises.rename(`${to}.tmp`, to); }
  return REF + name;
}
/** Keeps a picture that came inside an imported theme. */
function addData(dir, url) {
  const m = /^data:(?:image|video)\/[\w.+-]+;base64,([\w+/=]+)$/.exec(String(url)), buf = m && Buffer.from(m[1], 'base64');
  const kind = buf?.length > 16 && kindOf(buf);
  if (!kind) throw new Error(WRONG);
  const name = `${createHash('sha1').update(buf).digest('hex')}.${kind}`;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), buf);
  return REF + name;
}
const nameIn = (ref) => { const n = String(ref).startsWith(REF) ? String(ref).slice(REF.length) : ''; return NAME.test(n) ? n : null; };
/** The picture itself, for putting inside an exported theme. Null when it's too big for that. */
function asData(dir, ref) {
  const n = nameIn(ref); if (!n) return null;
  const f = path.join(dir, n);
  if (!fs.existsSync(f) || fs.statSync(f).size > EXPORT_LIMIT) return null;
  return `data:${TYPES[n.split('.')[1]]};base64,${fs.readFileSync(f).toString('base64')}`;
}
/** Answers the page. Videos ask for a piece at a time. */
async function serve(dir, ref, range) {
  const n = nameIn(ref), f = n && path.join(dir, n);
  let size; try { size = (await fs.promises.stat(f)).size; } catch { return new Response(null, { status: 404 }); }
  const headers = { 'content-type': TYPES[n.split('.')[1]], 'accept-ranges': 'bytes' }, m = /^bytes=(\d+)-(\d*)$/.exec(range || '');
  if (!m) return new Response(await fs.promises.readFile(f), { headers: { ...headers, 'content-length': String(size) } });
  const from = Number(m[1]), to = Math.min(size - 1, m[2] ? Number(m[2]) : size - 1, from + 4 * 1024 * 1024 - 1);
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  const h = await fs.promises.open(f), buf = Buffer.alloc(to - from + 1);
  try { await h.read(buf, 0, buf.length, from); } finally { await h.close(); }
  return new Response(buf, { status: 206, headers: { ...headers, 'content-length': String(buf.length), 'content-range': `bytes ${from}-${to}/${size}` } });
}
/** Removes the app's copies that no theme uses any more. */
function prune(dir, ui) {
  if (!ui) return;
  const used = JSON.stringify(ui);
  let list = []; try { list = fs.readdirSync(dir); } catch { return; }
  for (const n of list) if (NAME.test(n) && !used.includes(n)) fs.rmSync(path.join(dir, n), { force: true });
}
module.exports = { addFile, addData, asData, serve, prune, kindOf };
