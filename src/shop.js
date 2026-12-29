'use strict';
// Today's Fortnite item shop. Epic's own page refuses apps, so this asks fortnite-api.com, a free community service that
// needs no account or key. It is only asked when the shop is opened, and nothing about you or your library is sent.
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { imageType } = require('./art');
const URL_ = 'https://fortnite-api.com/v2/shop', HOSTS = ['fortnite-api.com', 'cdn.fortnite-api.com', 'cdn2.unrealengine.com'];
const FRESH = 15 * 60_000, LATE = 2 * 60_000, KEEP = 10 * 864e5;
const day = (ms) => new Date(ms).toISOString().slice(0, 10); // the shop changes at midnight UTC
const str = (s, max = 200) => (typeof s === 'string' ? s.replace(/<[^>]*>/g, '').trim().slice(0, max) : '');
const picture = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.host) ? x.href : null; } catch { return null; } };

const PARTS = { brItems: null, tracks: 'Jam Track', instruments: 'Instrument', cars: 'Car', legoKits: 'LEGO kit', beans: 'Bean' };
function contents(e) {
  const out = [];
  for (const [k, kind] of Object.entries(PARTS)) for (const x of Array.isArray(e[k]) ? e[k] : []) {
    const i = x.images || {};
    out.push({ name: str(x.name || x.title), type: str(x.type?.displayValue) || kind || 'Item', group: kind, rarity: str(x.rarity?.displayValue), about: str(x.description, 400), since: str(x.introduction?.text), image: picture(x.albumArt || i.featured || i.icon || i.large || i.smallIcon || i.small) });
  }
  return out.filter((x) => x.name);
}
/** Fortnite Festival things are left out: Jam Tracks and instruments, also when an instrument is listed as the pickaxe or
 *  back bling that comes with it. A bundle stays when it has something else in it, such as an outfit. */
const FESTIVAL = /guitar|\bbass\b|drum|keytar|keyboard|microphone|\bmic\b|jam track/i;
function festival(e, items) {
  const music = (x) => ['Jam Track', 'Instrument'].includes(x.group) || FESTIVAL.test(x.type);
  if (!items.some(music)) return false;
  return !e.bundle || items.every((x) => music(x) || ['Pickaxe', 'Back Bling'].includes(x.type));
}
/** The service's answer, cut down to what the page shows. Anything malformed is left out. */
function tidy(data) {
  const sections = new Map();
  for (const e of Array.isArray(data?.entries) ? data.entries : []) {
    const items = contents(e), first = items[0], bundle = str(e.bundle?.name);
    const name = bundle || first?.name || str(/\d+ x (.+?)(?:,| for )/.exec(e.devName)?.[1]);
    if (festival(e, items)) continue;
    if (!name || !Number.isFinite(e.finalPrice)) continue;
    const [, id, row] = /^(.*?)(?:\.(\d+))?$/.exec(String(e.layoutId || '')), key = e.layout?.id || id || 'other';
    if (!sections.has(key)) sections.set(key, { name: str(e.layout?.name) || 'More items', about: str(e.layout?.category), at: Number.isFinite(e.layout?.index) ? e.layout.index : 1e6, offers: [] });
    const colors = ['color1', 'color2', 'color3'].map((k) => e.colors?.[k]).filter((c) => /^[0-9a-f]{8}$/i.test(c || '')).map((c) => `#${c.slice(0, 6)}`);
    sections.get(key).offers.push({
      id: String(e.offerId || `${key}:${name}`), name, kind: bundle ? 'Bundle' : first?.group || first?.type || 'Item', items, colors,
      image: picture(e.newDisplayAsset?.renderImages?.[0]?.image) || picture(e.bundle?.image) || first?.image || null,
      price: e.finalPrice, was: e.regularPrice > e.finalPrice ? e.regularPrice : null, note: str(e.banner?.value, 60),
      wide: /^Size_[2-9]/.test(e.tileSize || ''), gift: !!e.giftable, from: Date.parse(e.inDate) || 0, until: Date.parse(e.outDate) || 0, order: [Number(row) || 0, Number(e.sortPriority) || 0],
    });
  }
  const list = [...sections.values()].sort((a, b) => a.at - b.at);
  for (const s of list) { s.offers.sort((a, b) => b.order[0] - a.order[0] || b.order[1] - a.order[1]); for (const o of s.offers) delete o.order; delete s.at; }
  return { date: Date.parse(data?.date) || 0, sections: list };
}

function itemShop({ dir, fetch, now = Date.now }) {
  const file = path.join(dir, 'fortnite.json'), pics = path.join(dir, 'pictures');
  let last = null, asking = null, busy = 0; const line = [];
  try { last = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
  const tidyUp = () => { try { for (const n of fs.readdirSync(pics)) { const f = path.join(pics, n); if (now() - fs.statSync(f).mtimeMs > KEEP) fs.rmSync(f, { force: true }); } } catch { /* none yet */ } };
  const ask = async () => {
    const res = await fetch(URL_, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const shop = tidy((await res.json()).data);
    if (!shop.sections.length) throw new Error('sent an empty shop');
    last = { at: now(), shop };
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(last)); tidyUp();
  };
  /** The current shop. A saved copy is used for a few minutes, or when the service can't be reached. */
  const get = async (force = false) => {
    // Right after the change the service can still have yesterday's shop, so ask again sooner then.
    const age = last ? now() - last.at : Infinity, current = !!last && day(last.shop.date) === day(now());
    let old = false;
    if (age >= (force ? 20_000 : current ? FRESH : LATE)) {
      try { await (asking ||= ask().finally(() => { asking = null; })); }
      catch (e) { if (!last) throw new Error(`The item shop couldn’t be loaded. Check your internet connection and try again. (${e.message})`); old = true; }
    }
    return { ...last.shop, at: last.at, old, today: day(last.shop.date) === day(now()) };
  };
  /** Shop pictures, kept on disk for a few days. A few are fetched at a time. */
  const image = async (u) => {
    const url = picture(u); if (!url) return null;
    const f = path.join(pics, createHash('sha1').update(url).digest('hex'));
    try { return await fs.promises.readFile(f); } catch { /* not fetched yet */ }
    if (busy >= 8) await new Promise((r) => line.push(r)); else busy++;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }); if (!res.ok) return null;
      const b = Buffer.from(await res.arrayBuffer()); if (!imageType(b)) return null;
      fs.mkdirSync(pics, { recursive: true }); fs.writeFileSync(f, b);
      return b;
    } catch { return null; } finally { const next = line.shift(); if (next) next(); else busy--; }
  };
  return { get, image };
}
module.exports = { itemShop, tidy };
