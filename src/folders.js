'use strict';
// Folders in the menu. Each game remembers the folders it is in (user[id].tags); the list here keeps empty ones too.
const clean = (s) => String(s ?? '').replace(/[,\s]+/g, ' ').trim().slice(0, 40);
const allFolders = (d) => [...new Set([...(d.folders || []), ...Object.values(d.user).flatMap((u) => u.tags || [])])].sort((a, b) => a.localeCompare(b));
/** Makes or changes a folder. `ids` are the games that belong in it, out of the games in `among`. */
function saveFolder(d, { was, name, ids, among }) {
  const to = clean(name), same = (f) => f.toLowerCase() === to.toLowerCase();
  if (!to) throw new Error('Give the folder a name.');
  if (allFolders(d).some((f) => f !== was && same(f))) throw new Error(`You already have a folder called ${to}.`);
  if (was && was !== to) for (const u of Object.values(d.user)) if (u.tags?.includes(was)) u.tags = u.tags.map((t) => (t === was ? to : t));
  d.folders = [...new Set([...(d.folders || []).filter((f) => f !== was), to])];
  const inside = new Set(ids);
  for (const id of among) {
    const has = d.user[id]?.tags?.includes(to);
    if (inside.has(id) && !has) (d.user[id] ??= {}).tags = [...(d.user[id].tags || []), to];
    if (!inside.has(id) && has) d.user[id].tags = d.user[id].tags.filter((t) => t !== to);
  }
  return to;
}
/** Removes the folder only. The games in it stay. */
function removeFolder(d, name) {
  d.folders = (d.folders || []).filter((f) => f !== name);
  for (const u of Object.values(d.user)) if (u.tags?.includes(name)) u.tags = u.tags.filter((t) => t !== name);
}
module.exports = { allFolders, clean, saveFolder, removeFolder };
