// Plays a stretch of a recitation straight from the site that publishes it. One player for the whole app.
// play() must be called inside a tap, or phones refuse to make a sound.
(function (root) {
  const a = new Audio(); a.preload = 'auto'; a.preservesPitch = a.webkitPreservesPitch = true;
  let job = null, src = '';
  const load = (url) => { if (src === url && !a.error) return; src = url; a.src = url; a.load(); };
  const stop = () => { job = null; a.pause(); };
  const until = (test, ms) => new Promise((ok) => { const from = performance.now(), look = () => test() ? ok(true) : performance.now() - from > ms ? ok(false) : setTimeout(look, 30); look(); });

  // Gives true once it is sounding, false if something else was started meanwhile. Throws if it could not be played.
  // Safari can hang for half a minute if a recording is paused and started again in one go, or if we wait for play() to
  // answer. So a recording that is already running is only moved, and we watch the clock instead of the answer.
  async function play(url, at, len, rate) {
    const mine = job = { at, len, ready: false, over: false }; let refused = null;
    const start = () => a.play().catch((e) => { if (job === mine && e && e.name !== 'AbortError') refused = e; });
    const gone = () => job !== mine || refused || a.error;
    const fail = () => { if (job !== mine) return false; const e = refused || new Error('no recitation'); stop(); throw e; };
    a.muted = true; load(url); if (a.paused || a.ended) start();
    // On a weak connection a recording can arrive broken or with no length. Fetch it again before giving up.
    for (let again = 0; ; again++) {
      const got = await until(() => gone() || a.readyState >= 1, 12000); if (job !== mine || refused) return fail();
      if (got && !a.error && a.duration > at) break;
      if (again === 2) return fail();
      a.src = url + '#' + (again + 1); a.load(); start(); await until(() => gone() || a.readyState < 1, 200);
    }
    a.playbackRate = rate || 1; a.volume = 1; a.currentTime = at;
    let asked = performance.now();
    const sounding = () => {
      if (gone()) return true; const t = a.currentTime; if (!a.seeking && !a.paused && t > at + 0.02 && t < at + 3) return true;
      if (performance.now() - asked > 1500 && a.readyState >= 2) { asked = performance.now(); if (a.paused) start(); else if (!a.seeking) a.currentTime = at + 0.001; } // a nudge for a player that is ready but stands still
      return false;
    };
    if (!(await until(sounding, 15000)) || gone()) return fail();
    a.muted = false; mine.ready = true; return true;
  }
  // Seconds into the stretch, or null while it is loading or stopped. Call it often: it also ends the stretch on time.
  function time() {
    if (!job || !job.ready) return null; if (job.over) return job.len;
    const t = a.currentTime - job.at; a.volume = Math.max(0, Math.min(1, (job.len - t) / 0.12));
    if (t >= job.len || a.ended) { a.pause(); job.over = true; return job.len; }
    return Math.max(0, t);
  }
  root.Reciter = { play, stop, time, load, over: () => !!(job && job.over), speed: (r) => { a.playbackRate = r; } };
})(this);
