// Long held sounds from difficult voices: rough, very quiet, uneven. The line must stay on, at the right height.
const D = require('./detector.js'), SR = 48000, WIN = D.WINDOW || 2048;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const VOWELS = { aah: [700, 1150], eeh: [300, 2300], ooh: [330, 800], mmm: [250, 1000] };
function held({ hz = 120, vowel = 'aah', double = 0, jitter = 0, shimmer = 0, breath = 0.2, level = 0.05, secs = 3 }) {
  const n = secs * SR, x = new Float32Array(n), [f1, f2] = VOWELS[vowel]; let ph = 0, k = 0, j = 1, a = 1, d = 0;
  for (let i = 0; i < n; i++) {
    ph += hz * j / SR; if (ph >= 1) { ph -= 1; k++; j = 1 + jitter * 2 * rnd(); a = 1 + shimmer * 2 * rnd(); d = Math.max(0, Math.min(1, d + 0.25 * rnd() * 2)); }
    const p = 2 * Math.PI * ph; let v = 0;
    for (let h = 1; h <= 22; h++) { const f = h * hz; v += Math.sin(p * h) / h * (0.4 + 4 * Math.exp(-(((f - f1) / 130) ** 2)) + 2 * Math.exp(-(((f - f2) / 200) ** 2))); }
    x[i] = v * a * (k % 2 ? 1 - double * d : 1) + breath * 3 * rnd();
  }
  let e = 0; for (const v of x) e += v * v; const g = level / Math.sqrt(e / n); return x.map((v) => v * g);
}
function run(x, hz) {
  const tr = D.listener(); let on = 0, all = 0, wrong = 0, cl = 0;
  for (let i = 0; i + WIN <= x.length; i += 800) { all++; for (const f of tr.push(D.detect(x.subarray(i, i + WIN), SR), i / SR * 1000)) { on++; cl += f.clear; if (hz && Math.abs(D.cents(f.hz, hz)) > 80) wrong++; } }
  return { clear: (cl / Math.max(1, on)).toFixed(3), on: Math.round(100 * on / all), wrong: Math.round(100 * wrong / Math.max(1, on)) };
}
let bad = 0; const cases = [
  ['clear aah', {}], ['mmm', { vowel: 'mmm' }], ['eeh', { vowel: 'eeh' }], ['ooh', { vowel: 'ooh', hz: 150 }],
  ['quiet phone', { level: 0.0015 }], ['very quiet phone', { level: 0.0008, vowel: 'mmm' }],
  ['raspy', { jitter: 0.02, shimmer: 0.2, breath: 0.8 }], ['raspy, uneven pulses', { jitter: 0.015, shimmer: 0.15, double: 0.6, breath: 0.5 }],
  ['very raspy (extreme)', { min: 80, slack: 25,  jitter: 0.03, shimmer: 0.3, double: 0.7, breath: 1 }], ['raspy low', { hz: 90, jitter: 0.02, double: 0.5, breath: 0.6 }],
  ['raspy eeh', { vowel: 'eeh', jitter: 0.02, double: 0.6, breath: 0.6 }], ['raspy quiet', { jitter: 0.02, shimmer: 0.2, double: 0.5, breath: 0.6, level: 0.0015 }]
];
for (const [name, o] of cases) { const r = run(held(o), o.hz || 120), ok = r.on >= (o.min || 93) && r.wrong <= (o.slack || 3); if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', name, 'line on', r.on + '%', 'wrong height', r.wrong + '%', 'clearness', r.clear); }
{ const x = new Float32Array(3 * SR); let y = 0; for (let i = 0; i < x.length; i++) { y = 0.97 * y + rnd() * 0.004; x[i] = y; } const r = run(x), ok = r.on <= 5; if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', 'room noise stays blank', r.on + '%'); }
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
