'use strict';
// Times games by watching which programs are running. Works however a game was
// started, as long as Headquarters is running too.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HELPER = /crash|anticheat|easyanti|battleye|beservice|unins|redist|vc_?x(86|64)|dxsetup|dotnet|setup|installer|updater|prereq|webhelper|cefprocess|overlay|report/i;
const SKIP_DIR = /redist|__installer|directx|anticheat|battleye|dotnet|prereq|^\.egstore$/i;
const base = (p) => String(p || '').split(/[\\/]/).pop().toLowerCase();
const norm = (p) => String(p || '').replace(/[\\/]+/g, '\\').replace(/\\+$/, '').toLowerCase();

/** Names of the programs inside a game's folder. Bounded, so a huge folder can't stall a scan. */
async function exesIn(root, depth = 8) {
  const names = new Set();
  let budget = 40_000;
  const walk = async (dir, d) => {
    let entries; try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (--budget < 0) return;
      if (e.isDirectory()) { if (d > 0 && !SKIP_DIR.test(e.name)) await walk(path.join(dir, e.name), d - 1); }
      else if (/\.exe$/i.test(e.name) && !HELPER.test(e.name)) names.add(e.name.toLowerCase());
    }
  };
  await walk(root, depth);
  return names;
}

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, timeout: 20_000, maxBuffer: 8 << 20 }, (e, out) => resolve(e ? '' : out)));
}
/** Every running program as { name, pid }. tasklist is light enough to call while a game runs. */
async function listProcesses() {
  const out = await run('tasklist.exe', ['/fo', 'csv', '/nh']);
  return [...out.matchAll(/^"([^"]+)","(\d+)"/gm)].map((m) => ({ name: m[1].toLowerCase(), pid: Number(m[2]) }));
}
/** Full paths for a few programs. Protected games may not reveal theirs. */
async function pathsOf(pids) {
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process -Filter '${pids.map((p) => `ProcessId=${Number(p)}`).join(' or ')}' | ForEach-Object { [string]$_.ProcessId + '|' + $_.ExecutablePath }`]);
  return new Map(out.split(/\r?\n/).map((l) => l.split('|')).filter((x) => x[1]).map(([p, f]) => [Number(p), f.trim()]));
}

class Tracker {
  constructor({ onTime, onChange, processes = listProcesses, paths = pathsOf, interval = 30_000, now = Date.now }) {
    Object.assign(this, { onTime, onChange, processes, paths, interval, now });
    this.byName = new Map(); this.roots = new Map(); this.known = new Map(); this.active = new Map();
  }
  /** games: [{ id, store, dir?, exes: [full path or file name] }] */
  async setGames(games) {
    const byName = new Map(), roots = new Map();
    for (const g of games) {
      const names = g.dir ? await exesIn(g.dir) : new Set();
      for (const e of g.exes || []) if (/\.exe$/i.test(e)) names.add(base(e));
      for (const n of names) byName.set(n, [...(byName.get(n) || []), g]);
      const r = [];
      if (g.dir) { r.push(norm(g.dir)); try { r.push(norm(await fs.promises.realpath(g.dir))); } catch { /* protected folder */ } }
      for (const e of g.exes || []) if (/[\\/]/.test(e)) r.push(norm(e));
      roots.set(g.id, r);
    }
    this.byName = byName; this.roots = roots; this.known.clear();
  }
  match(name, file) {
    const c = this.byName.get(name) || [];
    if (!file) return c.length === 1 ? c[0].id : null;
    const f = norm(file);
    const hit = c.find((g) => this.roots.get(g.id).some((r) => f === r || f.startsWith(`${r}\\`)));
    if (hit) return hit.id;
    // Xbox games run from a different folder than the one Windows reports.
    return c.length === 1 && c[0].store === 'xbox' && /\\(xboxgames|windowsapps)\\/.test(f) ? c[0].id : null;
  }
  async tick() {
    const procs = (await this.processes()).filter((p) => this.byName.has(p.name));
    const key = (p) => `${p.pid}:${p.name}`;
    const fresh = procs.filter((p) => !this.known.has(key(p)));
    if (fresh.length) {
      const files = await this.paths(fresh.map((p) => p.pid));
      for (const p of fresh) this.known.set(key(p), this.match(p.name, files.get(p.pid)));
    }
    const live = new Set(procs.map(key));
    for (const k of this.known.keys()) if (!live.has(k)) this.known.delete(k);

    const t = this.now(), running = new Set(procs.map((p) => this.known.get(key(p))).filter(Boolean));
    let changed = false;
    for (const id of running) {
      const last = this.active.get(id);
      if (last === undefined) changed = true;
      else this.onTime(id, Math.min(t - last, this.interval * 2)); // capped, so sleep isn't counted as play
      this.active.set(id, t);
    }
    for (const id of [...this.active.keys()]) if (!running.has(id)) { this.active.delete(id); changed = true; }
    if (changed) this.onChange();
  }
  start(after = () => {}) {
    const loop = async () => { try { await this.tick(); } catch { /* try again next time */ } after(); this.timer = setTimeout(loop, this.interval); };
    loop();
  }
}
module.exports = { Tracker, exesIn };
