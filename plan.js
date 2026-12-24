// The daily plan: five short parts, ear first and then voice, chosen from how the last tries went. Pure functions, no page code.
(function (root) {
  const PATH = ['hijaz1', 'hijaz2', 'hijaz3', 'hijaz4', 'kurd1', 'kurd2', 'kurd3', 'kurd4']; // in the order they are met
  const WARM = ['hold', 'slide', 'down'], PIECES = ['fatiha1', 'fatiha2', 'fatiha3', 'fatiha4', 'fatiha5', 'fatiha6', 'fatiha7', 'fatiha8'];
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const voice = (store) => store.log.filter((l) => l.v >= 7);
  // The seven Pitch Lab and Hijaz exercises were rebuilt on real recitation in version 8, so older tries say nothing about them.
  const tries = (store, id) => voice(store).filter((l) => l.id === id && (l.v >= 8 || id.startsWith('fatiha')));

  // Learned: at least two of the last three tries had the right movement.
  const learned = (store, id) => tries(store, id).slice(-3).filter((l) => l.passed).length >= 2;
  // The first one not learned yet; when all are learned, the one left alone the longest.
  function nextOf(store, ids) {
    const open = ids.find((id) => !learned(store, id)); if (open) return open;
    const last = (id) => { const l = tries(store, id); return l.length ? l[l.length - 1].at : 0; }; return ids.slice().sort((a, b) => last(a) - last(b))[0];
  }
  function rate(store, g, n = 10) { const l = store.ear.filter((x) => x.g === g).slice(-n); return l.length < 5 ? 0 : l.filter((x) => x.ok).length / l.length; }

  function make(store, now) {
    const a = rate(store, 'move'), b = rate(store, 'home'), ear = a >= 0.8 && b >= 0.8 ? (new Date(now).getDate() % 2 ? 'move' : 'home') : a <= b ? 'move' : 'home';
    return { day: dayKey(now), since: now, skip: [], steps: [
      { k: 'ear', id: ear, need: 5 }, { k: 'voice', id: nextOf(store, WARM), need: 2 }, { k: 'voice', id: nextOf(store, PATH), need: 3 }, { k: 'voice', id: nextOf(store, PIECES), need: 3 }, { k: 'ear', id: 'which', need: 6 }] };
  }
  const fits = (plan, now) => !!plan && plan.day === dayKey(now) && Array.isArray(plan.steps) && plan.steps.length > 0 && Array.isArray(plan.skip);
  const count = (store, plan, i) => { const s = plan.steps[i]; return Math.min(s.need, (s.k === 'ear' ? store.ear.filter((x) => x.g === s.id && x.at >= plan.since) : store.log.filter((l) => l.id === s.id && l.at >= plan.since)).length); };
  const done = (store, plan, i) => count(store, plan, i) >= plan.steps[i].need;
  // The next part still to do, after the one given and then from the top. Skipped parts come back last. -1 when nothing is left.
  function next(store, plan, after = -1) {
    const n = plan.steps.length, order = Array.from({ length: n }, (_, i) => (after + 1 + i) % n), left = order.filter((i) => !done(store, plan, i));
    const fresh = left.filter((i) => !plan.skip.includes(i)); return fresh.length ? fresh[0] : -1;
  }
  function finished(store, plan) { return plan.steps.every((_, i) => done(store, plan, i) || plan.skip.includes(i)) && plan.steps.some((_, i) => done(store, plan, i)); }

  // Seven days up to now, and the seven before, so he can see whether it is going up.
  function week(store, now) {
    const DAY = 864e5, part = (from, to) => {
      const v = voice(store).filter((l) => l.at > from && l.at <= to), e = store.ear.filter((x) => x.at > from && x.at <= to);
      return { days: new Set([...v, ...e].map((x) => dayKey(x.at))).size, voice: v.length, right: v.filter((l) => l.passed).length, ear: e.length, heard: e.filter((x) => x.ok).length };
    };
    return { now: part(now - 7 * DAY, now), before: part(now - 14 * DAY, now - 7 * DAY) };
  }
  function streak(store, now) { // days in a row with any practice, today or yesterday included
    const days = new Set([...voice(store), ...store.ear].map((x) => dayKey(x.at))); const d = new Date(now); d.setHours(12, 0, 0, 0);
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); let n = 0; while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n;
  }
  const api = { PATH, WARM, PIECES, dayKey, learned, nextOf, make, fits, count, done, next, finished, week, streak };
  if (typeof module !== 'undefined') module.exports = api; else root.Plan = api;
})(this);
