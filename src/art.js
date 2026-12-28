'use strict';
// Finds covers online for games whose store left none on this PC.
const EPIC_TYPES = ['DieselGameBoxTall', 'OfferImageTall', 'DieselStoreFrontTall', 'DieselGameBox'];
function epicImage(keyImages) {
  const list = Array.isArray(keyImages) ? keyImages : [];
  const url = EPIC_TYPES.map((t) => list.find((k) => k?.type === t)?.url).find(Boolean);
  return /^https:\/\//.test(url || '') ? url : null;
}
// Drop ™ and ® first: normalize() would spell ™ out as the letters TM.
const plain = (s) => s.replace(/[™®©℠]/g, '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const EDITION = / (?:(?:game of the year|goty|definitive|deluxe|ultimate|complete|standard|gold|premium|special|enhanced|legendary|anniversary|digital|windows|pc) )+edition$| (?:goty|remastered)$/;
const bare = (s) => plain(s).replace(EDITION, '');

/** The same game under a slightly different title, such as another edition. Exact titles win. */
function pickTitle(name, items) {
  const apps = (Array.isArray(items) ? items : []).filter((i) => i?.type === 'app'), want = plain(name), short = bare(name);
  if (!want) return null;
  return (apps.find((i) => plain(i.name) === want) || apps.find((i) => bare(i.name) === short))?.id || null;
}
const QUERY = 'query catalogItemQuery($namespace: String!, $id: String!, $locale: String) { Catalog { catalogItem(namespace: $namespace, id: $id, locale: $locale) { keyImages { type url } } } }';

async function fromEpic(g, fetch) {
  if (!g.epic?.namespace || !g.epic?.itemId) return [];
  const res = await fetch('https://launcher.store.epicgames.com/graphql', {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ query: QUERY, variables: { namespace: g.epic.namespace, id: g.epic.itemId, locale: 'en-US' } }),
  });
  if (!res.ok) return [];
  const url = epicImage((await res.json()).data?.Catalog?.catalogItem?.keyImages);
  return url ? [url] : [];
}
/** Steam's public details for up to 50 games at a time. */
async function steamItems(appids, want, fetch) {
  const q = { ids: appids.map((appid) => ({ appid: Number(appid) })), context: { language: 'english', country_code: 'US' }, data_request: want };
  const res = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(q))}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Steam answered ${res.status}`);
  const items = (await res.json()).response?.store_items;
  if (!Array.isArray(items)) throw new Error('Steam sent something else');
  return items;
}
/** Newer games keep their images under an address only Steam knows. Tall covers first, then the closest thing to one. */
function assetUrls(item) {
  const a = item?.assets, form = a?.asset_url_format;
  if (typeof form !== 'string' || !form.includes('${FILENAME}')) return [];
  return [a.library_capsule_2x, a.library_capsule, a.hero_capsule_2x, a.hero_capsule, a.header].filter((f) => typeof f === 'string' && f)
    .map((f) => `https://shared.akamai.steamstatic.com/store_item_assets/${form.replace('${FILENAME}', f)}`);
}
/** Many games are also on Steam. Only the same title counts, so art is never from another game. */
async function fromSteam(g, fetch) {
  let id = /^steam:(\d+)$/.exec(g.id || '')?.[1];
  if (!id) {
    const res = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(bare(g.name))}&cc=us&l=english`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    id = pickTitle(g.name, (await res.json()).items);
  }
  if (!id) return [];
  let exact = []; try { exact = assetUrls((await steamItems([id], { include_assets: true }, fetch))[0]); } catch { /* use the usual address */ }
  return [...steamArt(id), ...exact];
}
const steamArt = (id) => [`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`, `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`];

/** Tries each source; `usable(url)` downloads and keeps the first one that is really an image. */
async function findArt(g, fetch, usable) {
  for (const source of [fromEpic, fromSteam]) {
    let urls = []; try { urls = await source(g, fetch); } catch { /* offline or changed: try the next */ }
    for (const u of urls) if (await usable(u)) return u;
  }
  return null;
}
/** Servers mislabel images, so look at the bytes. */
function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 0, 3) === 'GIF') return 'image/gif';
  return null;
}
module.exports = { plain, bare, pickTitle, steamItems, assetUrls, epicImage, findArt, steamArt, imageType };
