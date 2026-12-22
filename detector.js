// Pitch and voice detector. McLeod pitch method (normalised square difference).
// detect(buffer, sampleRate) -> { hz, clear, rms }. hz is 0 when no steady voice is heard.
(function (root) {
  const MIN_HZ = 65, MAX_HZ = 700, MIN_RMS = 0.0002, MIN_CLEAR = 0.42; // both low on purpose: phones are quiet and voices can be raspy
  const WINDOW = 3072;                       // samples per reading; longer steadies a rough voice

  // Soften the hiss of a rough voice and halve the work.
  function halve(x) {
    const y = new Float32Array((x.length >> 1) - 2);
    for (let i = 0; i < y.length; i++) { const k = 2 * i + 2; y[i] = (x[k - 2] + 4 * x[k - 1] + 6 * x[k] + 4 * x[k + 1] + x[k + 2]) / 16; }
    // Two more gentle passes: the pitch lives below about 2000 Hz, the rasp and breath mostly above it.
    for (let pass = 0; pass < 2; pass++) { let a = y[0], b = y[1]; for (let i = 2; i < y.length - 2; i++) { const c = y[i]; y[i] = (a + 4 * b + 6 * c + 4 * y[i + 1] + y[i + 2]) / 16; a = b; b = c; } }
    return y;
  }

  function detect(input, rate) {
    const buf = rate >= 32000 ? halve(input) : input, sr = rate >= 32000 ? rate / 2 : rate, n = buf.length;
    let sum = 0, mean = 0;
    for (let i = 0; i < n; i++) mean += buf[i];
    mean /= n;
    for (let i = 0; i < n; i++) { const v = buf[i] - mean; sum += v * v; }
    const rms = Math.sqrt(sum / n);
    if (rms < MIN_RMS) return { hz: 0, clear: 0, rms };

    const maxLag = Math.min(Math.floor(sr / MIN_HZ), n >> 1), minLag = Math.floor(sr / MAX_HZ);
    const w = n - maxLag, nsdf = new Float32Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) {
      let ac = 0, m = 0;
      for (let i = 0; i < w; i++) {
        const a = buf[i] - mean, b = buf[i + lag] - mean;
        ac += a * b; m += a * a + b * b;
      }
      nsdf[lag] = m ? 2 * ac / m : 0;
    }
    // Highest peak in each positive region, after the first dip below zero.
    const peaks = [];
    let lag = 1;
    while (lag < maxLag && nsdf[lag] > 0) lag++;
    while (lag < maxLag) {
      while (lag < maxLag && nsdf[lag] <= 0) lag++;
      let best = -1;
      while (lag < maxLag && nsdf[lag] > 0) {
        if (lag >= minLag && nsdf[lag] >= nsdf[lag - 1] && nsdf[lag] >= nsdf[lag + 1] && (best < 0 || nsdf[lag] > nsdf[best])) best = lag;
        lag++;
      }
      if (best > 0) peaks.push(best);
    }
    if (!peaks.length) return { hz: 0, clear: 0, rms };
    let top = 0;
    for (const p of peaks) top = Math.max(top, nsdf[p]);
    const fine = (p) => {
      const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1], den = a - 2 * b + c, shift = den ? 0.5 * (a - c) / den : 0;
      return { hz: sr / (p + shift), s: Math.min(1, b - 0.25 * (a - c) * shift) };
    };
    const first = fine(peaks.find((q) => nsdf[q] >= top * 0.9));
    if (first.s < MIN_CLEAR) return { hz: 0, clear: first.s, rms };
    return { hz: first.hz, clear: first.s, rms, options: peaks.filter((q) => nsdf[q] >= top * 0.6).map(fine) };
  }

  // The quiet level of the last eight seconds: what the room sounds like when nobody is reciting.
  function roomLevel(share) {
    const kept = []; let at = 0, value = 0;
    return (v, now) => {
      if (!kept.length || now - kept[kept.length - 1][0] > 60) kept.push([now, v]); else kept[kept.length - 1][1] = Math.min(kept[kept.length - 1][1], v);
      while (kept.length && now - kept[0][0] > 8000) kept.shift();
      if (now - at > 200 || !value) { at = now; const l = kept.map((k) => k[1]).sort((a, b) => a - b); value = l[Math.floor(l.length * share)]; }
      return value;
    };
  }

  // Decides whether a sound is the learner or the room (a fan, traffic, a hum). usual: how loud this voice normally is, if known.
  function gate(usual) {
    const room = roomLevel(0.15); let peak = (usual || 0) * 0.8, before = 0;
    return (rms, now) => {
      const quiet = room(rms, now); peak = Math.max(rms, peak * Math.pow(0.5, Math.max(0, now - (before || now)) / 25000)); before = now;
      return rms > Math.max(MIN_RMS, peak * 0.05, Math.min(quiet * 2.8, peak * 0.3));
    };
  }

  // Gate and tracker together: this is what the page listens with.
  function listener(usual) {
    const open = gate(usual), follow = tracker();
    return { push: (r, now) => follow.push(open(r.rms, now) ? r : { hz: 0, clear: 0, rms: r.rms }, now) };
  }

  // Air sounds (faa, seen, sheen) carry no pitch, but they hiss. Hiss is measured on the raw sound,
  // because the pitch filter removes it.
  function airMeter() {
    const room = roomLevel(0.3);
    return (buf, now) => {
      let e = 0; for (let i = 1; i < buf.length; i++) { const d = buf[i] - buf[i - 1]; e += d * d; }
      const h = Math.sqrt(e / buf.length); return h > Math.max(1e-5, room(h, now) * 3.2);
    };
  }

  const cents = (hz, home) => 1200 * Math.log2(hz / home);
  const median = (xs) => { const s = [...xs].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

  // Follows one voice through time. A single reading can slip to the octave above or below
  // while the voice moves, so a sudden jump is held back until it has lasted long enough to be real.
  // push() returns the readings to draw: usually one, none while a jump is in doubt, several once it is confirmed.
  function tracker() {
    let last = 0, lastAt = 0, pend = [], doubt = 0;
    const gap = (a, b) => Math.abs(cents(a, b));
    const reach = (ms) => Math.min(400, 60 + 6 * ms);       // how far a voice can move in that time
    return {
      push(r, now) {
        if (last && now - lastAt > 250) { last = 0; doubt = 0; }
        if (!r.hz) { if (pend.length && now - pend[pend.length - 1].at > 60) pend = []; return []; }
        let hz = r.hz;
        const waiting = pend[pend.length - 1];
        if (!last && waiting) hz = r.options.reduce((x, o) => gap(o.hz, waiting.hz) < gap(x.hz, waiting.hz) ? o : x).hz; // a rough start can flip between octaves
        if (last && gap(hz, last) > reach(now - lastAt)) {
          // Prefer a reading that carries on from where the voice was, unless the jump keeps insisting.
          if (!doubt) doubt = now;
          const near = r.options.reduce((x, o) => gap(o.hz, last) < gap(x.hz, last) ? o : x);
          if (now - doubt < 180 && gap(near.hz, last) <= reach(now - lastAt)) hz = near.hz;
        } else doubt = 0;
        const f = { at: now, hz, clear: r.clear, rms: r.rms };
        if (last && gap(hz, last) <= reach(now - lastAt)) { last = hz; lastAt = now; pend = []; return [f]; }
        const prev = pend[pend.length - 1];
        if (prev && gap(hz, prev.hz) <= reach(now - prev.at)) pend.push(f); else pend = [f];
        const jump = last ? gap(hz, last) : 0, octave = [1200, 1902, 2400].some((o) => Math.abs(jump - o) < 120);
        if (pend.length < 4 || now - pend[0].at < (octave ? 150 : 60)) return [];
        const out = pend; pend = []; doubt = 0; last = hz; lastAt = now; return out;
      }
    };
  }

  const api = { detect, cents, median, tracker, listener, airMeter, WINDOW };
  if (typeof module !== 'undefined') module.exports = api; else root.Detector = api;
})(this);
