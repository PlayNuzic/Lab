// libs/random/sequence.js
// Ritme aleatori per als daus de les apps amb seqüències (reunió del SI del
// 20/11/2026): omple sempre tota la longitud i fa menys silencis que notes.

/**
 * Successió de notes i silencis que suma exactament `total` (pulsos o
 * subdivisions). La primera i l'última són notes i mai hi ha dos silencis
 * seguits; per tant, sempre hi ha menys silencis que notes.
 *
 * @param {number} total - longitud a omplir (enter ≥ 1)
 * @param {Object} [opts]
 * @param {number} [opts.maxDur=4] - durada màxima d'un esdeveniment (1 = un per pols)
 * @param {number[]} [opts.deck] - durades on triar, amb repeticions com a pes
 *   (p. ex. [1,1,1,2,2,3]); per defecte, d'1 a maxDur per igual
 * @param {number} [opts.restChance=0.2] - probabilitat de silenci després d'una nota
 * @param {Function} [opts.rng=Math.random]
 * @returns {Array<{ start: number, dur: number, rest: boolean }>}
 */
export function randomRhythm(total, { maxDur = 4, deck = null, restChance = 0.2, rng = Math.random } = {}) {
  const cards = deck ?? Array.from({ length: Math.max(1, maxDur) }, (_, i) => i + 1);
  const events = [];
  let pos = 0;
  while (pos < total) {
    const room = total - pos;
    const prev = events[events.length - 1];
    // Un silenci necessita una nota darrere (l'última és sempre nota).
    const rest = !!prev && !prev.rest && room > 1 && rng() < restChance;
    const fits = cards.filter(d => d <= (rest ? room - 1 : room));
    const dur = fits.length ? fits[Math.floor(rng() * fits.length)] : 1;
    events.push({ start: pos, dur, rest });
    pos += dur;
  }
  return events;
}
