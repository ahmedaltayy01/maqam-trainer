(function () {
  const $ = (id) => document.getElementById(id);
  const FREE = { id: 'free', mode: 'lab', title: 'See your voice', hint: 'Hum, slide or recite. The line follows you live.', steps: null };
  const ALL = [FREE, ...LESSONS], KEY = 'maqam-trainer-v1';
  let store = { home: 0, log: [], speak: false };
  try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  let room = 0.01, loud = 0, ctx, analyser, buf, stream, rec, lastUrl, busy = '', lesson = ALL[0], hidden = false;
  let track = Detector.tracker(), air = Detector.airMeter(), airs = [], view = { lo: -400, hi: 900 }, trail = [], attempt = null, result = null, playAt = -1, tick = null, voices = [];

  async function mic() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    if (stream && stream.getAudioTracks()[0].readyState === 'live') return;
    // Phone clean up filters bend pitch and volume, so ask for the raw microphone.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    analyser = ctx.createAnalyser(); analyser.fftSize = 4096; buf = new Float32Array(4096); track = Detector.tracker(); air = Detector.airMeter();
    ctx.createMediaStreamSource(stream).connect(analyser);
  }
  function micProblem(e) {
    if (!navigator.mediaDevices) return 'This browser only allows the microphone on a secure page. Open the app in Chrome, Edge or Safari from its web link.';
    if (e && e.name === 'NotAllowedError') return 'The microphone is blocked. Allow it from the icon beside the address bar, then try again.';
    if (e && e.name === 'NotFoundError') return 'No microphone was found. Plug one in or switch it on, then try again.';
    return 'The microphone did not start. Close other apps that are using it, then try again.';
  }
  const read = () => { analyser.getFloatTimeDomainData(buf); return Detector.detect(buf.subarray(4096 - Detector.WINDOW), ctx.sampleRate); };

  // ---- Finding home
  $('findHome').onclick = async () => {
    const msg = $('homeMsg');
    try { await mic(); } catch (e) { msg.textContent = micProblem(e); return; }
    $('findHome').disabled = true; msg.textContent = 'Listening. Hum one low, relaxed note.';
    let got = [], prev = performance.now(), held = 0; const ear = Detector.tracker();
    const step = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - prev) / 1000), r = ear.push(read(), now).pop() || {}; prev = now;
      if (r.hz) {
        const m = got.length ? Detector.median(got.slice(-30)) : r.hz;
        if (Math.abs(Detector.cents(r.hz, m)) < 90) { got.push(r.hz); held += dt; } else { got = [r.hz]; held = 0; }
      } else held = Math.max(0, held - dt * 0.5);
      $('homeBar').style.width = Math.min(100, held / 3 * 100) + '%';
      if (held >= 3) { store.home = Detector.median(got); save(); $('findHome').disabled = false; open(); return; }
      requestAnimationFrame(step);
    };
    step();
  };
  $('reHome').onclick = () => { stopSound(); busy = ''; $('app').hidden = true; $('start').hidden = false; $('homeBar').style.width = 0; $('homeMsg').textContent = 'Hum one low, relaxed note for three seconds.'; };

  // ---- The model voice: a buzz shaped like an open vowel, so there is a voice to copy, not an instrument
  function sing(steps, from) {
    const src = ctx.createOscillator(), out = ctx.createGain(), end = from + Coach.duration(steps);
    src.type = 'sawtooth';
    for (let t = 0; t <= end - from; t += 0.02) src.frequency.setValueAtTime(store.home * 2 ** (Coach.heightAt(steps, t) / 1200), from + t);
    [[650, 6, 1], [1080, 8, 0.6], [2500, 9, 0.18]].forEach(([f, q, g]) => { const b = ctx.createBiquadFilter(), v = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; src.connect(b); b.connect(v); v.connect(out); });
    const low = ctx.createBiquadFilter(), lg = ctx.createGain(); low.type = 'lowpass'; low.frequency.value = 400; lg.gain.value = 0.35; src.connect(low); low.connect(lg); lg.connect(out);
    out.gain.setValueAtTime(0, from); out.gain.linearRampToValueAtTime(0.55, from + 0.08); out.gain.setValueAtTime(0.55, end - 0.12); out.gain.linearRampToValueAtTime(0, end);
    out.connect(ctx.destination); src.start(from); src.stop(end + 0.05); voices.push(src);
  }
  function stopSound() { voices.forEach((v) => { try { v.stop(); } catch (e) {} }); voices = []; if (window.speechSynthesis) speechSynthesis.cancel(); player.pause(); clearTimeout(tick); }
  const player = new Audio();

  // ---- Listen, copy, coach
  async function listen() {
    if (busy === 'turn') return;
    stopSound(); if (!ctx) try { await mic(); } catch (e) { say('Microphone needed', micProblem(e)); return; }
    await ctx.resume(); busy = 'listen'; attempt = null; result = null; playAt = ctx.currentTime + 0.1; sing(lesson.steps, playAt);
    say('Listen first', 'Hear where home is, then follow where the sound goes. Copy it when it finishes.'); buttons();
    tick = setTimeout(() => { busy = ''; playAt = -1; buttons(); }, Coach.duration(lesson.steps) * 1000 + 300);
  }
  async function turn() {
    if (busy === 'turn') { finish(); return; }
    stopSound(); try { await mic(); } catch (e) { say('Microphone needed', micProblem(e)); return; }
    busy = 'turn'; result = null; playAt = -1; attempt = { start: 0, last: 0, armed: performance.now(), frames: [], airs: [] };
    say('Go when you are ready', 'The line starts with your first sound and stops when you do.'); buttons();
    try { const chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data); rec.onstop = () => { if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })); buttons(); }; rec.start(); } catch (e) { rec = null; }
  }
  function finish() {
    if (rec && rec.state !== 'inactive') rec.stop();
    busy = ''; result = Coach.review(attempt.frames, lesson); say(result.head, result.body, result.facts);
    if (result.ok) { store.log.push({ at: Date.now(), id: lesson.id, score: result.score, errs: result.errs, shake: result.shake, clear: result.clear, seconds: result.seconds, hidden }); store.log = store.log.slice(-3000); save(); }
    if (store.speak && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(result.head + '. ' + result.body); u.lang = 'en-GB'; u.rate = 0.95; speechSynthesis.speak(u); }
    buttons(); progress();
  }

  // ---- A short raw recording the learner can choose to send for tuning. It stays on the device until shared.
  let sample = null;
  $('sample').onclick = async () => {
    const b = $('sample'), note = $('sampleNote');
    if (sample) {
      const file = sample; let shared = false;
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); shared = true; } catch (e) { if (e.name === 'AbortError') return; } }
      if (!shared) { const l = document.createElement('a'); l.href = URL.createObjectURL(file); l.download = file.name; l.click(); }
      sample = null; b.textContent = 'Record a 10 second sample'; note.textContent = 'Saved. You can record another one.'; return;
    }
    try { await mic(); } catch (e) { note.textContent = micProblem(e); return; }
    const src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), parts = [], need = Math.ceil(ctx.sampleRate * 10 / 4096);
    b.disabled = true;
    node.onaudioprocess = (e) => {
      parts.push(new Float32Array(e.inputBuffer.getChannelData(0))); b.textContent = 'Recording, ' + Math.max(0, Math.ceil((need - parts.length) * 4096 / ctx.sampleRate)) + ' seconds left';
      if (parts.length < need) return;
      node.onaudioprocess = null; src.disconnect(); node.disconnect();
      const n = need * 4096, d = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))), sr = ctx.sampleRate;
      w(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 3, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 32, true); w(36, 'data'); d.setUint32(40, n * 4, true);
      parts.forEach((p, i) => p.forEach((v, j) => d.setFloat32(44 + (i * 4096 + j) * 4, v, true)));
      const s = stream.getAudioTracks()[0].getSettings(), f = (v) => v === undefined ? 'x' : +v;
      sample = new File([d], 'maqam_sample_e' + f(s.echoCancellation) + '_n' + f(s.noiseSuppression) + '_g' + f(s.autoGainControl) + '.wav', { type: 'audio/wav' });
      b.disabled = false; b.textContent = 'Save or share the sample'; note.textContent = 'Recorded. It is only on this device until you share it.';
    };
    src.connect(node); node.connect(ctx.destination);
  };

  // ---- Drawing
  const cv = $('chart'), g = cv.getContext('2d');
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    // The chart stretches to fit the voice, so a high or low sound is never squashed against the edge.
    const seen = (lesson.steps ? (attempt ? attempt.frames : []) : trail).map((f) => f.c);
    const want = { lo: Math.min(lesson.steps ? -230 : -400, ...seen.map((c) => c - 120)), hi: Math.max(lesson.steps ? 700 : 900, ...seen.map((c) => c + 120)) };
    view.lo += (want.lo - view.lo) * 0.15; view.hi += (want.hi - view.hi) * 0.15;
    const lo = view.lo, hi = view.hi, y = (c) => H - 8 - (c - lo) / (hi - lo) * (H - 16);
    const line = (c, col, w, dash) => { g.beginPath(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.moveTo(4, y(c)); g.lineTo(W - 4, y(c)); g.stroke(); g.setLineDash([]); };
    const path = (pts, col, w) => { g.beginPath(); g.strokeStyle = col; g.lineWidth = w; let up = true; pts.forEach((p) => { if (!p) { up = true; return; } up ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); up = false; }); g.stroke(); };
    // Joins the pitch across a letter that has none: dotted, so it is never mistaken for a sung pitch.
    const bridge = (p, q) => { g.beginPath(); g.setLineDash([1, 8]); g.strokeStyle = '#D2570A'; g.lineWidth = 4; g.moveTo(...p); g.lineTo(...q); g.stroke(); g.setLineDash([]); };
    // pts: [time in ms, height]; hiss: times of air. Breaks longer than a letter stay empty unless air was heard in them.
    const voiceLine = (pts, hiss, X) => {
      const out = []; let prev = null; const heard = (a, b) => hiss.filter((t) => t > a && t < b).length * 16 > (b - a) * 0.35;
      pts.forEach((p) => {
        if (prev && p[0] - prev[0] > 110) { out.push(null); if (p[0] - prev[0] < 420 || heard(prev[0], p[0])) bridge([X(prev[0]), y(prev[1])], [X(p[0]), y(p[1])]); }
        out.push([X(p[0]), y(p[1])]); prev = p;
      });
      const tail = hiss.filter((t) => !prev || t > prev[0] + 60);
      if (tail.length > 3) { const h = prev ? prev[1] : 0, from = prev && tail[0] - prev[0] < 200 ? prev[0] : tail[0]; if (heard(tail[0] - 1, tail[tail.length - 1])) bridge([X(from), y(h)], [X(tail[tail.length - 1]), y(h)]); }
      path(out, '#D2570A', 4);
    };
    line(0, '#10262B', 2); g.fillStyle = '#10262B'; g.font = "500 14px 'Readex Pro', sans-serif"; g.textAlign = 'left'; g.fillText('Home', 6, y(0) + (lesson.steps ? Math.abs(y(Coach.TOLERANCE) - y(0)) + 17 : 20));
    if (!lesson.steps) {
      for (let c = Math.ceil(lo / 500) * 500; c < hi; c += 500) if (c) line(c, '#D3DFE3', 1.5, [2, 7]);
      const now = performance.now(), SPAN = 6000; voiceLine(trail.map((p) => [p.at, p.c]), airs, (t) => W - 14 - (now - t) / SPAN * (W - 20));
      return;
    }
    const total = Coach.duration(lesson.steps), used = attempt && attempt.frames.length ? attempt.frames[attempt.frames.length - 1].t : 0;
    const span = Math.max(total, used) + 0.15, x = (t) => 16 + t / span * (W - 32);
    [...new Set(lesson.steps.map((s) => s.c))].filter(Boolean).forEach((c) => line(c, '#D3DFE3', 1.5, [2, 7]));
    if (result && result.mark) {
      const a = x(result.mark.a), b = Math.max(x(result.mark.b), a + 70); g.fillStyle = '#FBE3D1'; g.beginPath(); g.rect(a, 4, b - a, H - 8); g.fill();
      g.fillStyle = '#8A3A06'; g.textAlign = 'center'; g.fillText(result.mark.text, (a + b) / 2, 22); line(0, '#10262B', 2);
    }
    if (!hidden || busy !== 'turn') {
      const until = busy === 'listen' ? Math.max(0, ctx.currentTime - playAt) : total, pts = [];
      for (let t = 0; t <= Math.min(total, until); t += 0.02) pts.push([x(t), y(Coach.heightAt(lesson.steps, t))]);
      path(pts, '#A9C6EA', Math.abs(y(Coach.TOLERANCE) - y(-Coach.TOLERANCE))); path(pts, '#1D4F91', 2.5);
    }
    if (attempt) voiceLine(attempt.frames.map((f) => [f.t * 1000, f.c]), attempt.airs.map((t) => t * 1000), (t) => x(t / 1000));
  }

  function loop() {
    requestAnimationFrame(loop);
    if ($('app').hidden) return;
    if (analyser) {
      const r = read(), now = performance.now(), fresh = track.push(r, now).map((f) => ({ ...f, c: Detector.cents(f.hz, store.home) }));
      trail.push(...fresh); while (trail.length && now - trail[0].at > 6200) trail.shift();
      room = Math.min(room * 1.0005 + 1e-7, Math.max(r.rms, 1e-5));
      const db = 20 * Math.log10(Math.max(r.rms, 1e-5)); loud += (Math.max(0, Math.min(100, (db + 72) * 1.8)) - loud) * 0.3; $('level').style.width = loud + '%';
      const tip = trail[trail.length - 1], c = tip && now - tip.at < 120 ? tip.c : null;
      const hiss = air(buf.subarray(4096 - 1024)) && c === null; if (hiss) airs.push(now); while (airs.length && now - airs[0] > 6200) airs.shift();
      let word = c !== null ? (Math.abs(c) <= 40 ? 'On home' : c > 0 ? 'Above home' : 'Below home') : hiss ? 'Air, no pitch' : r.rms > Math.max(0.0008, room * 5) ? 'Sound, no clear pitch' : 'Quiet';
      if (busy === 'turn') {
        fresh.forEach((f) => { if (f.at < attempt.armed) return; if (!attempt.start) attempt.start = f.at; attempt.last = f.at; attempt.frames.push({ t: (f.at - attempt.start) / 1000, c: f.c, clear: f.clear, rms: f.rms }); });
        if (hiss && attempt.start) { attempt.last = now; attempt.airs.push((now - attempt.start) / 1000); }
        const aim = c === null || !attempt.start ? null : Coach.heightAt(lesson.steps, (now - attempt.start) / 1000);
        if (aim !== null && !hidden) word = c < aim - 40 ? 'A little higher' : c > aim + 40 ? 'A little lower' : 'Hold it there';
        if ((attempt.start && now - attempt.last > 900) || now - (attempt.start || attempt.armed) > (Coach.duration(lesson.steps) * 1.8 + 3) * 1000) finish();
      }
      if (busy !== 'listen') $('live').textContent = word; else $('live').textContent = '';
    }
    draw();
  }

  // ---- Page
  function say(head, body, facts) {
    $('head').textContent = head; $('body').textContent = body;
    const names = { height: 'Height', steady: 'Steadiness', tone: 'Tone', breath: 'Breath', volume: 'Volume' }, f = $('facts'); f.textContent = '';
    Object.entries(facts || {}).forEach(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = names[k]; b.textContent = v; if (/^(Low|High|Shaking|Ran|Uneven|Rough)/.test(v)) b.className = 'fix'; d.append(a, b); f.append(d); });
  }
  function buttons() {
    $('controls').hidden = !lesson.steps;
    $('turn').textContent = busy === 'turn' ? 'Stop' : result ? 'Try again' : 'Your turn'; $('turn').classList.toggle('rec', busy === 'turn');
    $('listen').disabled = busy === 'turn'; $('replay').disabled = !lastUrl || busy === 'turn';
    $('hide').textContent = hidden ? 'Show line' : 'Hide line'; $('hide').setAttribute('aria-pressed', hidden);
  }
  function progress() {
    const mine = store.log.filter((l) => l.id === lesson.id), today = store.log.filter((l) => new Date(l.at).toDateString() === new Date().toDateString()).length;
    const best = mine.length ? ' Best match on this one: ' + Math.max(...mine.map((l) => l.score)) + ' out of 100, last: ' + mine[mine.length - 1].score + '.' : '';
    $('progress').textContent = today + (today === 1 ? ' try' : ' tries') + ' today.' + best;
  }
  function choose(l) {
    stopSound(); if (busy === 'turn' && rec && rec.state !== 'inactive') rec.stop();
    lesson = l; busy = ''; view = l.steps ? { lo: -230, hi: 700 } : { lo: -400, hi: 900 }; $('copyKey').hidden = !l.steps; $('sampleBox').hidden = !!l.steps; airs = []; attempt = result = null; playAt = -1; lastUrl = null;
    $('title').textContent = l.title; $('hint').textContent = l.hint;
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === l.mode));
    const box = $('lessons'); box.textContent = '';
    ALL.filter((x) => x.mode === l.mode).forEach((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.title; b.setAttribute('aria-pressed', x === l); b.onclick = () => choose(x); box.append(b); });
    if (l.steps) say('Listen, then copy', 'Press Listen to hear it. Then press Your turn and copy it on an open aah.');
    else say('This is your detector', 'Hold an open sound like aah, eeh or mmm and watch how level the line stays. Letters with no pitch of their own, like ف and ق, show as dots, and the line picks up again on the vowel.');
    buttons(); progress();
  }
  async function open() { $('start').hidden = true; $('app').hidden = false; choose(lesson); }
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => choose(ALL.find((l) => l.mode === b.dataset.mode)));
  $('turn').onclick = turn; $('listen').onclick = listen;
  $('replay').onclick = () => { stopSound(); player.src = lastUrl; player.play(); };
  $('hide').onclick = () => { hidden = !hidden; buttons(); };
  $('speak').checked = store.speak; $('speak').onchange = (e) => { store.speak = e.target.checked; save(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && busy === 'turn') finish(); });
  if (store.home) { $('findHome').textContent = 'Turn on the microphone'; $('homeMsg').textContent = 'Hum one low, relaxed note for three seconds.'; }
  window.__trainer = { get store() { return store; }, get result() { return result; } };
  loop();
})();
