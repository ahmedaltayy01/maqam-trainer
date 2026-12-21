// Lessons as data. c = height above home (never shown to the learner), d = seconds held.
// Hijaz heights are starting values; Sprint 2 replaces them with heights measured from the reciter.
(function (root) {
  const HOME = { c: 0, d: 1.1, name: 'home' };
  const SMALL = { c: 110, d: 1.1, name: 'the small step' };
  const LEAP = { c: 380, d: 1.2, name: 'the leap' };
  const TOP = { c: 500, d: 1.4, name: 'the top step' };
  const LESSONS = [
    { id: 'hold', mode: 'lab', title: 'Hold home steady', hint: 'One long, level sound. Say aah.', steps: [{ c: 0, d: 3.5, name: 'home' }] },
    { id: 'slide', mode: 'lab', title: 'Slide up, then hold', hint: 'Start at home, rise once, stay there.', steps: [HOME, { c: 500, d: 2.4, name: 'the top' }] },
    { id: 'down', mode: 'lab', title: 'Come down to home', hint: 'Start high, then land gently on home.', steps: [{ c: 500, d: 1.2, name: 'the top' }, { c: 0, d: 2.2, name: 'home' }] },
    { id: 'hijaz1', mode: 'hijaz', title: 'The small step', hint: 'Hijaz begins by barely leaving home.', steps: [HOME, { ...SMALL, d: 2 }] },
    { id: 'hijaz2', mode: 'hijaz', title: 'The leap', hint: 'Small step, then the wide jump that makes it Hijaz.', steps: [HOME, SMALL, { ...LEAP, d: 2 }] },
    { id: 'hijaz3', mode: 'hijaz', title: 'All the way up', hint: 'Small step, leap, then settle on the top step.', steps: [HOME, SMALL, LEAP, { ...TOP, d: 1.8 }] },
    { id: 'hijaz4', mode: 'hijaz', title: 'Return home', hint: 'From the top, fall back through the leap to home.', steps: [{ ...TOP, d: 1 }, { ...LEAP, d: 0.9 }, { ...SMALL, d: 0.9 }, { ...HOME, d: 1.6 }] }
  ];
  if (typeof module !== 'undefined') module.exports = LESSONS; else root.LESSONS = LESSONS;
})(this);
