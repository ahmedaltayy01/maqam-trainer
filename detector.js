// Pitch and voice detector. McLeod pitch method (normalised square difference).
// detect(buffer, sampleRate) -> { hz, clear, rms }. hz is 0 when no steady voice is heard.
(function (root) {
  const MIN_HZ = 65, MAX_HZ = 700, MIN_RMS = 0.0002, MIN_CLEAR = 0.42; // both low on purpose: phones are quiet and voices can be raspy
  const SECONDS = 0.064, WINDOW = 3072;     // length of one reading (WINDOW: the same at 48000 a second); longer steadies a rough voice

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
    const options = peaks.filter((q) => nsdf[q] >= Math.max(0.3, top * 0.55)).map(fine).sort((a, b) => b.s - a.s).slice(0, 7);
    return { hz: first.s < MIN_CLEAR ? 0 : first.hz, clear: first.s, rms, options };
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

  // Follows one voice through time. Every reading offers a few possible pitches; this keeps the whole path that
  // makes most sense (strong readings, few leaps), the way speech scientists do it, so one bad reading cannot make the line jump.
  // lag: how many readings to wait before drawing one. all(): the best path over everything heard, for judging an attempt.
  function follower(lag, keep) {
    const H = []; let best = 0;
    const back = (from, steps) => { let k = best, i = from; while (steps-- > 0 && i > 0) { k = H[i].bk[k]; i--; } return [i, k]; };
    const out = (i, k) => { const h = H[i], st = h.st[k]; return st.hz ? { at: h.at, hz: st.hz, clear: st.s, rms: h.rms } : null; };
    return {
      push(r, now, open) {
        const st = [{ hz: 0, e: open ? 0.4 : 0.95 }];
        if (open) for (const o of r.options || []) st.push({ hz: o.hz, s: o.s, e: o.s - 0.035 * Math.log2(700 / o.hz) });
        const prev = H[H.length - 1], sc = [], bk = [], ease = prev ? Math.max(1, (now - prev.at) / 16.7) : 1;
        st.forEach((b) => {
          let top = -Infinity, from = 0;
          if (prev) prev.st.forEach((a, i) => {
            const leap = a.hz && b.hz ? 0.9 * Math.max(0, Math.abs(Math.log2(b.hz / a.hz)) - 0.02) / ease : a.hz || b.hz ? 0.14 : 0;
            const v = prev.sc[i] - Math.min(leap, 1.3); if (v > top) { top = v; from = i; }
          }); else top = 0;
          sc.push(top + b.e); bk.push(from);
        });
        const m = Math.max(...sc); best = sc.indexOf(m);
        H.push({ at: now, rms: r.rms, st, sc: sc.map((v) => v - m), bk });
        if (keep && H.length > keep) H.shift();
        if (lag === Infinity || H.length <= lag) return [];
        const [i, k] = back(H.length - 1, lag), f = out(i, k); if (H.length > 40) H.shift();
        return f ? [f] : [];
      },
      all() {
        const line = []; let k = best; for (let i = H.length - 1; i >= 0; i--) { const f = out(i, k); if (f) line.push(f); k = H[i].bk[k]; }
        line.reverse(); // a sound shorter than 70 ms is a click, not a voice
        const runs = []; line.forEach((f) => { const q = runs[runs.length - 1]; if (q && f.at - q[q.length - 1].at < 70) q.push(f); else runs.push([f]); });
        return runs.filter((q) => q[q.length - 1].at - q[0].at > 70).flat();
      }
    };
  }

  // Gate and follower together: this is what the page listens with. record() starts keeping everything, take() returns the cleaned line.
  function listener(usual) {
    const open = gate(usual), live = follower(5), recent = follower(Infinity, 440); let kept = null;
    return {
      push(r, now) { const o = open(r.rms, now); if (kept) kept.push(r, now, o); recent.push(r, now, o); return live.push(r, now, o); },
      // The line as it is best understood now: a slip at the start of a sound is corrected as soon as the next readings arrive.
      line() { return (kept || recent).all(); },
      record() { kept = follower(Infinity); }, take() { const l = kept ? kept.all() : []; kept = null; return l; }
    };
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

  const api = { detect, cents, median, follower, listener, airMeter, WINDOW, SECONDS };
  if (typeof module !== 'undefined') module.exports = api; else root.Detector = api;
})(this);
