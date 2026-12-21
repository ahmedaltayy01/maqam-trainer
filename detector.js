// Pitch and voice detector. McLeod pitch method (normalised square difference).
// detect(buffer, sampleRate) -> { hz, clear, rms }. hz is 0 when no steady voice is heard.
(function (root) {
  const MIN_HZ = 65, MAX_HZ = 700, MIN_RMS = 0.0025, MIN_CLEAR = 0.55; // low on purpose, so a raspy voice is still followed

  // Soften the hiss of a rough voice and halve the work.
  function halve(x) {
    const y = new Float32Array((x.length >> 1) - 2);
    for (let i = 0; i < y.length; i++) { const k = 2 * i + 2; y[i] = (x[k - 2] + 4 * x[k - 1] + 6 * x[k] + 4 * x[k + 1] + x[k + 2]) / 16; }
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
    const p = peaks.find((q) => nsdf[q] >= top * 0.9);
    const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1], den = a - 2 * b + c;
    const shift = den ? 0.5 * (a - c) / den : 0;
    const clear = Math.min(1, b - 0.25 * (a - c) * shift);
    return { hz: clear >= MIN_CLEAR ? sr / (p + shift) : 0, clear, rms };
  }

  const cents = (hz, home) => 1200 * Math.log2(hz / home);
  const median = (xs) => { const s = [...xs].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

  const api = { detect, cents, median };
  if (typeof module !== 'undefined') module.exports = api; else root.Detector = api;
})(this);
