// Ear training with real recitation. No microphone is needed here.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const ORDER = ['Hijaz', 'Ajam', 'Saba', 'Nahawand', 'Rast', 'Sikah', 'Bayati', 'Kurd']; // far apart first, the closest pair last
  const ABOUT = {
    Hijaz: 'One tiny step up from home, then a wide jump. That jump is the sound of Hijaz.',
    Ajam: 'Wide, even steps. It sounds open and bright.',
    Saba: 'Small steps crowded together, and the climb stops early. It sounds close to weeping.',
    Nahawand: 'A wide step up from home, then a small one. It sounds gentle and a little sad.',
    Rast: 'A wide step up from home, then one that is neither wide nor small. It sounds firm and dignified.',
    Sikah: 'Home sits between the usual steps, and the voice keeps circling close to it. It sounds warm and tender.',
    Bayati: 'The first step is in between, neither small nor wide. It sounds calm, and reciters often open with it.',
    Kurd: 'Close to Bayati, but the first step is smaller and leans on home. It sounds soft and emotional.'
  };
  // The first steps above home in each maqam, drawn as faint lines and never named.
  const LANES = { Hijaz: [110, 380, 500], Ajam: [200, 400, 500], Saba: [145, 300, 400], Nahawand: [200, 300, 500], Rast: [200, 345, 500], Sikah: [145, 345, 500], Bayati: [145, 300, 500], Kurd: [100, 300, 500] };
  const GAMES = [
    { id: 'move', title: 'Higher or lower', hint: 'You will hear two phrases with a breath between them. Is the second one higher or lower?', options: [['up', 'Second is higher'], ['down', 'Second is lower']] },
    { id: 'home', title: 'Home or hanging', hint: 'Home is the resting sound. At the end, does he come to rest on it, or does he leave you waiting?', options: [['home', 'He came home'], ['away', 'Left hanging']] },
    { id: 'meet', title: 'Meet the maqamat', hint: 'Press a maqam to hear it. Press it again for another reciter.' },
    { id: 'which', title: 'Which maqam', hint: 'Listen, then say which maqam it is. A new one joins when your ear is ready.' }
  ];
  const NEED = 8, OF = 10; // right answers out of the last ten before it gets harder
  let store, save, answered = () => {}, game = null, q = null, state = 'idle', said = null, options = [], introduce = [], recent = [], shown = null, turn = {}, isOpen = false, note = '', kind = '';
  // state: idle, loading, asking, answered, meeting

  const log = (g) => store.ear.filter((x) => x.g === g), last = (g, n) => log(g).slice(-n);
  const open = () => ORDER.slice(0, Math.max(2, Math.min(ORDER.length, store.earLevel || 2)));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function fresh(pool) { // not one of the last few
    const keep = Math.min(pool.length - 1, Math.ceil(pool.length * 0.6)), seen = recent.filter((id) => pool.some((p) => p.id === id)).slice(-keep), left = pool.filter((p) => !seen.includes(p.id));
    const item = pick(left.length ? left : pool); recent.push(item.id); if (recent.length > 80) recent.shift(); return item;
  }

  function choose() {
    said = null; note = '';
    if (game.id === 'which' && introduce.length) { const m = introduce.shift(); q = fresh(EAR.maqam.filter((x) => x.m === m)); return 'meeting'; }
    if (game.id === 'which') {
      // maqamat that were missed lately come up more often
      const names = open(), weight = names.map((m) => { const l = log('which').filter((x) => x.m === m).slice(-6); return 1 + 2 * (l.length ? l.filter((x) => !x.ok).length / l.length : 0.5); });
      let r = Math.random() * weight.reduce((a, b) => a + b, 0), i = 0; while ((r -= weight[i]) > 0 && i < names.length - 1) i++;
      const m = names[i]; q = fresh(EAR.maqam.filter((x) => x.m === m));
      const others = names.filter((x) => x !== m).sort(() => Math.random() - 0.5).slice(0, 3); options = ORDER.filter((x) => x === m || others.includes(x)).map((x) => [x, x]);
    } else {
      const want = pick(game.options)[0]; let pool = EAR[game.id].filter((x) => x.ans === want);
      if (game.id === 'move') { pool = pool.sort((a, b) => b.size - a.size); if (last('move', OF).filter((x) => x.ok).length < NEED) pool = pool.slice(0, Math.ceil(pool.length * 0.6)); } // big moves first
      q = fresh(pool); options = game.options;
    }
    return 'asking';
  }
  const right = () => game.id === 'which' ? q.m : q.ans;

  async function sound(item, after) {
    shown = item; state = 'loading'; page();
    try { if (!(await Reciter.play(EAR.urls[item.u], item.at, item.len))) return; }
    catch (e) {
      state = said ? 'answered' : 'idle';
      say(e && e.name === 'NotAllowedError' ? 'Press Play once more' : 'The recitation did not load', e && e.name === 'NotAllowedError' ? 'Your phone needs one more tap before it plays sound.' : 'Check your connection and press Play again. If it keeps happening, press Skip for another one.'); page(); return;
    }
    if (!isOpen) { Reciter.stop(); return; }
    state = after; page();
  }
  function next() {
    kind = choose();
    if (kind === 'meeting') { say('This is ' + q.m, ABOUT[q.m] + ' Listen, then press Next.'); sound(q, 'meeting'); }
    else { say('Listen', game.id === 'move' ? 'Compare the second phrase with the first.' : game.id === 'home' ? 'Wait for the very last sound.' : 'Answer as soon as you know.'); sound(q, 'asking'); }
  }
  function answer(a) {
    if (state !== 'asking' || said) return;
    const good = a === right(), names = open().length; said = a; state = 'answered';
    store.ear.push({ at: Date.now(), g: game.id, i: q.id, m: q.m, ok: good, said: a, n: names }); store.ear = store.ear.slice(-2000);
    let head, body;
    if (game.id === 'move') { head = (good ? 'Right, ' : 'Not this time, ') + (right() === 'up' ? 'it is higher' : 'it is lower'); body = good ? 'Look at the line, then hear it once more with your eyes closed.' : 'Look at where the second phrase sits, then press Hear it again and follow the line.'; }
    else if (game.id === 'home') { head = (good ? 'Right, ' : 'Not this time, ') + (right() === 'home' ? 'he came home' : 'he stopped above home'); body = right() === 'home' ? 'The last sound sits on the dark line. It feels finished.' : 'The last sound sits above the dark line, so the ear waits for more.'; }
    else {
      head = good ? 'Right, this is ' + q.m : 'This is ' + q.m + ', not ' + a; body = ABOUT[q.m] + (good ? '' : ' Press Hear ' + a + ' to compare the two.');
      const l = log('which').filter((x) => x.n === names).slice(-OF);
      if (names < ORDER.length && l.length >= OF && l.filter((x) => x.ok).length >= NEED) { store.earLevel = names + 1; const m = ORDER[names]; introduce = [m]; note = m; body = 'Your ear is ready for ' + m + '. Press Next to hear it.'; }
    }
    save(); say(head, body); page(); answered();
  }
  function example(m, like) { // another maqam, by the same reciter where there is one, so only the maqam changes
    const all = EAR.maqam.filter((x) => x.m === m), same = all.filter((x) => like && x.who === like.who); return fresh(same.length ? same : all);
  }
  function meet(m) {
    const all = EAR.maqam.filter((x) => x.m === m); turn[m] = ((turn[m] === undefined ? -1 : turn[m]) + 1) % all.length;
    // take turns between reciters instead of playing one man's clips in a row
    const by = []; const rest = all.slice(); while (rest.length) { const prev = by[by.length - 1], k = rest.findIndex((x) => !prev || x.who !== prev.who); by.push(rest.splice(Math.max(0, k), 1)[0]); }
    q = by[turn[m]]; said = null; say(m, ABOUT[m]); sound(q, 'meeting');
  }

  // ---- Page
  const say = (h, b) => { $('earHead').textContent = h; $('earBody').textContent = b; };
  function button(text, act, cls) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls || ''; b.onclick = act; return b; }
  function page() {
    const box = $('earAnswers'), quiz = game.id !== 'meet'; box.textContent = ''; box.hidden = false;
    if (!quiz) ORDER.forEach((m) => { const b = button(m, () => meet(m)); b.setAttribute('aria-pressed', !!(q && q.m === m)); box.append(b); });
    else if (q && kind === 'asking' && state !== 'idle') {
      options.forEach(([v, text]) => { const b = button(text, () => answer(v)); b.dataset.answer = v; b.disabled = state !== 'asking'; if (said) { if (v === right()) b.className = 'yes'; else if (v === said) b.className = 'no'; } box.append(b); });
    } else box.hidden = true;
    const c = $('earControls'); c.textContent = '';
    if (quiz) {
      if (state === 'idle') { c.append(button(q ? 'Play again' : 'Play', () => q ? sound(q, kind) : next(), 'primary')); if (q) c.append(button('Skip', next)); }
      else if (state === 'loading') { const b = button('Loading', null, 'primary'); b.disabled = true; c.append(b); if (kind === 'asking' && !said) c.append(button('Skip', next)); }
      else if (state === 'asking') { c.append(button('Play again', () => sound(q, 'asking')), button('Skip', next)); }
      else {
        c.append(button('Next', next, 'primary'), button('Hear it again', () => sound(q, state === 'meeting' ? 'meeting' : 'answered')));
        if (game.id === 'which' && said && said !== q.m && !note) c.append(button('Hear ' + said, () => { const e = example(said, q); say('This is ' + said, ABOUT[said] + ' Compare it with ' + q.m + ', then press Next.'); sound(e, 'answered'); }));
      }
    }
    c.hidden = !c.children.length;
    const told = shown && (state === 'answered' || state === 'meeting' || (state === 'loading' && (said || !quiz))), w = $('earWho'); w.textContent = '';
    if (told) { const a = document.createElement('a'), u = EAR.urls[shown.u]; a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = u.includes('mazameer') ? 'mazameer.com' : u.includes('qoranway') ? 'qoranway.com' : 'yaldosry.com'; if (a.textContent === 'yaldosry.com') a.href = 'https://yaldosry.com/taraweeh/' + u.match(/(\d+)\.mp3/)[1]; w.append(shown.who + (shown.src ? ', ' + shown.src : '') + ', from ', a); }
    else w.textContent = quiz ? 'The line appears after you answer.' : 'Pick one below.';
    const l = quiz ? last(game.id, OF) : [], today = store.ear.filter((x) => new Date(x.at).toDateString() === new Date().toDateString()).length;
    $('earProgress').textContent = !quiz ? '' : (l.length >= 5 ? l.filter((x) => x.ok).length + ' of your last ' + l.length + ' right. ' : '') + (today ? today + ' answered today.' : '') + (game.id === 'which' ? ' Maqamat so far: ' + open().join(', ') + '.' : '');
  }

  // ---- The line, drawn after the answer
  const cv = $('earChart'), g = cv.getContext('2d');
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1; if (!W) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    const t = Reciter.time(), quiz = game.id !== 'meet', told = shown && (state === 'answered' || state === 'meeting');
    if (!shown || !told) { // while listening: only how far along it is
      const len = shown ? shown.len : 1, x = (s) => 20 + s / len * (W - 40), y = H / 2; g.lineWidth = 8; g.strokeStyle = '#D3DFE3'; g.beginPath();
      if (shown && shown.cut && game.id === 'move') { g.moveTo(x(0), y); g.lineTo(x(shown.cut) - 9, y); g.moveTo(x(shown.cut) + 9, y); g.lineTo(x(len), y); } else { g.moveTo(20, y); g.lineTo(W - 20, y); } g.stroke();
      if (shown && shown.cut && game.id === 'move') { g.font = "500 14px 'Readex Pro', sans-serif"; g.fillStyle = '#45595E'; g.textAlign = 'left'; g.fillText('First', x(0), y - 16); g.fillText('Second', x(shown.cut) + 9, y - 16); }
      if (t !== null) { g.beginPath(); g.fillStyle = '#1D4F91'; g.arc(x(t), y, 10, 0, 7); g.fill(); }
      return;
    }
    const L = shown.line, len = shown.len, v = L.filter((c) => c !== null).sort((a, b) => a - b), base = game.id === 'move' ? null : 0;
    const lo = Math.min(base === null ? Infinity : -60, v[Math.floor(v.length * 0.02)]) - 50, hi = Math.max(base === null ? -Infinity : 540, v[Math.floor(v.length * 0.98)]) + 50;
    const x = (s) => 14 + s / len * (W - 28), y = (c) => H - 10 - (Math.max(lo, Math.min(hi, c)) - lo) / (hi - lo) * (H - 20);
    if (shown.m && base !== null) { g.setLineDash([2, 7]); g.lineWidth = 1.5; g.strokeStyle = '#B9C9CF'; LANES[shown.m].forEach((c) => { g.beginPath(); g.moveTo(4, y(c)); g.lineTo(W - 4, y(c)); g.stroke(); }); g.setLineDash([]); }
    if (base !== null) { g.lineWidth = 2; g.strokeStyle = '#10262B'; g.beginPath(); g.moveTo(4, y(0)); g.lineTo(W - 4, y(0)); g.stroke(); }
    if (shown.cut) { g.setLineDash([3, 7]); g.lineWidth = 2; g.strokeStyle = '#A9BBC1'; g.beginPath(); g.moveTo(x(shown.cut), 6); g.lineTo(x(shown.cut), H - 6); g.stroke(); g.setLineDash([]); }
    const path = (to, col, w) => { g.strokeStyle = col; g.lineWidth = w; let run = []; const end = () => { if (run.length > 2) { g.beginPath(); run.forEach((p, i) => { const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)], c = (a[1] + 2 * p[1] + b[1]) / 4; i ? g.lineTo(p[0], c) : g.moveTo(p[0], c); }); g.stroke(); } run = []; };
      for (let i = 0; i < L.length && i * EAR.step <= to; i++) { if (L[i] === null || (run.length && Math.abs(L[i] - L[i - 1]) > 700)) end(); if (L[i] !== null) run.push([x(i * EAR.step), y(L[i])]); } end(); };
    path(len, '#C4D9F2', 9); path(t === null ? len : t, '#1D4F91', 3);
    if (base !== null) { g.font = "500 14px 'Readex Pro', sans-serif"; g.textAlign = 'left'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.fillStyle = '#10262B'; const ly = Math.min(H - 4, y(0) + 18); g.strokeText('Home', 6, ly); g.fillText('Home', 6, ly); }
  }
  function loop() { if (!isOpen) return; requestAnimationFrame(loop); draw(); }

  root.Ear = {
    GAMES, ORDER,
    init(s, f, t) { store = s; save = f; if (t) answered = t; if (!Array.isArray(store.ear)) store.ear = []; },
    open(id) {
      Reciter.stop(); game = GAMES.find((x) => x.id === id) || GAMES[0]; q = shown = said = null; options = []; state = 'idle'; note = kind = '';
      introduce = game.id === 'which' && !log('which').length ? ORDER.slice(0, 2) : [];
      $('earTitle').textContent = game.title; $('earHint').textContent = game.hint; $('ear').hidden = false;
      say(game.id === 'meet' ? 'Real reciters, one maqam at a time' : 'Press Play', game.id === 'meet' ? 'Notice how far the voice steps when it leaves home. That is what tells the maqamat apart.' : introduce.length ? 'You start with Hijaz and Ajam. You will hear each one named first.' : 'It is real recitation. Listen as often as you like before you answer.');
      page(); if (!isOpen) { isOpen = true; loop(); }
    },
    close() { if (!isOpen) return; isOpen = false; Reciter.stop(); $('ear').hidden = true; },
    get now() { return { state, q, said, options, shown }; }
  };
})(this);
