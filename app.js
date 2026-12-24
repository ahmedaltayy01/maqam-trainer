(function () {
  const $ = (id) => document.getElementById(id);
  const TODAY = { id: 'today', mode: 'today', title: 'Today', line: null };
  const FREE = { id: 'free', mode: 'lab', title: 'See your voice', hint: 'Hum, slide or recite. The line follows you live.', line: null };
  const SONGS = FATIHA.pieces.map((p) => ({ ...p, mode: 'fatiha', hint: 'Copy how his voice moves. Any height and any pace are fine.', audio: FATIHA.audio, home: FATIHA.home, who: 'Yasser al-Dossari', src: 'taraweeh 1434 AH' }));
  const EARS = Ear.GAMES.map((x) => ({ ...x, mode: 'ear' }));
  const isLesson = (l) => !!l.line;
  const needsMic = (l) => l.mode !== 'ear' && l.mode !== 'today';
  const MAQAMS = { hijaz: 'Hijaz', kurd: 'Kurd' }, tabOf = (l) => MAQAMS[l.mode] ? 'maqam' : l.mode;
  const ALL = [TODAY, ...EARS, FREE, ...LESSONS, ...SONGS], KEY = 'maqam-trainer-v1';
  let store = { home: 0, log: [], speak: false, ear: [], earLevel: 2 };
  try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  const known = (l) => l.v >= 7; // scores from before version 7 were judged differently
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  let revived = 0, micNode, tapNode, slow = false, loud = 0, ctx, stream, rec, lastUrl, busy = '', lesson = TODAY, hidden = false;
  let track = Detector.listener(), air = Detector.airMeter(), airs = [], view = { lo: -400, hi: 900 }, trail = [], tip = null, attempt = null, result = null;

  let opening = null; // two quick taps must not open the microphone twice
  function mic() { return opening || (opening = openMic().finally(() => { opening = null; })); }
  async function openMic() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    if (stream && stream.getAudioTracks()[0].readyState === 'live') return;
    // Phone clean up filters bend pitch and volume, so ask for the raw microphone.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!needsMic(lesson) && !$('app').hidden) { micOff(); return; } // he went to a page without a microphone while it was opening
    untap(); micNode = ctx.createMediaStreamSource(stream); // kept in a variable: Safari can drop an unreferenced one and go silent
    await tap(); track = Detector.listener(store.level); air = Detector.airMeter();
  }
  // The microphone is recorded without a break on the sound system's own clock and read in even steps of a sixtieth of a second.
  // Reading it only when the screen redraws loses pieces of the voice whenever the phone is busy.
  let tape = new Float32Array(0), first = 0, next = 0, zero = 0, lastSound = 0, lastChunk = 0;
  function take(chunk) {
    const now = performance.now(), ms = chunk.length / ctx.sampleRate * 1000;
    if (!zero || Math.abs(zero + (first + tape.length) / ctx.sampleRate * 1000 + ms - now) > 400) { tape = new Float32Array(0); first = next = 0; zero = now - ms; }
    const t = new Float32Array(tape.length + chunk.length); t.set(tape); t.set(chunk, tape.length); tape = t; lastChunk = now;
    for (let i = 0; i < chunk.length; i += 9) if (Math.abs(chunk[i]) > 1e-7) { lastSound = now; break; }
  }
  // Takes the old recorder off completely. Left on, it and the new one would both write to the tape and garble the voice.
  function untap() {
    if (tapNode) { if (tapNode.port) { tapNode.port.onmessage = null; tapNode.port.postMessage('stop'); } else tapNode.onaudioprocess = null; }
    [micNode, tapNode].forEach((n) => { try { if (n) n.disconnect(); } catch (e) {} }); micNode = tapNode = null; zero = 0; tape = new Float32Array(0);
  }
  async function tap() {
    zero = 0; tape = new Float32Array(0); lastSound = lastChunk = performance.now(); const quiet = ctx.createGain(); quiet.gain.value = 0;
    try {
      const code = "registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0;this.on=true;this.port.onmessage=()=>{this.on=false}}process(i){const c=i[0]&&i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===1024){this.port.postMessage(this.b.slice());this.n=0}}return this.on}})";
      if (!ctx.tapped) { const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url); ctx.tapped = true; }
      tapNode = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 }); tapNode.port.onmessage = (e) => take(e.data);
    } catch (e) { tapNode = ctx.createScriptProcessor(1024, 1, 1); tapNode.onaudioprocess = (e2) => take(new Float32Array(e2.inputBuffer.getChannelData(0))); }
    micNode.connect(tapNode); tapNode.connect(quiet); quiet.connect(ctx.destination);
  }
  // Every reading since the last call, each with the moment it was sung.
  function heard() {
    const out = []; if (!ctx || !zero) return out;
    const sr = ctx.sampleRate, win = Math.round(sr * Detector.SECONDS), hop = Math.round(sr / 60), end = first + tape.length;
    if (end - next > sr) next = end - win; // the page was asleep: start again from now
    while (next + win <= end) { const w = tape.subarray(next - first, next - first + win); out.push({ r: Detector.detect(w, sr), at: zero + (next + win) / sr * 1000, hiss: w.subarray(win - Math.round(sr * 0.021)) }); next += hop; }
    if (next - first > sr) { tape = tape.slice(next - first); first = next; }
    return out;
  }
  // iPhones can leave the microphone switched on but silent after playing sound or changing headphones.
  async function revive() {
    const wasTurn = busy === 'turn';
    try { stream.getTracks().forEach((t) => t.stop()); untap(); const old = ctx; ctx = null; stream = null; if (old) old.close().catch(() => {}); await mic(); if (wasTurn) { busy = ''; await turn(); } }
    catch (e) { busy = ''; say('The microphone went silent', 'Press Your turn to switch it back on.'); buttons(); }
  }
  function micProblem(e) {
    if (!navigator.mediaDevices) return 'This browser only allows the microphone on a secure page. Open the app in Chrome, Edge or Safari from its web link.';
    if (e && e.name === 'NotAllowedError') return 'The microphone is blocked. Allow it from the icon beside the address bar, then try again.';
    if (e && e.name === 'NotFoundError') return 'This device has no microphone connected. Plug one in, or open the app on your phone.';
    return 'The microphone did not start. Close other apps that are using it, then try again.';
  }

  // ---- Finding home
  let finding = !store.home || !store.level; // homes saved before the room check need one more hum
  $('findHome').onclick = async () => {
    const msg = $('homeMsg');
    if (!finding) { open(); return; } // the plan itself needs no microphone; the voice pages switch it on
    try { await mic(); } catch (e) { msg.textContent = micProblem(e); return; }
    $('findHome').disabled = true; msg.textContent = 'Stay quiet for a moment, so I can hear the room.';
    let got = [], loud = [], began = performance.now(), prev = began, held = 0, quiet = [], room = 0, ear = Detector.follower(3);
    const one = ({ r: raw, at: now }) => {
      const dt = Math.min(0.1, Math.max(0, now - prev) / 1000); prev = now;
      if (!room) {
        quiet.push(raw.rms);
        if (now - began > 1200) { room = Math.max(1e-5, [...quiet].sort((x, y) => x - y)[Math.floor(quiet.length * 0.2)]); msg.textContent = 'Now hum one low, relaxed note.'; began = now; }
        return false;
      }
      quiet.push(raw.rms); if (quiet.length > 25) quiet.shift(); room = Math.max(1e-5, Math.min(room, Detector.median(quiet) * 1.1)); // someone who hummed too early is forgiven at their next breath
      const r = ear.push(raw, now, raw.rms > room * 2.8).pop() || {};
      if (r.hz) {
        const m = got.length ? Detector.median(got.slice(-30)) : r.hz;
        if (Math.abs(Detector.cents(r.hz, m)) < 90) { got.push(r.hz); loud.push(raw.rms); held += dt; } else { got = [r.hz]; loud = [raw.rms]; held = 0; }
      } else held = Math.max(0, held - dt * 0.5);
      if (held >= 3) { store.home = Detector.median(got); store.level = Detector.median(loud); finding = false; save(); track = Detector.listener(store.level); $('findHome').disabled = false; open(); return true; }
      if (now - began > 5000 && held < 0.5) { began = now; msg.textContent = 'I could not pick out your voice yet. Take a breath, then hum again, a little louder and closer.'; }
      return false;
    };
    const step = () => {
      if ($('start').hidden) return;
      if (performance.now() - Math.max(lastSound, began) > 4000) msg.textContent = 'The microphone is on but silent. Check that nothing else is using it, then reload the page.';
      for (const h of heard()) if (one(h)) return;
      $('homeBar').style.width = Math.min(100, held / 3 * 100) + '%'; requestAnimationFrame(step);
    };
    step();
  };
  $('reHome').onclick = () => { stopSound(); busy = ''; finding = true; startPage(); $('app').hidden = true; $('start').hidden = false; $('homeBar').style.width = 0; $('homeMsg').textContent = 'Hum one low, relaxed note for three seconds.'; };

  function startPage() {
    $('startTitle').textContent = finding ? "Let's find your home" : 'Welcome back';
    $('startText').textContent = finding ? 'Home is the sound you start from and come back to. Everything the coach teaches is measured from it, so it should be easy for you to hold.' : 'Your home is saved and today\'s plan is ready.';
    $('findHome').textContent = finding ? 'Turn on the microphone' : 'Open today\'s plan'; $('homeBox').hidden = !finding; $('homeMsg').textContent = finding ? 'When it is on, hum one low, relaxed note for three seconds.' : '';
  }

  const base = () => lesson.line ? lesson.home : store.home;

  function stopSound() { if (window.speechSynthesis) speechSynthesis.cancel(); player.pause(); Reciter.stop(); if (lesson.line) lightWord(-1); }
  const player = new Audio(); // the learner's own last try

  // On a phone the buttons float over the page. Moves the page just enough that something is not behind them.
  function reveal(id) {
    if (!matchMedia('(max-width:899px)').matches) return;
    requestAnimationFrame(() => { const over = $(id).getBoundingClientRect().bottom + 12 - $('controls').getBoundingClientRect().top; if (over > 0) window.scrollBy({ top: over, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); });
  }

  // ---- Listen, copy, coach
  async function listen() {
    if (busy === 'turn') return;
    if (window.speechSynthesis) speechSynthesis.cancel(); player.pause(); const mine = lesson; attempt = null; result = null; busy = 'listen'; buttons(); reveal('level');
    say('Listen to ' + lesson.who, 'Follow the words and the blue line. Hear where it leaves home and where it comes back.');
    try { await Reciter.play(lesson.audio, lesson.at, Coach.duration(lesson), slow ? 0.75 : 1); }
    catch (e) {
      if (lesson !== mine || busy !== 'listen') return; busy = ''; buttons();
      if (e && e.name === 'NotAllowedError') say('Press Listen once more', 'Your phone needs one more tap before it plays sound.');
      else say('The recitation did not load', 'Check your connection, then press Listen again. You can still press Your turn and follow the blue line.');
    }
  }
  async function turn() {
    if (busy === 'turn') { finish(); return; }
    stopSound(); try { await mic(); } catch (e) { say('Microphone needed', micProblem(e)); return; }
    busy = 'turn'; result = null; attempt = { start: 0, last: 0, armed: performance.now() + 200, frames: [], airs: [], shift: 0 }; track.record();
    say('Go when you are ready', 'Follow the moving dot if it helps, or take your own time. It stops when you do.'); buttons(); reveal('level');
    try { const chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data); rec.onstop = () => { if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })); buttons(); }; rec.start(); } catch (e) { rec = null; }
  }
  function finish() {
    if (rec && rec.state !== 'inactive') rec.stop();
    const clean = track.take().filter((f) => f.at >= attempt.armed), t0 = clean.length ? clean[0].at : 0, key = base();
    busy = ''; if (lesson.line) lightWord(-1);
    result = Coach.review(clean.map((f) => ({ t: (f.at - t0) / 1000, c: Detector.cents(f.hz, key), clear: f.clear, rms: f.rms })), lesson, Coach.normal(store.log.filter(known)));
    say(result.head, result.body, result.facts);
    if (result.ok) { store.log.push({ v: 8, at: Date.now(), id: lesson.id, score: result.score, passed: result.passed, moves: result.moves, shake: result.shake, clear: result.clear, seconds: result.seconds, hidden }); store.log = store.log.slice(-3000); save(); Today.update(); }
    if (store.speak && window.speechSynthesis) { const u = new SpeechSynthesisUtterance((result.head + '. ' + result.body).replace(/[\u0600-\u06FF\s]*[\u0600-\u06FF]/g, ' that word')); u.lang = 'en-GB'; u.rate = 0.95; speechSynthesis.speak(u); }
    buttons(); progress(); reveal('body');
  }

  // ---- Drawing
  const rest = (l) => { if (!isLesson(l)) return { lo: -400, hi: 900 }; const c = Coach.holds(l).map((h) => h.c); return { lo: Math.min(0, ...c) - 210, hi: Math.max(Math.max(...c, 250) + 170, Math.max(...l.line) + 110) }; };
  const YOU = '#D2570A', MATCH = '#0B7A5B', PACE = () => slow ? 0.75 : 1;
  const cv = $('chart'), g = cv.getContext('2d');
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    // The chart stretches to fit the voice, so a high or low sound is never squashed against the edge.
    // Any starting height is fine, so the learner's line is moved onto the model: first by the opening sound, then by the best fit.
    if (isLesson(lesson) && attempt && !result && attempt.frames.length > 4 && !(attempt.fixed)) {
      const f = attempt.frames.filter((x) => x.t < 0.7); attempt.shift = Detector.median(f.map((x) => x.c)) - Detector.median(f.map((x) => Coach.heightAt(lesson, x.t * PACE()))); if (attempt.frames[attempt.frames.length - 1].t > 0.7) attempt.fixed = true;
    }
    const move = (attempt && attempt.shift) || 0, base0 = rest(lesson);
    const seen = !isLesson(lesson) ? trail.filter((f) => performance.now() - f.at < 6200).map((f) => f.c) : result && result.ok ? result.line.map((p) => p.c) : attempt ? attempt.frames.map((f) => f.c - move) : [];
    const want = { lo: Math.min(base0.lo, ...seen.map((c) => c - 120)), hi: Math.max(base0.hi, ...seen.map((c) => c + 120)) };
    view.lo += (want.lo - view.lo) * 0.15; view.hi += (want.hi - view.hi) * 0.15;
    const lo = view.lo, hi = view.hi, y = (c) => H - 8 - (c - lo) / (hi - lo) * (H - 16);
    const line = (c, col, w, dash) => { g.beginPath(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.moveTo(4, y(c)); g.lineTo(W - 4, y(c)); g.stroke(); g.setLineDash([]); };
    const path = (pts, col, w) => { g.beginPath(); g.strokeStyle = col; g.lineWidth = w; let up = true; pts.forEach((p) => { if (!p) { up = true; return; } up ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); up = false; }); g.stroke(); };
    // Joins the pitch across a letter that has none: dotted, so it is never mistaken for a sung pitch.
    const bridge = (p, q, col) => { g.beginPath(); g.setLineDash([1, 8]); g.strokeStyle = col || YOU; g.lineWidth = 4; g.moveTo(...p); g.lineTo(...q); g.stroke(); g.setLineDash([]); };
    // pts: [time in ms, height]; hiss: times of air. Breaks longer than a letter stay empty unless air was heard in them.
    const voiceLine = (pts, hiss, X) => {
      const out = []; let prev = null; const heard = (a, b) => hiss.filter((t) => t > a && t < b).length * 16 > (b - a) * 0.35;
      pts.forEach((p) => {
        if (prev && p[0] - prev[0] > 110) { out.push(null); if (p[0] - prev[0] < 420 || heard(prev[0], p[0])) bridge([X(prev[0]), y(prev[1])], [X(p[0]), y(p[1])]); }
        out.push([X(p[0]), y(p[1])]); prev = p;
      });
      const tail = hiss.filter((t) => !prev || t > prev[0] + 60);
      if (tail.length > 3) { const h = prev ? prev[1] : 0, from = prev && tail[0] - prev[0] < 200 ? prev[0] : tail[0]; if (heard(tail[0] - 1, tail[tail.length - 1])) bridge([X(from), y(h)], [X(tail[tail.length - 1]), y(h)]); }
      path(out, YOU, 4);
    };
    const softly = (pts) => Coach.soften(pts, 0.03);
    line(0, '#10262B', 2); const label = () => { g.font = "500 14px 'Readex Pro', sans-serif"; g.textAlign = 'left'; g.lineWidth = 5; g.strokeStyle = '#fff'; const ly = y(0) + 20; g.strokeText('Home', 6, ly); g.fillStyle = '#10262B'; g.fillText('Home', 6, ly); }; g.font = "500 14px 'Readex Pro', sans-serif";
    if (!isLesson(lesson)) {
      for (let c = Math.ceil(lo / 500) * 500; c < hi; c += 500) if (c) line(c, '#D3DFE3', 1.5, [2, 7]);
      const now = performance.now(), SPAN = 6000; voiceLine(softly(trail.filter((p) => now - p.at < 6200).map((p) => ({ t: p.at / 1000, c: p.c }))).map((p) => [p.t * 1000, p.c]), airs, (t) => W - 14 - (now - t) / SPAN * (W - 20)); label();
      return;
    }
    const total = Coach.duration(lesson), used = attempt && !result && attempt.frames.length ? attempt.frames[attempt.frames.length - 1].t * PACE() : 0;
    const span = Math.max(total, used) + 0.1, x = (t) => 16 + t / span * (W - 32);
    // faint lanes for the steps of the lesson, named in words
    const lanes = lesson.mode === 'lab' ? [] : lesson.mode === 'kurd' ? [[-200, 'below home'], [95, 'close step'], [300, 'second step'], [500, 'top']] : [[-190, 'below home'], [105, 'small step'], [375, 'leap'], [490, 'top']];
    const used2 = new Set(); lanes.forEach(([c, n]) => { if (used2.has(c) || c < lo + 40 || c > hi - 20) return; used2.add(c); line(c, '#D3DFE3', 1.5, [2, 7]); });
    if (result && result.mark) { const p = x(Math.max(0, result.mark.a)), q = Math.min(W - 6, Math.max(x(result.mark.b), p + 60)); g.fillStyle = '#FBE3D1'; g.beginPath(); g.rect(p, 4, q - p, H - 8); g.fill(); line(0, '#10262B', 2); }
    const showing = !hidden || busy !== 'turn';
    if (showing) {
      const until = busy === 'listen' ? Reciter.time() || 0 : total, pts = [];
      for (let t = 0; t <= Math.min(total, until); t += 0.02) pts.push([x(t), y(Coach.heightAt(lesson, t))]);
      path(pts, '#C4D9F2', Math.abs(y(Coach.RANGE) - y(0)) * 2); path(pts, '#1D4F91', 2.5);
      g.font = "500 12px 'Readex Pro', sans-serif"; g.textAlign = 'right'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.fillStyle = '#45595E'; used2.forEach((c) => { const n = lanes.find((l) => l[0] === c)[1]; g.strokeText(n, W - 6, y(c) - 5); g.fillText(n, W - 6, y(c) - 5); });
      // the dot: where the model is now, from the learner's first sound
      if (busy === 'turn') { const t = attempt.start ? Math.min(total, (performance.now() - attempt.start) / 1000 * PACE()) : 0; g.beginPath(); g.fillStyle = '#1D4F91'; g.arc(x(t), y(Coach.heightAt(lesson, t)), 9, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    }
    if (result && result.ok) {
      // The finished line sits on the model's clock, so pace never makes a right shape look wrong. Green matches, orange needs work.
      let run = [], prev = null; const flush = () => { if (run.length > 1) path(run.map((p) => [x(p.t), y(p.c)]), run[1].good ? MATCH : YOU, 4.5); };
      result.line.forEach((p) => {
        if (prev && p.own - prev.own > 0.11) { flush(); if (p.own - prev.own < 1.2) bridge([x(prev.t), y(prev.c)], [x(p.t), y(p.c)], p.good && prev.good ? MATCH : YOU); run = []; }
        else if (prev && p.good !== prev.good) { flush(); run = [prev]; }
        run.push(p); prev = p;
      }); flush();
    } else if (attempt) voiceLine(softly(attempt.frames).map((f) => [f.t * 1000, f.c - move]), attempt.airs.map((t) => t * 1000), (t) => x(t / 1000 * PACE()));
    label();
  }

  function loop() {
    requestAnimationFrame(loop);
    if ($('app').hidden || !needsMic(lesson)) return;
    if (stream && ctx) {
      const now = performance.now(), key = isLesson(lesson) ? base() : store.home, news = heard();
      if (!document.hidden && busy !== 'listen' && now - Math.min(lastSound, lastChunk) > 1500 && now - revived > 5000) { revived = now; revive(); draw(); return; }
      let fresh = [], quietAir = false;
      for (const h of news) {
        const got = track.push(h.r, h.at); fresh = fresh.concat(got); const puff = air(h.hiss, h.at); if (got.length) { tip = got[got.length - 1]; }
        if (puff && tip && h.at - tip.at > 90 && h.at - tip.at < 900) { quietAir = true; airs.push(h.at); if (busy === 'turn' && attempt.start) { attempt.last = h.at; attempt.airs.push((h.at - attempt.start) / 1000); } }
        const db = 20 * Math.log10(Math.max(h.r.rms, 1e-5)); loud += (Math.max(0, Math.min(100, (db + 72) * 1.8)) - loud) * 0.3;
      }
      $('level').style.width = loud + '%'; while (airs.length && now - airs[0] > 6200) airs.shift();
      if (news.length || !trail.length) trail = track.line().map((f) => ({ at: f.at, c: Detector.cents(f.hz, key) }));
      const end = trail[trail.length - 1], c = end && now - end.at < 260 ? end.c : null;
      let word = c !== null ? (Math.abs(c) <= 60 ? 'On home' : c > 0 ? 'Above home' : 'Below home') : quietAir ? 'Air, no pitch' : 'Quiet';
      if (busy === 'turn') {
        fresh.forEach((f) => { if (f.at < attempt.armed) return; if (!attempt.start) attempt.start = f.at; attempt.last = f.at; });
        if (attempt.start && news.length) attempt.frames = trail.filter((f) => f.at >= attempt.armed).map((f) => ({ t: Math.max(0, (f.at - attempt.start) / 1000), c: f.c }));
        if (attempt.start && lesson.line && !hidden) lightWord((now - attempt.start) / 1000 * PACE());
        if (c === null) word = attempt.start ? word : 'Waiting for you';
        else { const m = Coach.around(lesson, Math.max(0, (end.at - (attempt.start || end.at)) / 1000 * PACE())), v = c - (attempt.shift || 0); word = hidden ? 'Hearing you' : v < m.lo - Coach.RANGE ? 'Go up' : v > m.hi + Coach.RANGE ? 'Come down' : 'Good'; }
        if ((attempt.start && now - attempt.last > 1000) || now - (attempt.start || attempt.armed) > (Coach.duration(lesson) / PACE() * 1.8 + 4) * 1000) finish();
      }
      $('live').textContent = busy === 'listen' || result ? '' : word;
    }
    if (busy === 'listen') {
      const at = Reciter.time(); if (at !== null) lightWord(at);
      if (Reciter.over()) { busy = ''; lightWord(-1); buttons(); say('Now recite it back', 'Press Your turn. Go at your own pace, and keep every madd its proper length.'); }
    }
    draw();
  }

  // ---- Page
  function say(head, body, facts) {
    $('head').textContent = head; $('body').textContent = body;
    const names = { moves: 'Movement', steady: 'Steadiness', pace: 'Pace' }, f = $('facts'); f.textContent = '';
    Object.entries(facts || {}).forEach(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = names[k]; b.textContent = v;  d.append(a, b); f.append(d); });
  }
  function lightWord(t) { let on = -1; if (t >= 0) lesson.words.forEach((w, i) => { if (t >= w[1] - 0.05) on = i; }); [...$('ayah').children].forEach((s, i) => s.classList.toggle('on', i === on)); }
  function buttons() {
    $('score').hidden = !(result && result.ok);
    $('youKey').hidden = !!(result && result.ok); $('goodKey').hidden = !(result && result.ok); $('workKey').hidden = !(result && result.ok && !result.passed); $('airKey').hidden = !!result;
    $('controls').hidden = !isLesson(lesson); $('slow').setAttribute('aria-pressed', slow); $('slow').textContent = slow ? 'Normal speed' : 'Slower';
    $('turn').textContent = busy === 'turn' ? 'Stop' : result ? 'Try again' : 'Your turn'; $('turn').classList.toggle('rec', busy === 'turn');
    $('listen').disabled = busy === 'turn'; $('replay').disabled = !lastUrl || busy === 'turn';
    $('hide').textContent = hidden ? 'Show line' : 'Hide line'; $('hide').setAttribute('aria-pressed', hidden);
  }
  function progress() {
    const day = new Date().toDateString(), log = store.log.filter(known), today = log.filter((l) => new Date(l.at).toDateString() === day), mine = log.filter((l) => l.id === lesson.id);
    $('progress').textContent = today.length + (today.length === 1 ? ' try' : ' tries') + ' today, ' + today.filter((l) => l.passed).length + ' with the right movement.' + (mine.length ? ' Here: best ' + Math.max(...mine.map((l) => l.score)) + ', last ' + mine[mine.length - 1].score + ' out of 100.' : '');
    if (result && result.ok) { $('score').hidden = false; $('score').textContent = result.score; $('score').className = result.passed ? 'pass' : 'work'; } else $('score').hidden = true;
  }
  // Today and the ear pages need no microphone. Switching it off there also lets an iPhone play the recitation at full quality.
  function micOff() { if (!stream) return; untap(); stream.getTracks().forEach((t) => t.stop()); stream = null; if (ctx) ctx.suspend().catch(() => {}); }
  function choose(l) {
    stopSound(); if (busy === 'turn' && rec && rec.state !== 'inactive') rec.stop();
    const ear = l.mode === 'ear'; busy = ''; lesson = l;
    if (needsMic(l) && finding) { Ear.close(); startPage(); $('app').hidden = true; $('start').hidden = false; return; } // home comes first
    trail = []; tip = null; airs = []; attempt = result = null; lastUrl = null;
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === tabOf(l)));
    const which = $('maqams'); which.textContent = ''; which.hidden = tabOf(l) !== 'maqam';
    Object.entries(MAQAMS).forEach(([m, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', m === l.mode); b.onclick = () => choose(pickUp(Plan.PATH.filter((id) => ALL.find((x) => x.id === id).mode === m))); which.append(b); });
    const box = $('lessons'); box.textContent = ''; box.hidden = l.mode === 'today';
    ALL.filter((x) => x.mode === l.mode).forEach((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.title; b.setAttribute('aria-pressed', x === l); b.onclick = () => choose(x); box.append(b); if (x === l) requestAnimationFrame(() => { box.scrollLeft = b.offsetLeft - box.offsetLeft - 12; }); });
    $('voice').hidden = !needsMic(l); if (!needsMic(l)) micOff(); if (ear) Ear.open(l.id); else Ear.close(); Today.moved(l.id); window.scrollTo(0, 0); if (!needsMic(l)) return;
    if (!stream) mic().catch((e) => say('Microphone needed', micProblem(e)));
    view = rest(l); $('copyKey').hidden = !l.line;
    const words = $('ayah'); words.hidden = !l.line; words.textContent = '';
    if (l.line) { l.words.forEach((w, i) => { const s = document.createElement('span'); s.textContent = w[0]; words.append(s, i < l.words.length - 1 ? ' ' : ''); }); Reciter.load(l.audio); }
    $('credit').hidden = !l.line; if (l.line) { const site = new URL(l.audio).hostname; $('creditWho').textContent = l.who + ', ' + l.src; $('creditSite').textContent = site.includes('altilawat') ? 'yaldosry.com' : site.replace(/^(www|media)\./, ''); $('creditSite').href = site.includes('altilawat') ? 'https://yaldosry.com/taraweeh/' + l.audio.match(/(\d+)\.mp3/)[1] : l.audio; }
    $('title').textContent = l.title; $('hint').textContent = l.hint;
    if (l.line) say('Listen, then recite', 'Press Listen to hear ' + l.who + '. Then press Your turn and recite the same words, at any height that is easy for you.');
    else say('This is your detector', 'Hold an open sound like aah, eeh or mmm and watch how level the line stays. Letters with no pitch of their own, like ف and ق, show as dots, and the line picks up again on the vowel.');
    buttons(); progress();
  }
  const pickUp = (ids) => ALL.find((l) => l.id === Plan.nextOf(store, ids)); // where he left off
  async function open() { $('start').hidden = true; $('app').hidden = false; choose(lesson); }
  $('earFirst').onclick = () => { $('start').hidden = true; $('app').hidden = false; choose(lesson.mode === 'ear' ? lesson : EARS[0]); };
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { const m = b.dataset.mode; choose(m === 'maqam' ? pickUp(Plan.PATH) : m === 'fatiha' ? pickUp(Plan.PIECES) : ALL.find((l) => l.mode === m)); });
  $('turn').onclick = turn; $('listen').onclick = listen;
  $('replay').onclick = () => { stopSound(); player.src = lastUrl; player.play(); };
  $('slow').onclick = () => { slow = !slow; if (busy === 'listen') Reciter.speed(slow ? 0.75 : 1); buttons(); };
  $('hide').onclick = () => { hidden = !hidden; buttons(); };
  $('speak').checked = store.speak; $('speak').onchange = (e) => { store.speak = e.target.checked; save(); };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (busy === 'turn') finish(); else if (busy === 'listen') { stopSound(); busy = ''; buttons(); } return; }
    // Coming back from another app, iPhones pause the sound system and can end the microphone.
    if (ctx && needsMic(lesson) && !$('app').hidden) mic().catch(() => say('The microphone stopped', 'Press Your turn to switch it back on.'));
  });
  const GROUP = { ear: 'Ear', lab: 'Voice, warm up', hijaz: 'Voice, Hijaz', kurd: 'Voice, Kurd', fatiha: 'Voice, al-Fatiha' };
  Today.init({ store, save, go: (id) => choose(ALL.find((l) => l.id === id)), about: (id) => { const l = ALL.find((x) => x.id === id); return { title: l.title, group: GROUP[l.mode] }; } });
  Ear.init(store, save, Today.update); startPage();
  window.__trainer = { get busy() { return busy; }, get shift() { return attempt && attempt.shift; }, get store() { return store; }, get result() { return result; } };
  loop();
})();
