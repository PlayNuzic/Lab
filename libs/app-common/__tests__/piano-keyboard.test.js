/**
 * @jest-environment jsdom
 */
import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { createPianoKeyboard, keyLayout } from '../piano-keyboard.js';

const span = (keys, midi) => {
  const k = keys.find((x) => x.midi === midi);
  return [k.from, k.to];
};

describe('keyLayout', () => {
  test('una octava de do a si: negres d\'un semitò, blanques fins a mitja negra', () => {
    const keys = keyLayout(60, 71);
    expect(keys).toHaveLength(12);
    expect(keys.filter((k) => k.black).map((k) => k.midi)).toEqual([61, 63, 66, 68, 70]);
    expect(span(keys, 60)).toEqual([0, 1.5]);     // do: la vora de baix és el rang
    expect(span(keys, 61)).toEqual([1, 2]);       // do♯: just la seva fila
    expect(span(keys, 62)).toEqual([1.5, 3.5]);   // re: entre dues negres
    expect(span(keys, 64)).toEqual([3.5, 5]);     // mi
    expect(span(keys, 65)).toEqual([5, 6.5]);     // fa
    expect(span(keys, 71)).toEqual([10.5, 12]);   // si: la vora de dalt és el rang
  });

  test('les blanques cobreixen tot el rang sense forats ni encavalcaments', () => {
    for (const [low, high] of [[60, 71], [60, 72], [60, 83], [61, 70], [36, 48]]) {
      const whites = keyLayout(low, high).filter((k) => !k.black);
      const total = high - low + 1;
      // Si el rang comença o acaba en una negra, aquell mig semitò és només seu.
      const start = keyLayout(low, high)[0].black ? 0.5 : 0;
      const end = keyLayout(low, high).at(-1).black ? total - 0.5 : total;
      expect(whites[0].from).toBe(start);
      expect(whites.at(-1).to).toBe(end);
      whites.slice(1).forEach((w, i) => expect(w.from).toBe(whites[i].to));
    }
  });

  test('una negra a la vora no surt del rang', () => {
    const keys = keyLayout(61, 63);   // do♯, re, re♯
    expect(span(keys, 61)).toEqual([0, 1]);
    expect(span(keys, 62)).toEqual([0.5, 2.5]);
    expect(span(keys, 63)).toEqual([2, 3]);
  });
});

describe('createPianoKeyboard', () => {
  let container;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });
  afterEach(() => {
    container.remove();
    jest.useRealTimers();
  });

  const keyEl = (kb, midi) => kb.element.querySelector(`[data-midi="${midi}"]`);

  test('vertical: una tecla per semitò, posada en % des de baix', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    expect(container.contains(kb.element)).toBe(true);
    expect(kb.element.classList.contains('piano-keyboard--vertical')).toBe(true);
    expect(kb.element.querySelectorAll('.piano-key')).toHaveLength(12);
    expect(kb.element.querySelectorAll('.piano-key--black')).toHaveLength(5);
    const re = keyEl(kb, 62);
    expect(parseFloat(re.style.bottom)).toBeCloseTo((1.5 / 12) * 100);
    expect(parseFloat(re.style.height)).toBeCloseTo((2 / 12) * 100);
    expect(re.style.left).toBe('');
    expect(kb.element.getAttribute('aria-hidden')).toBe('true');
  });

  test('horitzontal: posada en % des de l\'esquerra', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 83, orientation: 'horizontal' });
    expect(kb.element.classList.contains('piano-keyboard--horizontal')).toBe(true);
    expect(kb.element.querySelectorAll('.piano-key')).toHaveLength(24);
    const fa = keyEl(kb, 65);
    expect(parseFloat(fa.style.left)).toBeCloseTo((5 / 24) * 100);
    expect(parseFloat(fa.style.width)).toBeCloseTo((1.5 / 24) * 100);
    expect(fa.style.bottom).toBe('');
  });

  test('només la tecla que toca la vora greu porta piano-key--first', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 72 });
    const first = kb.element.querySelectorAll('.piano-key--first');
    expect([...first].map((k) => Number(k.dataset.midi))).toEqual([60]);
  });

  test('setLit il·lumina les notes donades i apaga la resta', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 83, orientation: 'horizontal' });
    kb.setLit([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(kb.element.querySelectorAll('.is-lit')).toHaveLength(8);
    expect(keyEl(kb, 61).classList.contains('is-lit')).toBe(false);
    kb.setLit([62, 64, 66]);
    expect([...kb.element.querySelectorAll('.is-lit')].map((k) => Number(k.dataset.midi)))
      .toEqual([62, 64, 66]);
    kb.setLit();
    expect(kb.element.querySelectorAll('.is-lit')).toHaveLength(0);
  });

  test('press marca la tecla durant ms; repetir-la allarga el temps', () => {
    jest.useFakeTimers();
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    kb.press(64, 300);
    expect(keyEl(kb, 64).classList.contains('is-pressed')).toBe(true);
    jest.advanceTimersByTime(200);
    kb.press(64, 300);                 // el temporitzador vell no l'ha d'apagar
    jest.advanceTimersByTime(200);
    expect(keyEl(kb, 64).classList.contains('is-pressed')).toBe(true);
    jest.advanceTimersByTime(100);
    expect(keyEl(kb, 64).classList.contains('is-pressed')).toBe(false);
    expect(() => kb.press(90)).not.toThrow();   // fora del rang
  });

  test('release deixa anar totes les tecles', () => {
    jest.useFakeTimers();
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    kb.press(60, 1000);
    kb.press(66, 1000);
    kb.release();
    expect(kb.element.querySelectorAll('.is-pressed')).toHaveLength(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('clic en una tecla crida onKeyClick amb el seu MIDI', () => {
    const onKeyClick = jest.fn();
    const kb = createPianoKeyboard({ container, low: 60, high: 71, onKeyClick });
    expect(kb.element.classList.contains('is-clickable')).toBe(true);
    keyEl(kb, 63).click();
    keyEl(kb, 60).click();
    expect(onKeyClick.mock.calls).toEqual([[63], [60]]);
  });

  test('sense onKeyClick no és clicable', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    expect(kb.element.classList.contains('is-clickable')).toBe(false);
    expect(() => keyEl(kb, 60).click()).not.toThrow();
  });

  test('setRange refà les tecles i manté les il·luminades', () => {
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    kb.setLit([72]);
    kb.setRange(60, 72);
    expect(kb.element.querySelectorAll('.piano-key')).toHaveLength(13);
    expect(keyEl(kb, 72).classList.contains('is-lit')).toBe(true);
    expect(parseFloat(keyEl(kb, 71).style.height)).toBeCloseTo((1.5 / 13) * 100);  // si, sota el do
    expect(parseFloat(keyEl(kb, 72).style.height)).toBeCloseTo((1 / 13) * 100);    // do de dalt
  });

  test('destroy treu el teclat i els temporitzadors', () => {
    jest.useFakeTimers();
    const kb = createPianoKeyboard({ container, low: 60, high: 71 });
    kb.press(60, 1000);
    kb.destroy();
    expect(container.contains(kb.element)).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });
});
