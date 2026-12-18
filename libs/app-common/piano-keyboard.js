// libs/app-common/piano-keyboard.js
// Teclat de piano (reunió del SI 20/11/2026, Fase 5): una tecla per semitò, amb
// la geometria d'un piano roll. Les tecles negres ocupen just la seva fila (o
// columna) i les blanques s'estenen fins a la meitat de les negres veïnes (do,
// mi, fa i si fan 1,5 semitons; re, sol i la, 2). Així cada tecla queda alineada
// amb el número de la línia sonora que té al costat. Posicions en %, com la
// línia sonora: s'adapta sol a l'alçada o l'amplada del contenidor.
// Estils: piano-keyboard.css (les apps l'importen des del seu styles.css).

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (midi) => BLACK.has(((midi % 12) + 12) % 12);

/**
 * Tram que ocupa cada tecla, en semitons des de la vora greu del teclat.
 * Pur (sense DOM), per als tests.
 * @param {number} low - MIDI de la tecla més greu
 * @param {number} high - MIDI de la tecla més aguda
 * @returns {Array<{midi: number, black: boolean, from: number, to: number}>}
 */
export function keyLayout(low, high) {
  const total = high - low + 1;
  const keys = [];
  for (let midi = low; midi <= high; midi++) {
    const i = midi - low;
    const black = isBlack(midi);
    // Una blanca s'endinsa mitja fila a cada negra veïna (retallada al rang).
    const from = black || !isBlack(midi - 1) ? i : Math.max(0, i - 0.5);
    const to = black || !isBlack(midi + 1) ? i + 1 : Math.min(total, i + 1.5);
    keys.push({ midi, black, from, to });
  }
  return keys;
}

/**
 * Crea un teclat de piano.
 * @param {Object} options
 * @param {HTMLElement} options.container - On es posa el teclat
 * @param {number} options.low - MIDI de la tecla de baix (o de l'esquerra)
 * @param {number} options.high - MIDI de la tecla de dalt (o de la dreta)
 * @param {'vertical'|'horizontal'} [options.orientation='vertical'] - Vertical: greus a
 *   baix i les negres a l'esquerra. Horitzontal: greus a l'esquerra i les negres a dalt.
 * @param {Function} [options.onKeyClick] - `(midi) => {}` en clicar una tecla
 * @returns {{element: HTMLElement, setLit: Function, press: Function, release: Function,
 *   setRange: Function, destroy: Function}}
 */
export function createPianoKeyboard({ container, low, high, orientation = 'vertical', onKeyClick } = {}) {
  const element = document.createElement('div');
  element.className = `piano-keyboard piano-keyboard--${orientation}`;
  element.classList.toggle('is-clickable', !!onKeyClick);
  // Repeteix els números de la línia sonora, que ja són clicables i accessibles.
  element.setAttribute('aria-hidden', 'true');
  container.appendChild(element);

  const keys = new Map();       // midi → tecla
  const timers = new Map();     // midi → temporitzador de press()
  let lit = new Set();

  function build() {
    release();
    element.replaceChildren();
    keys.clear();
    const total = high - low + 1;
    for (const { midi, black, from, to } of keyLayout(low, high)) {
      const key = document.createElement('div');
      key.className = `piano-key piano-key--${black ? 'black' : 'white'}`;
      key.dataset.midi = midi;
      const start = `${(from / total) * 100}%`;
      const size = `${((to - from) / total) * 100}%`;
      if (orientation === 'vertical') {
        key.style.bottom = start;
        key.style.height = size;
      } else {
        key.style.left = start;
        key.style.width = size;
      }
      if (from === 0) key.classList.add('piano-key--first');   // la vora ja la fa el marc
      if (lit.has(midi)) key.classList.add('is-lit');
      if (onKeyClick) key.addEventListener('click', () => onKeyClick(midi));
      keys.set(midi, key);
      element.appendChild(key);
    }
  }

  /** Deixa anar totes les tecles marcades amb press(). */
  function release() {
    timers.forEach(clearTimeout);
    timers.clear();
    keys.forEach((key) => key.classList.remove('is-pressed'));
  }

  build();

  return {
    element,

    /** Il·lumina aquestes tecles (les notes d'una escala) i apaga la resta. */
    setLit(midis = []) {
      lit = new Set(midis);
      keys.forEach((key, midi) => key.classList.toggle('is-lit', lit.has(midi)));
    },

    /** Marca la tecla que sona durant `ms` mil·lisegons (fora del rang, no fa res). */
    press(midi, ms = 300) {
      const key = keys.get(midi);
      if (!key) return;
      clearTimeout(timers.get(midi));
      key.classList.add('is-pressed');
      timers.set(midi, setTimeout(() => {
        key.classList.remove('is-pressed');
        timers.delete(midi);
      }, ms));
    },

    release,

    /** Canvia el rang (per exemple, en canviar de registre). Les il·luminades es mantenen. */
    setRange(newLow, newHigh) {
      low = newLow;
      high = newHigh;
      build();
    },

    destroy() {
      release();
      element.remove();
    },
  };
}
