'use strict';
// Stores only give a running total per game. This keeps the change between looks, by day,
// so the hours chart fills in from the first time the app runs.
const KEEP = 400;
const dayOf = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

/** games: [{ id, playMinutes, lastPlayed }]. Updates log = { days: { 'YYYY-MM-DD': minutes }, seen: { id: { m, at } } }. */
function recordDays(log, games, now = Date.now()) {
  for (const g of games) {
    const m = g.playMinutes || 0, old = log.seen[g.id];
    if (old && m > old.m) {
      const added = m - old.m;
      // A total can also jump because a store corrected it. Nobody plays longer than the time that passed.
      if (added <= (now - old.at) / 60_000 + 5) {
        const day = dayOf(g.lastPlayed > old.at && g.lastPlayed <= now ? g.lastPlayed : now);
        log.days[day] = (log.days[day] || 0) + added;
      }
    }
    // Keep the old time while nothing changes, so hours a store reports late still count.
    if (!old || m !== old.m) log.seen[g.id] = { m, at: now };
  }
  const oldest = dayOf(now - KEEP * 864e5);
  for (const d of Object.keys(log.days)) if (d < oldest) delete log.days[d];
}
/** After a person edits a game's hours by hand: take the new total without counting it as play. */
function forgetChange(log, g, now = Date.now()) { log.seen[g.id] = { m: g.playMinutes || 0, at: now }; }
module.exports = { recordDays, forgetChange, dayOf };
