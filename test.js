// node test.js : checks the detector and the coach on made up voices with known answers.
const D = require('./detector.js'), C = require('./coach.js'), L = require('./data.js');
let bad = 0; const say = (ok, m) => { if (!ok) bad++; console.log((ok ? 'pass ' : 'FAIL ') + m); };
const SR = 48000, HOME = 130;
// A voice: 18 harmonics shaped like an open vowel, with breath noise.
function voice(hzAt, secs, noise) {
  const n = Math.floor(secs * SR), out = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const f = hzAt(i / SR); ph += 2 * Math.PI * f / SR; let v = 0;
    for (let h = 1; h <= 18; h++) { const x = h * f; v += Math.sin(ph * h) * (1 / h) * (1 + 3 * Math.exp(-(((x - 700) / 200) ** 2)) + 2 * Math.exp(-(((x - 1150) / 250) ** 2))); }
    out[i] = 0.05 * (v + noise * (Math.random() * 2 - 1) * 1.7);
  }
  return out;
}
function frames(sig) {
  const fr = []; let t0 = -1;
  for (let i = 0; i + 2048 <= sig.length; i += 800) { const r = D.detect(sig.subarray(i, i + 2048), SR); if (r.hz) { const t = i / SR; if (t0 < 0) t0 = t; fr.push({ t: t - t0, c: D.cents(r.hz, HOME), clear: r.clear, rms: r.rms }); } }
  return fr;
}
for (const noise of [0, 0.3, 0.8]) for (const hz of [85, 110, 146.8, 196, 262, 330]) {
  const e = frames(voice(() => hz, 0.6, noise)).map((f) => Math.abs(f.c - D.cents(hz, HOME))), w = Math.max(...e);
  say(e.length > 20 && w < 20, `detector ${hz} Hz, breath ${noise}: worst error ${w.toFixed(1)}`);
}
say(D.detect(new Float32Array(2048), SR).hz === 0, 'silence gives no pitch');
{ const b = new Float32Array(2048).map(() => (Math.random() - 0.5) * 0.2); say(D.detect(b, SR).hz === 0, 'plain noise gives no pitch'); }
const by = (id) => L.find((x) => x.id === id);
const sing = (l, change, stretch = 1, noise = 0.2, cut = 1) => C.review(frames(voice((t) => HOME * 2 ** (change(C.heightAt(l.steps, t / stretch), t) / 1200), C.duration(l.steps) * stretch * cut, noise)), l);
for (const l of L) { const r = sing(l, (c) => c); say(r.score >= 95 && r.head === 'That was right', `${l.id} perfect: ${r.score}, ${r.head} ${r.errs}`); }
let r = sing(by('hijaz2'), (c) => c, 1.4); say(r.score >= 95, `slow singer not punished: ${r.score}`);
r = sing(by('hijaz2'), (c) => c > 110 ? 110 + (c - 110) * 0.6 : c); say(/leap wider/.test(r.head), `short leap: ${r.head} ${r.errs}`);
r = sing(by('hijaz1'), (c) => c * 1.8); say(/smaller/.test(r.head), `small step too big: ${r.head} ${r.errs}`);
r = sing(by('slide'), (c, t) => c + (t > 2 ? 45 * Math.sin(2 * Math.PI * 5 * t) : 0)); say(r.mark && r.mark.text === 'Shaking', `shaking: ${r.head} ${r.shake}`);
r = sing(by('hold'), (c) => c, 1, 0.2, 0.5); say(/last/.test(r.head), `ran out of breath: ${r.head}`);
r = sing(by('slide'), () => 0); say(r.score < 60 && /higher/.test(r.head), `never moved: ${r.score} ${r.head} ${r.errs}`);
r = sing(by('slide'), (c) => c - 70 * (c / 500)); say(/higher/.test(r.head), `slightly low top: ${r.head} ${r.errs}`);
say(!C.review([], by('hold')).ok, 'empty attempt handled');
const t = process.hrtime.bigint(); const buf = voice(() => 130, 0.1, 0).subarray(0, 2048); for (let i = 0; i < 100; i++) D.detect(buf, SR);
console.log('ms per reading', Number(process.hrtime.bigint() - t) / 1e8);
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
