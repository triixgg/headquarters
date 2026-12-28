'use strict';
// Epic doesn't document where it keeps play time. This describes the likely files on this PC, for working out why hours
// are missing: file names, sizes and the names of the fields inside. Never values, account IDs or the Windows user name.
const fs = require('node:fs'), path = require('node:path');
const LIMIT = 30 * 1024 * 1024;
const HINT = /play_?time|total_?time|time_?played|minutes_?played|seconds_?played/i;
const hide = (s) => String(s).replace(/[0-9a-f]{16,}/gi, '<id>').replace(/\d{5,}/g, '<n>').replace(/[^\s\\/]+@[^\s\\/]+/g, '<mail>');

function filesUnder(dir, depth = 7, out = []) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (out.length > 4000) break;
    const f = path.join(dir, e.name);
    if (e.isDirectory() && depth > 0) filesUnder(f, depth - 1, out);
    else if (e.isFile()) out.push(f);
  }
  return out;
}
/** Field names and kinds of value, a few levels deep. Names that could identify someone or a game are left out. */
function shape(v, depth = 0) {
  if (Array.isArray(v)) return v.length ? `[${v.length} x ${shape(v[0], depth + 1)}]` : '[]';
  if (v === null || typeof v !== 'object') return typeof v === 'number' ? (v > 0 ? 'number above 0' : 'number 0') : v === null ? 'null' : typeof v;
  if (depth > 5) return '{…}';
  const keys = Object.keys(v), plain = keys.filter((k) => /^[a-z_][a-z_]{0,30}$/i.test(k) && keys.length < 40);
  const rest = keys.length - plain.length, other = keys.find((k) => !plain.includes(k));
  return `{ ${[...plain.map((k) => `${k}: ${shape(v[k], depth + 1)}`), ...(rest ? [`<${rest} other names>: ${shape(v[other], depth + 1)}`] : [])].join(', ')} }`;
}
function epicReport({ roots, games, read = (f) => fs.readFileSync(f, 'utf8') }) {
  const lines = ['Headquarters: Epic report. File and field names only, no values.', `Epic games found: ${games.length}, with hours from Epic: ${games.filter((g) => g.playMinutes).length}`];
  for (const [label, dir] of roots) {
    const all = filesUnder(dir);
    lines.push('', `${label}: ${fs.existsSync(dir) ? `${all.length} files` : 'not there'}`);
    for (const f of all) {
      const rel = hide(path.relative(dir, f)), named = HINT.test(path.basename(f));
      if (!named && !/\.(json|jsonl|dat|db|sqlite|log|ini)$/i.test(f)) continue;
      let size = 0, text = ''; try { size = fs.statSync(f).size; if (size < LIMIT) text = read(f); } catch { /* in use */ }
      const hints = [...new Set(text.match(new RegExp(`[A-Za-z_]{0,24}(?:${HINT.source})[A-Za-z_]{0,24}`, 'gi')) || [])].slice(0, 6);
      if (!named && !hints.length && !/\.json$/i.test(f)) continue;
      lines.push(`- ${rel} (${Math.ceil(size / 1024)} KB)${hints.length ? ` mentions ${hints.map(hide).join(', ')}` : ''}`);
      if (named || hints.length) { try { lines.push(`    ${shape(JSON.parse(text)).slice(0, 700)}`); } catch { /* not JSON */ } }
    }
  }
  return lines.join('\n').slice(0, 20_000);
}
/** JSON files outside the usual place that could hold play time. */
const timeFiles = (dirs) => dirs.flatMap((d) => filesUnder(d)).filter((f) => /\.json$/i.test(f) && HINT.test(path.basename(f).replace(/-/g, '_')));
module.exports = { epicReport, shape, timeFiles };
