'use strict';
const say = (...a) => console.log('LOOK', ...a);
const shape = (v, d = 0) => Array.isArray(v) ? `[${v.length}x ${v.length ? shape(v[0], d + 1) : ''}]` : v && typeof v === 'object' ? d > 5 ? '{..}' : `{${Object.entries(v).map(([k, x]) => `${k}:${shape(x, d + 1)}`).join(', ')}}` : JSON.stringify(String(v).slice(0, 90));
(async () => {
  for (const u of ['https://www.fortnite.com/item-shop', 'https://fortnite-api.com/v2/shop']) {
    try {
      const t = Date.now(), r = await fetch(u, { headers: { accept: 'application/json' } }), b = await r.text(); say(u, r.status, r.headers.get('content-type'), b.length, `${Date.now() - t}ms`, r.headers.get('cache-control'));
      if (!u.includes('v2/shop')) continue;
      const d = JSON.parse(b).data, e = d.entries; say('top', Object.keys(d).join(), d.date, 'entries', e.length);
      const first = {}; for (const x of e) for (const k in x) if (!(k in first) && x[k] != null) first[k] = [x[k], 0]; for (const x of e) for (const k in x) if (x[k] != null) first[k][1]++;
      for (const k in first) say('key', k, first[k][1], shape(first[k][0]).slice(0, 1500));
      say('layouts', JSON.stringify([...new Set(e.map((x) => [x.layout?.name, x.layout?.category, x.layout?.index, x.layoutId].join('|')))]).slice(0, 3000));
      say('kinds', JSON.stringify(e.slice(0, 40).map((x) => [x.bundle?.name, x.brItems?.length, x.tracks?.length, x.instruments?.length, x.cars?.length, x.legoKits?.length, x.finalPrice, x.regularPrice, x.sortPriority, x.tileSize, x.banner?.value, x.outDate, !!x.newDisplayAsset?.renderImages?.length])));
      say('hosts', JSON.stringify([...new Set(b.match(/https:\/\/[^/"]+/g))]));
      const im = e.find((x) => x.newDisplayAsset?.renderImages?.length)?.newDisplayAsset.renderImages[0].image; if (im) { const q = await fetch(im); say('image', im, q.status, q.headers.get('content-type'), (await q.arrayBuffer()).byteLength); const s = await fetch(`${im}?width=256`); say('small', s.status, (await s.arrayBuffer()).byteLength); }
    } catch (x) { say(u, 'failed', x.message); }
  }
})();
