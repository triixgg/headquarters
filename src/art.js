'use strict';
// Finds covers online for games whose store left none on this PC.
const EPIC_TYPES = ['DieselGameBoxTall', 'OfferImageTall', 'DieselStoreFrontTall', 'DieselGameBox'];
function epicImage(keyImages) {
  const list = Array.isArray(keyImages) ? keyImages : [];
  const url = EPIC_TYPES.map((t) => list.find((k) => k?.type === t)?.url).find(Boolean);
  return /^https:\/\//.test(url || '') ? url : null;
}
const plain = (s) => s.normalize('NFKD').replace(/[™®©]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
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
/** Many games are also on Steam. Only an exact title match counts, so art is never from another game. */
async function fromSteam(g, fetch) {
  const res = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(plain(g.name))}&cc=us&l=english`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return [];
  const hit = ((await res.json()).items || []).find((i) => i.type === 'app' && plain(i.name) === plain(g.name));
  return hit ? steamArt(hit.id) : [];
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
module.exports = { plain, epicImage, findArt, steamArt, imageType };
