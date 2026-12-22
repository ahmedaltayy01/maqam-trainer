// node test.js : checks the detector and the coach on made up voices with known answers.
const D = require('./detector.js'), C = require('./coach.js'), L = require('./data.js'), F = require('./fatiha.js');
let bad = 0; const say = (ok, m) => { if (!ok) bad++; console.log((ok ? 'pass ' : 'FAIL ') + m); };
const W = D.WINDOW, SR = 48000, HOME = 130;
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
  const l = D.listener(), out = []; for (let i = 0; i < 40; i++) l.push({ hz: 0, clear: 0, rms: 1e-5, options: [] }, i * 16.7 - 700); l.record();
  for (let i = 0; i + W <= sig.length; i += 800) l.push(D.detect(sig.subarray(i, i + W), SR), i / SR * 1000);
  const f = l.take(); return f.map((x) => ({ t: (x.at - f[0].at) / 1000, c: D.cents(x.hz, HOME), clear: x.clear, rms: x.rms }));
}
for (const noise of [0, 0.3, 0.8]) for (const hz of [85, 110, 146.8, 196, 262, 330]) {
  const e = frames(voice(() => hz, 0.6, noise)).map((f) => Math.abs(f.c - D.cents(hz, HOME))), w = D.median(e);
  say(e.length > 20 && w < 20, `detector ${hz} Hz, breath ${noise}: usual error ${w.toFixed(1)}`);
}
say(D.detect(new Float32Array(2048), SR).hz === 0, 'silence gives no pitch');
{ const b = new Float32Array(2048).map(() => (Math.random() - 0.5) * 0.2); say(D.detect(b, SR).hz === 0, 'plain noise gives no pitch'); }
const by = (id) => L.find((x) => x.id === id);
const sing = (l, change, stretch = 1, noise = 0.2, cut = 1) => C.review(frames(voice((t) => HOME * 2 ** (change(C.heightAt(l, t / stretch), t) / 1200), C.duration(l) * stretch * cut, noise)), l);
const line = (r) => `${r.score}, ${r.head} ${JSON.stringify(r.moves)}`;
let r;
for (const l of [...L, ...F.pieces]) for (const [up, size, slow] of [[0, 1, 1], [-400, 0.8, 1.3], [500, 1.2, 0.85]]) { r = sing(l, (c) => c * size + up, slow); say(r.passed && r.score >= 80, `${l.id} moved ${up}, size ${size}, pace ${slow}: ${line(r)}`); }
for (const l of [...L.filter((x) => !['hold', 'hijaz1'].includes(x.id)), F.pieces[0], F.pieces[3]]) { r = sing(l, () => 0); say(!r.passed && r.score < 70, `${l.id} on one flat pitch: ${line(r)}`); r = sing(l, (c) => -c); say(!r.passed && r.score < 60, `${l.id} upside down: ${line(r)}`); }
r = sing(by('hold'), (c, t) => 60 * Math.sin(2 * Math.PI * 5 * t)); say(/level/.test(r.head), `wobbly hold: ${r.head} ${r.shake}`);
say(!C.review([], by('hold')).ok, 'empty attempt handled');
{ const buf = voice(() => 130, 0.1, 0).subarray(0, W), t = process.hrtime.bigint(); for (let i = 0; i < 100; i++) D.detect(buf, SR); console.log('ms per reading', Number(process.hrtime.bigint() - t) / 1e8); }
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
