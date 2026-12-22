// Turns a recorded attempt into one clear correction. Pure functions, no page code.
(function (root) {
  const GLIDE = 0.28;          // seconds between steps in the model
  const PHRASE_TOLERANCE = 55; // recited words move more than a held aah
  const TOLERANCE = 40;        // how far off still counts as on it; the blue band is drawn this wide
  const SHAKE_LIMIT = 19;      // spread of a held sound, above this we call it shaking
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

  const LINE_STEP = 0.04;      // seconds between points of a measured line
  // A lesson has either steps (built by us) or line + holds (measured from a reciter).
  function timeline(lesson) {
    if (lesson.line) return lesson.holds.map((h, i) => ({ ...h, i, d: h.to - h.from }));
    let t = 0;
    return lesson.steps.map((s, i) => { const seg = { ...s, i, from: t, to: t + s.d }; t = seg.to + GLIDE; return seg; });
  }
  const duration = (lesson) => { if (lesson.line) return (lesson.line.length - 1) * LINE_STEP; const l = timeline(lesson); return l[l.length - 1].to; };

  function heightAt(lesson, t) {
    if (lesson.line) { const x = Math.max(0, Math.min(lesson.line.length - 1.001, t / LINE_STEP)), k = Math.floor(x); return lesson.line[k] + (lesson.line[k + 1] - lesson.line[k]) * (x - k); }
    const line = timeline(lesson);
    for (let i = 0; i < line.length; i++) {
      if (t <= line[i].to) return line[i].c;
      const nx = line[i + 1];
      if (nx && t < nx.from) { const x = (t - line[i].to) / GLIDE; return line[i].c + (nx.c - line[i].c) * x * x * (3 - 2 * x); }
    }
    return line[line.length - 1].c;
  }

  // Remove single frame jumps (a detector slip) with a running median of five.
  function smooth(frames) {
    return frames.map((f, i) => ({ ...f, c: med(frames.slice(Math.max(0, i - 2), i + 3).map((g) => g.c)) }));
  }

  // Time warping: pairs each moment of the voice with the matching moment of the model,
  // so going slower or faster than the model is not marked as a wrong height.
  function align(user, ref) {
    const n = user.length, m = ref.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
    D[0][0] = 0;
    const cost = (i, j) => Math.min(300, Math.abs(user[i] - ref[j])) + 60 * Math.abs(i / n - j / m);
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = cost(i - 1, j - 1) + Math.min(D[i - 1][j - 1], D[i - 1][j] + 2, D[i][j - 1] + 2);
    const pairs = [];
    for (let i = n, j = m; i > 0 && j > 0;) {
      pairs.push([i - 1, j - 1]);
      const a = D[i - 1][j - 1], b = D[i - 1][j], c = D[i][j - 1];
      if (a <= b && a <= c) { i--; j--; } else if (b <= c) i--; else j--;
    }
    return pairs.reverse();
  }

  function spread(fr) {
    // Spread around a straight line, so a slow drift is not mistaken for shaking.
    const n = fr.length; if (n < 8) return 0;
    let mt = 0, mc = 0; for (const f of fr) { mt += f.t; mc += f.c; } mt /= n; mc /= n;
    let a = 0, b = 0; for (const f of fr) { a += (f.t - mt) * (f.c - mc); b += (f.t - mt) ** 2; }
    const k = b ? a / b : 0;
    return Math.sqrt(fr.reduce((s, f) => s + (f.c - mc - k * (f.t - mt)) ** 2, 0) / n);
  }

  // frames: [{ t, c, clear, rms }] voiced frames only, t from the first sound.
  // me: what is normal for this voice, learned from earlier tries: { shake, clear }. Empty until there are enough.
  function review(raw, lesson, me = {}) {
    const total = duration(lesson), phrase = !!lesson.line, tol = phrase ? PHRASE_TOLERANCE : TOLERANCE;
    if (raw.length < 20 || raw[raw.length - 1].t < 0.6) return { ok: false, head: 'I could not hear enough', body: 'Move a little closer to the microphone and give one steady aah.', score: 0 };
    const least = lesson.line ? SHAKE_LIMIT + 9 : SHAKE_LIMIT, limit = me.shake ? Math.max(least, Math.min(34, me.shake * 0.95)) : least; // words shake a held sound more than aah does
    let frames = smooth(raw); const N = 120, last = frames[frames.length - 1].t;
    const pick = []; let k = 0;
    for (let i = 0; i < N; i++) { const t = last * i / (N - 1); while (k < frames.length - 1 && frames[k].t < t) k++; pick.push(frames[k]); }
    const refT = Array.from({ length: N }, (_, j) => total * j / (N - 1));
    const model = refT.map((t) => heightAt(lesson, t));
    // With a reciter, any comfortable starting height is fine: find the shift that fits best and judge the shape.
    let shift = 0;
    if (phrase) {
      const u = pick.map((f) => f.c), gap = med(u) - med(model); let best = Infinity;
      for (let d = -300; d <= 300; d += 25) { const v = u.map((c) => c - gap - d), cost = align(v, model).reduce((s, [i, j]) => s + Math.min(300, Math.abs(v[i] - model[j])), 0) / N; if (cost < best) { best = cost; shift = gap + d; } }
    }
    const pairs = align(pick.map((f) => f.c - shift), model);
    if (phrase) { shift += med(pairs.map(([i, j]) => pick[i].c - shift - model[j])); frames = frames.map((f) => ({ ...f, c: f.c - shift })); }


    // The reciter's own ornament on a held sound is part of the melody, so only movement beyond his counts as shaking.
    const beyond = (mine, h) => { const own = []; for (let t = h.from; t <= h.to; t += 0.02) own.push({ t, c: heightAt(lesson, t) }); return Math.sqrt(Math.max(0, mine ** 2 - spread(own) ** 2)); };
    const segs = timeline(lesson).map((s) => {
      const idx = pairs.filter(([, j]) => refT[j] >= s.from && refT[j] <= s.to).map(([i]) => pick[i].t);
      const a = Math.min(...idx), b = Math.max(...idx), pad = (b - a) * 0.2;
      const fr = frames.filter((f) => f.t >= a + pad && f.t <= b - pad * 0.5);
      return { ...s, a, b, held: b - a, err: med((fr.length ? fr : frames.filter((f) => f.t >= a && f.t <= b)).map((f) => f.c)) - s.c, shake: phrase ? (b - a < 0.6 ? 0 : beyond(spread(fr), s)) : spread(fr) };
    });
    const worst = segs.reduce((x, s) => Math.abs(s.err) > Math.abs(x.err) ? s : x);
    const shaky = segs.reduce((x, s) => s.shake > x.shake ? s : x);
    const end = segs[segs.length - 1];
    const loud = frames.map((f) => 20 * Math.log10(f.rms)), ml = loud.reduce((a, b) => a + b, 0) / loud.length;
    const uneven = Math.sqrt(loud.reduce((s, x) => s + (x - ml) ** 2, 0) / loud.length);
    // Tone is judged on held vowels only: letters and the slides between pitches always look rough.
    const vowels = segs.flatMap((s) => frames.filter((f) => f.t >= s.a + (s.b - s.a) * 0.2 && f.t <= s.b - (s.b - s.a) * 0.2)), toned = vowels.length > 10 ? vowels : frames;
    const clear = med(toned.map((f) => f.clear));
    const near = segs.filter((s) => Math.abs(s.err) <= tol).length;
    const score = Math.round(100 * segs.reduce((s, x) => s + Math.max(0, 1 - Math.max(0, Math.abs(x.err) - 15) / 150), 0) / segs.length * (shaky.shake > limit ? 0.85 : 1));

    const facts = {
      height: near === segs.length ? 'On it' : (worst.err < 0 ? 'Low on ' : 'High on ') + worst.name,
      steady: shaky.shake < 10 ? 'Very steady' : shaky.shake <= limit ? 'Steady' : 'Shaking on ' + shaky.name,
      tone: me.clear ? (clear > me.clear + 0.015 ? 'Clearer than usual' : clear < me.clear - 0.03 ? 'Rougher than usual' : 'Normal for you') : clear > (phrase ? 0.77 : 0.9) ? 'Clear' : clear > (phrase ? 0.6 : 0.78) ? 'A little rough' : 'Rough or breathy',
      breath: last >= total * 0.75 ? 'Lasted' : 'Ran short',
      volume: uneven < 4 ? 'Even' : 'Uneven'
    };
    let head, body, mark = null;
    if (Math.abs(worst.err) > tol) {
      const low = worst.err < 0, i = worst.i, much = Math.abs(worst.err) > 120 ? 'a lot ' : 'a little ';
      mark = { a: worst.a, b: worst.b, text: low ? 'Too low' : 'Too high' };
      if (worst.name === 'the leap' && low) { head = 'Make the leap wider'; body = 'Your jump stopped ' + much + 'short. Hum the small step, then throw the sound further up without getting louder.'; }
      else if (worst.name === 'the small step' && !low) { head = 'Make the first step smaller'; body = 'You climbed ' + much + 'too far. Stay so close to home that it almost feels like you did not move.'; }
      else if (worst.name === 'home') { head = i === 0 ? 'Find home before you move' : 'Land back on home'; body = low ? 'You were ' + much + 'under it. Listen to home once more, hum it, then open to aah.' : 'You were ' + much + 'above it. Relax the throat and let the sound settle down.'; }
      else if (worst.name === 'the leap' && !low) { head = 'The leap went too far'; body = 'You jumped ' + much + 'past it. Land it more gently and stop as soon as it matches.'; }
      else { head = low ? 'Reach a little higher' : 'Come down a little'; body = 'On ' + worst.name + ' you were ' + (much === 'a lot ' ? 'well ' : 'a little ') + (low ? 'under it. Think of the sound going forward and up, and keep the same volume.' : 'over it. Slide more slowly and stop as soon as it matches.'); }
    } else if (shaky.shake > limit) {
      head = 'Right height, now steady it'; mark = { a: shaky.a, b: shaky.b, text: 'Shaking' };
      body = 'Your voice shook on ' + shaky.name + '. Take a lower breath, use less volume, and let the air run evenly.';
    } else if (last < total * 0.75) {
      head = 'Right height, now make it last'; body = 'The sound stopped early. Breathe in slowly first and start more quietly, so the air reaches the end.';
    } else if (uneven >= 4) {
      head = 'Good height and steady'; body = 'Your volume moved around. Keep it as quiet at the top as it was at home.';
    } else { head = 'That was right'; body = 'You matched every step and held it steady. Now hide the line and let your ear do the work.'; }
    if (phrase && mark && lesson.words) { const w = (Math.abs(worst.err) > tol ? worst : shaky).word; body = 'Listen again to ' + lesson.words[w][0] + '. ' + body; }
    return { ok: true, shift: Math.round(shift), head, body, mark, facts, score, shake: Math.round(shaky.shake), clear: +clear.toFixed(3), errs: segs.map((s) => Math.round(s.err)), seconds: +last.toFixed(1) };
  }

  // What is normal for this voice, from the last tries. Needs six before it says anything.
  function normal(log) {
    const l = log.slice(-30); if (l.length < 6) return {};
    return { shake: med(l.map((x) => x.shake)), clear: med(l.map((x) => x.clear)) };
  }

  const api = { normal, PHRASE_TOLERANCE, timeline, duration, heightAt, review, TOLERANCE };
  if (typeof module !== 'undefined') module.exports = api; else root.Coach = api;
})(this);
