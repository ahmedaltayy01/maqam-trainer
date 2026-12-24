// The Today page and the bar that leads through the parts of the daily plan.
(function (root) {
  const $ = (id) => document.getElementById(id);
  let store, save, go, about, on = -1; // on: the part being practised, -1 while he is browsing on his own

  function plan() { if (!Plan.fits(store.plan, Date.now())) { store.plan = Plan.make(store, Date.now()); save(); } return store.plan; }
  function begin(i) { on = i; go(store.plan.steps[i].id); }
  function start() {
    let p = plan(); if (Plan.finished(store, p)) p = store.plan = Plan.make(store, Date.now()); // another round
    let i = Plan.next(store, p); if (i < 0) { p.skip = []; i = Plan.next(store, p); } save(); begin(i);
  }
  function forward() { const i = Plan.next(store, store.plan, on); if (i < 0) { on = -1; go('today'); } else begin(i); }
  function skip() { if (!store.plan.skip.includes(on)) store.plan.skip.push(on); save(); forward(); }
  const unit = (s, n) => s.k === 'ear' ? (n === 1 ? 'answer' : 'answers') : (n === 1 ? 'try' : 'tries');

  // ---- The bar above an exercise
  function bar() {
    const box = $('part'); box.hidden = on < 0; $('lessons').classList.toggle('away', on >= 0); $('maqams').classList.toggle('away', on >= 0); if (on < 0) return;
    const p = store.plan, s = p.steps[on], n = Plan.count(store, p, on), done = n >= s.need, last = Plan.next(store, p, on) < 0;
    $('partName').textContent = 'Part ' + (on + 1) + ' of ' + p.steps.length + (done ? ' done' : ''); $('partCount').textContent = n + ' of ' + s.need + ' ' + unit(s, s.need);
    const dots = $('partDots'); dots.textContent = ''; p.steps.forEach((_, i) => { const d = document.createElement('i'); d.className = Plan.done(store, p, i) ? 'full' : i === on ? 'now' : ''; dots.append(d); });
    const b = $('partNext'); b.textContent = done ? (last ? 'Finish' : 'Next part') : 'Skip'; b.classList.toggle('primary', done); b.onclick = done ? forward : skip;
  }

  // ---- The page
  function page() {
    const p = plan(), all = Plan.finished(store, p), list = $('parts'); list.textContent = '';
    const any = p.steps.some((_, i) => Plan.count(store, p, i) > 0);
    $('todayTitle').textContent = all ? 'Done for today' : 'Today';
    $('todayHint').textContent = all ? summary(p) : 'Five short parts, about ten minutes. Your ear first, then your voice.';
    p.steps.forEach((s, i) => {
      const a = about(s.id), n = Plan.count(store, p, i), done = n >= s.need, li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = done ? 'done' : '';
      const mark = document.createElement('span'), name = document.createElement('span'), kind = document.createElement('small'), count = document.createElement('span');
      mark.className = 'mark'; mark.textContent = done ? '✓' : i + 1; name.className = 'name'; kind.textContent = a.group; name.append(a.title, kind); count.className = 'count'; count.textContent = done ? 'Done' : p.skip.includes(i) && !n ? 'Skipped' : n + ' of ' + s.need;
      b.append(mark, name, count); b.onclick = () => begin(i); li.append(b); list.append(li);
    });
    $('todayGo').textContent = all ? 'Do another round' : any ? 'Continue' : 'Start'; $('todayGo').onclick = start;
    week();
  }
  function summary(p) {
    const v = store.log.filter((l) => l.v >= 7 && l.at >= p.since), e = store.ear.filter((x) => x.at >= p.since), bits = [];
    if (v.length) bits.push(v.filter((l) => l.passed).length + ' of ' + v.length + ' voice tries had the right movement'); if (e.length) bits.push(e.filter((x) => x.ok).length + ' of ' + e.length + ' ear answers were right');
    return 'Today ' + bits.join(' and ') + '. Next time your voice works on ' + about(Plan.nextOf(store, Plan.PATH)).title + '.';
  }
  function week() {
    const w = Plan.week(store, Date.now()), d = $('week'), row = (a, b) => { const x = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; x.append(t, v); d.append(x); };
    d.textContent = ''; const of = (a, b) => b ? a + ' of ' + b : 'None yet';
    if (!w.now.days) { $('weekText').textContent = 'The numbers appear after your first part.'; return; }
    row('Days practised', w.now.days + ' of 7'); row('Voice, right movement', of(w.now.right, w.now.voice)); row('Ear, right answers', of(w.now.heard, w.now.ear));
    const s = Plan.streak(store, Date.now()), b = w.before, old = [];
    if (b.voice) old.push(b.right + ' of ' + b.voice + ' for your voice'); if (b.ear) old.push(b.heard + ' of ' + b.ear + ' for your ear');
    $('weekText').textContent = (s > 1 ? s + ' days in a row. ' : '') + (old.length ? 'The week before: ' + old.join(' and ') + '.' : '');
  }

  root.Today = {
    init(o) { ({ store, save, go, about } = o); },
    // Every page change comes through here. Leaving the exercise of the current part means he is browsing.
    moved(id) { if (on >= 0 && store.plan.steps[on].id !== id) on = -1; $('today').hidden = id !== 'today'; if (id === 'today') page(); bar(); },
    update: bar
  };
})(this);
