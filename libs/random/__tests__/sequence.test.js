import { randomRhythm } from '../sequence.js';

// Comprova les regles del dau (reunió del SI 20/11/2026) en una seqüència.
function checkRules(events, total) {
  expect(events.reduce((sum, e) => sum + e.dur, 0)).toBe(total);   // omple fins al final
  expect(events[0].rest).toBe(false);                                // comença amb nota
  expect(events[events.length - 1].rest).toBe(false);                // acaba amb nota
  events.forEach((e, i) => {
    if (i === 0) return;
    expect(e.start).toBe(events[i - 1].start + events[i - 1].dur);   // sense forats
    expect(e.rest && events[i - 1].rest).toBe(false);                // mai dos silencis seguits
  });
  const rests = events.filter(e => e.rest).length;
  expect(rests).toBeLessThan(events.length - rests);                 // menys silencis que notes
}

describe('randomRhythm', () => {
  test.each([
    ['un per pols (App12)', 8, { maxDur: 1 }],
    ['un per pols (App25)', 12, { maxDur: 1 }],
    ['iT fins a 8 (App15)', 8, { maxDur: 8 }],
    ['N-iT (App20)', 28, { maxDur: 4 }],
    ['subdivisions (App34)', 72, { maxDur: 12 }],
    ['durades amb pes (App11A)', 8, { deck: [1, 1, 1, 1, 1, 1, 2, 2, 2, 3], restChance: 0.25 }],
    ['silencis sempre que es pugui', 10, { maxDur: 2, restChance: 1 }],
  ])('%s: compleix les regles', (_, total, opts) => {
    for (let k = 0; k < 300; k++) checkRules(randomRhythm(total, opts), total);
  });

  test('longituds mínimes: una sola nota', () => {
    expect(randomRhythm(1)).toEqual([{ start: 0, dur: 1, rest: false }]);
    expect(randomRhythm(2, { maxDur: 1, restChance: 1 }).map(e => e.rest)).toEqual([false, false]);
  });

  test('sense silencis si restChance és 0', () => {
    for (let k = 0; k < 100; k++) {
      expect(randomRhythm(16, { restChance: 0 }).some(e => e.rest)).toBe(false);
    }
  });

  test('rng injectable: mateixa llavor, mateixa seqüència', () => {
    const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
    expect(randomRhythm(12, { rng: seeded() })).toEqual(randomRhythm(12, { rng: seeded() }));
  });
});
