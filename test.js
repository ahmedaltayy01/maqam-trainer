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
  const fr = []; let t0 = -1;
  for (let i = 0; i + W <= sig.length; i += 800) { const r = D.detect(sig.subarray(i, i + W), SR); if (r.hz) { const t = i / SR; if (t0 < 0) t0 = t; fr.push({ t: t - t0, c: D.cents(r.hz, HOME), clear: r.clear, rms: r.rms }); } }
  return fr;
}
for (const noise of [0, 0.3, 0.8]) for (const hz of [85, 110, 146.8, 196, 262, 330]) {
  const e = frames(voice(() => hz, 0.6, noise)).map((f) => Math.abs(f.c - D.cents(hz, HOME))), w = Math.max(...e);
  say(e.length > 20 && w < 20, `detector ${hz} Hz, breath ${noise}: worst error ${w.toFixed(1)}`);
}
say(D.detect(new Float32Array(2048), SR).hz === 0, 'silence gives no pitch');
{ const b = new Float32Array(2048).map(() => (Math.random() - 0.5) * 0.2); say(D.detect(b, SR).hz === 0, 'plain noise gives no pitch'); }
const by = (id) => L.find((x) => x.id === id);
const sing = (l, change, stretch = 1, noise = 0.2, cut = 1) => C.review(frames(voice((t) => HOME * 2 ** (change(C.heightAt(l, t / stretch), t) / 1200), C.duration(l) * stretch * cut, noise)), l);
for (const l of L) { const r = sing(l, (c) => c); say(r.score >= 95 && r.head === 'That was right', `${l.id} perfect: ${r.score}, ${r.head} ${r.errs}`); }
let r = sing(by('hijaz2'), (c) => c, 1.4); say(r.score >= 95, `slow singer not punished: ${r.score}`);
r = sing(by('hijaz2'), (c) => c > 110 ? 110 + (c - 110) * 0.6 : c); say(/leap wider/.test(r.head), `short leap: ${r.head} ${r.errs}`);
r = sing(by('hijaz1'), (c) => c * 1.8); say(/smaller/.test(r.head), `small step too big: ${r.head} ${r.errs}`);
r = sing(by('slide'), (c, t) => c + (t > 2 ? 45 * Math.sin(2 * Math.PI * 5 * t) : 0)); say(r.mark && r.mark.text === 'Shaking', `shaking: ${r.head} ${r.shake}`);
r = sing(by('hold'), (c) => c, 1, 0.2, 0.5); say(/last/.test(r.head), `ran out of breath: ${r.head}`);
r = sing(by('slide'), () => 0); say(r.score < 60 && /higher/.test(r.head), `never moved: ${r.score} ${r.head} ${r.errs}`);
r = sing(by('slide'), (c) => c - 70 * (c / 500)); say(/higher/.test(r.head), `slightly low top: ${r.head} ${r.errs}`);
// Reciting with al-Dossari: any starting height, slower or faster, must be fine; a wrong shape must be caught.
for (const p of F.pieces) for (const [up, slow] of [[-300, 1], [250, 1.25], [0, 0.85]]) { const q = sing(p, (c) => c + up, slow); say(q.score >= 88 && !/wider|higher|Come down|smaller|Find|Land/.test(q.head), `${p.id} from ${up}, pace ${slow}: ${q.score}, ${q.head} ${q.errs}`); }
r = sing(F.pieces[0], (c) => c > 60 ? c * 0.55 : c); say(r.score < 90 && r.mark, `ayah 2 with a small leap: ${r.score}, ${r.head} ${r.errs}`);
r = sing(F.pieces[0], () => 0); say(r.score < 80, `ayah 2 on one flat pitch: ${r.score}, ${r.head} ${r.errs}`);
{ const log = Array.from({ length: 10 }, () => ({ shake: 28, clear: 0.86 })), me = C.normal(log), v = C.review(frames(voice((x) => HOME * 2 ** (24 * 1.2 * Math.sin(2 * Math.PI * 5 * x) / 1200), 3.5, 0.2)), by('hold'), me); say(me.shake === 28 && v.facts.tone === 'Clearer than usual', `learns what is normal: ${JSON.stringify(me)} ${v.facts.tone}, ${v.facts.steady}`); say(!C.normal(log.slice(0, 3)).shake, 'says nothing until it knows the voice'); }
say(!C.review([], by('hold')).ok, 'empty attempt handled');
// Real voices slip at the moment they change pitch: weak first harmonic or uneven pulses for a few hundredths of a second.
{
  const steps = [0, 270, 480, 750, 1030, 1400, 700, 0], hold = 0.7, move = 0.07, n = Math.floor(steps.length * hold * SR), sig = new Float32Array(n); let ph = 0;
  const at = (x) => { const i = Math.min(steps.length - 1, Math.floor(x / hold)), u = x - i * hold; return i && u < move ? steps[i - 1] + (steps[i] - steps[i - 1]) * u / move : steps[i]; };
  for (let i = 0; i < n; i++) {
    const x = i / SR, k = Math.floor(x / hold), u = x - k * hold, f = 110 * 2 ** (at(x) / 1200); ph += 2 * Math.PI * f / SR; let v = 0;
    const thin = k % 2 && u < 0.09, rough = k && !(k % 2) && u < 0.09;
    for (let h = 1; h <= 16; h++) v += Math.sin(ph * h) / h * (thin && h % 2 ? 0.12 : 1);
    if (rough) v *= 1 + 0.75 * Math.sin(ph / 2);
    sig[i] = 0.05 * (v + (Math.random() - 0.5) * 1.2);
  }
  const tr = D.tracker(), oldSlips = [], newSlips = []; let kept = 0, all = 0;
  for (let i = 0; i + W <= n; i += 800) {
    const now = i / SR * 1000, r = D.detect(sig.subarray(i, i + W), SR); all++;
    const off = (hz, ms) => Math.min(...[0, 10, 20, 30, 45, 60].map((d) => Math.abs(D.cents(hz, 110) - at((ms + d) / 1000))));
    if (r.hz && off(r.hz, now) > 250) oldSlips.push(i);
    for (const f of tr.push(r, now)) { kept++; if (off(f.hz, f.at) > 250) newSlips.push(Math.round(f.at) + ':' + Math.round(D.cents(f.hz, 110))); }
  }
  say(oldSlips.length > 3, `test voice does make the raw detector slip: ${oldSlips.length} times`);
  say(newSlips.length === 0, `tracker removes every slip: ${newSlips.length} left ${newSlips}`);
  say(kept / all > 0.9, `tracker keeps the voice: ${Math.round(100 * kept / all)}% of readings`);
}
const t = process.hrtime.bigint(); const buf = voice(() => 130, 0.1, 0).subarray(0, 2048); for (let i = 0; i < 100; i++) D.detect(buf, SR);
console.log('ms per reading', Number(process.hrtime.bigint() - t) / 1e8);
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
