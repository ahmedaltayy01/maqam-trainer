// Compares the shape of an attempt with the shape of the model. Pure functions, no page code.
// What matters: does the voice move the right way, by roughly the right amount. Any starting height and any pace are fine.
(function (root) {
  const GLIDE = 0.28;        // seconds between steps in the lessons we build
  const LINE_STEP = 0.04;    // seconds between points of a line measured from a reciter
  const RANGE = 90;          // how far from the model still counts as matching; the blue band is drawn this wide
  const SHAKE = 16;          // spread of a held sound above which it is worth a gentle word
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

  // A soft average over time, so a line looks like a voice and not like a seismograph.
  function soften(pts, width) { // pts: [{ t, c }]
    let a = 0; return pts.map((p) => { while (pts[a].t < p.t - 2.5 * width) a++; let s = 0, w = 0; for (let i = a; i < pts.length && pts[i].t <= p.t + 2.5 * width; i++) { const k = Math.exp(-(((pts[i].t - p.t) / width) ** 2) / 2); s += k * pts[i].c; w += k; } return { ...p, c: s / w }; });
  }

  // A reciter's measured line still holds the small dips of consonants and the drop where the clip is cut. Smooth them away once.
  const cache = new Map();
  function guide(lesson) {
    if (cache.has(lesson.id)) return cache.get(lesson.id);
    const raw = lesson.line.slice(), n = raw.length, steady = med(raw.slice(n - 12, n - 4));
    for (let i = n - 4; i < n; i++) if (Math.abs(raw[i] - steady) > 45) raw[i] = steady;
    const flat = raw.map((_, i) => med(raw.slice(Math.max(0, i - 2), i + 3)));
    const line = soften(flat.map((c, i) => ({ t: i * LINE_STEP, c })), 0.045).map((p) => p.c); cache.set(lesson.id, line); return line;
  }

  // The held levels of a lesson, in order. Neighbours that are nearly the same height count as one.
  function holds(lesson) {
    if (lesson.steps) { let t = 0; return lesson.steps.map((s) => { const h = { from: t, to: t + s.d, c: s.c, name: s.name }; t = h.to + GLIDE; return h; }); }
    return merge(lesson.holds);
  }
  function merge(list) {
    const out = [];
    for (const h of list) {
      const p = out[out.length - 1], d = h.to - h.from;
      if (p && Math.abs(p.c - h.c) < 60) { const q = p.to - p.from; p.c = (p.c * q + h.c * d) / (q + d); p.to = h.to; if (d > q) { p.word = h.word; p.name = h.name; } } else out.push({ ...h });
    }
    const keep = out.filter((h) => h.to - h.from >= 0.26); // shorter ones are ornaments, too quick to ask of a learner
    return keep.length < out.length ? merge(keep) : keep;
  }
  const duration = (lesson) => { if (lesson.line) return (lesson.line.length - 1) * LINE_STEP; const l = holds(lesson); return l[l.length - 1].to; };
  function heightAt(lesson, t) {
    if (lesson.line) { const g = guide(lesson), x = Math.max(0, Math.min(g.length - 1.001, t / LINE_STEP)), k = Math.floor(x); return g[k] + (g[k + 1] - g[k]) * (x - k); }
    const l = holds(lesson);
    for (let i = 0; i < l.length; i++) {
      if (t <= l[i].to) return l[i].c;
      const nx = l[i + 1]; if (nx && t < nx.from) { const x = (t - l[i].to) / GLIDE; return l[i].c + (nx.c - l[i].c) * x * x * (3 - 2 * x); }
    }
    return l[l.length - 1].c;
  }
  // The lowest and highest the model goes around a moment: used for live cues, so being a little early or late is never wrong.
  function around(lesson, t, w = 0.4) { let lo = Infinity, hi = -Infinity; for (let u = t - w; u <= t + w; u += 0.05) { const c = heightAt(lesson, Math.max(0, u)); lo = Math.min(lo, c); hi = Math.max(hi, c); } return { lo, hi }; }

  // Drops the scoop into the first note and the fall as the breath stops, then softens. Letters without pitch are bridged.
  function tidy(raw) {
    let f = raw.slice(); if (f.length < 12) return [];
    const dur = f[f.length - 1].t - f[0].t, loud = Math.max(...f.map((x) => x.rms));
    const settle = (list) => { const t0 = list[0].t, goal = med(list.filter((x) => Math.abs(x.t - t0) > 0.12 && Math.abs(x.t - t0) < 0.4).map((x) => x.c)); let k = 0; while (k < list.length && Math.abs(list[k].t - t0) < 0.22 && Math.abs(list[k].c - goal) > 70) k++; return list.slice(k); };
    if (dur > 0.9) { f = settle(f); f = settle(f.slice().reverse()).reverse(); while (f.length > 20 && f[f.length - 1].rms < loud * 0.04) f.pop(); }
    f = f.map((x, i) => ({ ...x, c: med(f.slice(Math.max(0, i - 3), i + 4).map((y) => y.c)) }));
    const t0 = f[0].t; return soften(f.map((x) => ({ ...x, t: x.t - t0 })), 0.035);
  }

  // Time warping: pairs each moment of the voice with the matching moment of the model, so pace does not matter.
  function align(user, ref) {
    const n = user.length, m = ref.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)); D[0][0] = 0;
    const cost = (i, j) => Math.min(350, Math.abs(user[i] - ref[j])) + 45 * Math.abs(i / n - j / m);
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = cost(i - 1, j - 1) + Math.min(D[i - 1][j - 1], D[i - 1][j] + 4, D[i][j - 1] + 4);
    const pairs = [];
    for (let i = n, j = m; i > 0 && j > 0;) { pairs.push([i - 1, j - 1]); const a = D[i - 1][j - 1], b = D[i - 1][j], c = D[i][j - 1]; if (a <= b && a <= c) { i--; j--; } else if (b <= c) i--; else j--; }
    return { pairs: pairs.reverse(), cost: D[n][m] / (n + m) };
  }

  function spread(fr) { // around a straight line, so a slow drift is not mistaken for shaking
    const n = fr.length; if (n < 8) return 0;
    const mt = mean(fr.map((f) => f.t)), mc = mean(fr.map((f) => f.c)); let a = 0, b = 0; for (const f of fr) { a += (f.t - mt) * (f.c - mc); b += (f.t - mt) ** 2; }
    const k = b ? a / b : 0; return Math.sqrt(mean(fr.map((f) => (f.c - mc - k * (f.t - mt)) ** 2)));
  }

  // Is a move close enough? The right way, and between about half and one and a half times the size.
  function judge(want, got) {
    const size = Math.sign(want) * got, full = Math.abs(want), near = Math.abs(got - want);
    if (size < Math.min(30, full * 0.35)) return { ok: false, how: size < -40 ? 'wrong way' : 'no move', mark: Math.max(0, size / full) * 0.4 };
    if (near <= 60 || (size >= full * 0.6 && size <= full * 1.6)) return { ok: true, how: near <= 45 ? 'close' : 'in range', mark: near <= 45 ? 1 : 0.88 };
    return { ok: false, how: size < full ? 'too small' : 'too big', mark: size < full ? 0.35 + 0.5 * size / full : Math.max(0.35, 0.85 - (size / full - 1.6) * 0.4) };
  }

  // raw: [{ t, c, clear, rms }], voiced moments only, c in cents above home. me: what is normal for this voice.
  function review(raw, lesson, me = {}) {
    const total = duration(lesson), f = tidy(raw);
    if (f.length < 15 || f[f.length - 1].t < 0.5) return { ok: false, head: 'I could not hear enough', body: 'Come a little closer to the microphone and try again with a full voice.', score: 0 };
    const last = f[f.length - 1].t, N = 140, at = (t) => { let k = at.k || 0; while (k < f.length - 1 && f[k + 1].t <= t) k++; at.k = k; const a = f[k], b = f[Math.min(k + 1, f.length - 1)], x = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0; return a.c + (b.c - a.c) * x; };
    const uT = Array.from({ length: N }, (_, i) => last * i / (N - 1)), u = uT.map(at), rT = Array.from({ length: N }, (_, j) => total * j / (N - 1)), r = rT.map((t) => heightAt(lesson, t));
    // Any starting height is fine: slide the voice up or down until it fits best. Moves sung a bit small or large are
    // stretched only to find which part is which; their size is still judged as sung.
    const mu = med(u), mr = med(r); let best = null, how = { k: 1, d: 0 };
    for (const k of [1, 0.75, 1.3, 1.6]) for (let d = -360; d <= 360; d += 40) { const a = align(u.map((c) => (c - mu) * k + mr - d), r), v = a.cost + 6 * Math.abs(Math.log2(k)); if (!best || v < best.v) { best = { ...a, v }; how = { k, d }; } }
    const fit1 = u.map((c) => (c - mu) * how.k + mr - how.d), nudge = Math.max(-40, Math.min(40, med(best.pairs.map(([i, j]) => fit1[i] - r[j]))));
    best = align(fit1.map((c) => c - nudge), r);
    const shift = med(best.pairs.map(([i, j]) => u[i] - r[j]));

    // Where each moment of the voice belongs on the model's clock.
    const sum = new Float64Array(N), cnt = new Float64Array(N); best.pairs.forEach(([i, j]) => { sum[i] += rT[j]; cnt[i]++; });
    let clock = Array.from(sum, (s, i) => s / cnt[i]); clock = clock.map((_, i) => mean(clock.slice(Math.max(0, i - 4), i + 5)));
    const place = (t) => { const x = Math.min(N - 1.001, t / last * (N - 1)), k = Math.floor(x); return clock[k] + (clock[k + 1] - clock[k]) * (x - k); };
    const hs = holds(lesson).map((h) => {
      const own = best.pairs.filter(([, j]) => rT[j] >= h.from && rT[j] <= h.to).map(([i]) => uT[i]), a = Math.min(...own), b = Math.max(...own), all = f.filter((p) => p.t >= a && p.t <= b);
      // the level is taken where the voice settled, not where it was still sliding
      let fr = [], calm = Infinity; const n = Math.max(6, Math.round(all.length * 0.55));
      for (let i = 0; i + n <= all.length; i += 2) { const q = all.slice(i, i + n), lo = Math.min(...q.map((p) => p.c)), v = Math.max(...q.map((p) => p.c)) - lo; if (v < calm - 3) { calm = v; fr = q; } }
      if (fr.length < 3) fr = f.filter((p) => p.t >= a - 0.03 && p.t <= b + 0.03); if (!fr.length) fr = [f[f.length - 1]];
      return { ...h, a, b, got: med(fr.map((p) => p.c)) - shift, fr };
    });
    const moves = hs.slice(1).map((h, i) => { const p = hs[i], want = h.c - p.c; return { from: p, to: h, want, got: h.got - p.got, ...judge(want, h.got - p.got) }; });

    // Green follows the judgement: a stretch is good if the move into it was good. Small ornaments in recitation only need to be near.
    const line = f.map((p) => {
      const t = place(p.t), c = p.c - shift, m = around(lesson, t, 0.12), near = c >= m.lo - RANGE && c <= m.hi + RANGE; let k = 0; while (k < hs.length - 1 && t > hs[k].to + 0.02) k++;
      const mv = moves[k - 1]; return { t, c, own: p.t, good: !mv || mv.ok || (!!lesson.line && Math.abs(mv.want) < 150 && near) };
    });

    const model = (h) => { const own = []; for (let t = h.from; t <= h.to; t += 0.02) own.push({ t, c: heightAt(lesson, t) }); return spread(own); };
    const shakes = hs.filter((h) => h.b - h.a > 0.6).map((h) => ({ h, v: Math.sqrt(Math.max(0, spread(f.filter((p) => p.t >= h.a + (h.b - h.a) * 0.22 && p.t <= h.b - (h.b - h.a) * 0.22)) ** 2 - model(h) ** 2)) })).sort((a, b) => b.v - a.v), shaky = shakes[0] || { v: 0 };
    const least = lesson.line ? SHAKE + 8 : SHAKE, limit = Math.max(least, Math.min(35, (me.shake || 0) * 1.15)), clear = med(hs.flatMap((h) => h.fr.map((p) => p.clear)));
    const w = moves.map((m) => Math.min(300, Math.abs(m.want)) + 60), shape = moves.length ? moves.reduce((s, m, i) => s + w[i] * m.mark, 0) / w.reduce((a, b) => a + b, 0) : 1;
    const steady = Math.max(0, Math.min(1, 1 - (shaky.v - 12) / 50)), fit = line.filter((p) => { const m = around(lesson, p.t, 0.12); return p.c >= m.lo - RANGE && p.c <= m.hi + RANGE; }).length / line.length;
    const score = Math.round(100 * (moves.length ? 0.7 * shape + 0.2 * fit + 0.1 * steady : 0.35 + 0.65 * steady));

    // One thing to work on: the biggest move that did not come out. In recited words the small ornaments never fail an attempt.
    const must = moves.filter((m) => !m.ok && (!lesson.line || Math.abs(m.want) >= 150)).sort((a, b) => Math.abs(b.want) * (1 - b.mark) - Math.abs(a.want) * (1 - a.mark)), miss = must[0];
    const word = (h) => lesson.words && h.word !== undefined ? lesson.words[h.word][0] : '', on = (h) => word(h) ? 'on ' + word(h) : 'at ' + h.name, to = (h) => word(h) || h.name;
    let head, body, mark = null;
    if (miss) {
      const up = miss.want > 0; mark = { a: miss.from.to - 0.05, b: Math.max(miss.to.to, miss.from.to + 0.4) };
      if (miss.how === 'wrong way' || miss.how === 'no move') { head = up ? 'The voice should rise here' : 'The voice should fall here'; body = 'Listen again to ' + to(miss.to) + '. ' + (miss.how === 'no move' ? 'Yours stayed almost level. ' : 'Yours went the other way. ') + (up ? 'Let it climb, like asking a question.' : 'Let it come down, like finishing a sentence.'); }
      else if (miss.how === 'too small') { head = up ? 'Right direction, go further up' : 'Right direction, come further down'; body = 'You moved the right way ' + on(miss.to) + ', but only part of it. ' + (up ? 'Push the sound further up without getting louder.' : 'Let it drop all the way before you hold it.'); }
      else { head = up ? 'Right direction, a bit too far up' : 'Right direction, a bit too far down'; body = 'You moved the right way ' + on(miss.to) + ', then went past it. Slide more slowly and stop when it matches.'; }
    } else if (!moves.length) {
      head = shaky.v <= 12 ? 'Very steady' : shaky.v <= limit ? 'Good, steady hold' : 'Keep it level'; body = shaky.v <= limit ? 'That is the control you need for every long vowel.' : 'The line wobbled. Take a lower breath, use less volume, and let the air run evenly.';
    } else {
      const close = moves.every((m) => m.how === 'close'), all = moves.every((m) => m.ok); head = close ? 'Excellent, that matches' : 'Good, the movement is right';
      body = shaky.v > limit ? (all ? 'Every move' : 'The main moves') + ' went the right way. Next, hold the long sounds a little steadier.' : last < total * 0.6 ? (all ? 'Every move' : 'The main moves') + ' went the right way. Next, stretch the long vowels a little more.' : close ? 'Try it with the line hidden, so your ear does the work.' : 'It does not need to be exact. Repeat it a few times and it will tighten up by itself.';
    }
    const right = moves.filter((m) => m.ok).length, off = shift - 1200 * Math.round(shift / 1200);
    const facts = {}; if (moves.length) facts.moves = right + ' of ' + moves.length + ' right';
    facts.steady = shaky.v <= 12 ? 'Very steady' : shaky.v <= limit ? 'Steady' : 'A little shaky';
    if (!lesson.line) facts.start = Math.abs(off) <= 70 ? 'Same as the guide' : (off > 0 ? 'Higher' : 'Lower') + ' than the guide, which is fine';
    facts.pace = last > total * 1.25 ? 'Slower than the guide, which is fine' : last < total * 0.7 ? 'Quicker than the guide' : 'Like the guide';
    return { ok: true, passed: !miss, head, body, mark, facts, score, shift: Math.round(shift), line, moves: moves.map((m) => ({ want: Math.round(m.want), got: Math.round(m.got), how: m.how })), shake: Math.round(shaky.v), clear: +clear.toFixed(3), seconds: +last.toFixed(1) };
  }

  // What is normal for this voice, from the last tries. Needs six before it says anything.
  function normal(log) { const l = log.slice(-30); return l.length < 6 ? {} : { shake: med(l.map((x) => x.shake)) }; }

  const api = { normal, holds, duration, heightAt, around, tidy, soften, review, RANGE };
  if (typeof module !== 'undefined') module.exports = api; else root.Coach = api;
})(this);
