/**
 * @jest-environment jsdom
 */
import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { selectOnEntry } from '../select-on-entry.js';

// jsdom no enfoca amb el ratolí: el clic d'entrar es fa com al navegador
// (mousedown → focus → mouseup → click), amb el cursor posat on s'ha clicat.
function press(el, { focus = true } = {}) {
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  el.dispatchEvent(down);
  if (focus) {
    el.focus();
    if (typeof el.selectionStart === 'number') el.setSelectionRange(1, 1);
  }
  const up = new MouseEvent('mouseup', { bubbles: true, cancelable: true });
  el.dispatchEvent(up);
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  return up;
}

function field(attrs = {}) {
  const el = document.createElement('input');
  Object.assign(el, { type: 'text', value: '4.3' }, attrs);
  document.body.appendChild(el);
  return el;
}

const selectedAll = el => el.selectionStart === 0 && el.selectionEnd === el.value.length;

describe('selectOnEntry', () => {
  let remove;

  beforeEach(() => {
    document.body.innerHTML = '';
    remove = selectOnEntry();
  });

  afterEach(() => remove());

  test('el clic que entra a la casella en selecciona tot el valor', () => {
    const el = field();
    const up = press(el);
    expect(up.defaultPrevented).toBe(true);   // el navegador no hi posa el cursor
    expect(selectedAll(el)).toBe(true);
  });

  test('un segon clic dins de la casella activa hi posa el cursor', () => {
    const el = field();
    press(el);
    const up = press(el);
    expect(up.defaultPrevented).toBe(false);
    expect(el.selectionStart).toBe(1);
    expect(el.selectionEnd).toBe(1);
  });

  test('el doble clic ho selecciona tot', () => {
    const el = field({ value: '-8' });
    el.focus();
    el.setSelectionRange(1, 2);
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(selectedAll(el)).toBe(true);
  });

  test('també els camps numèrics (BPM, fracció…)', () => {
    const el = field({ type: 'number', value: '60' });
    let selected = false;
    el.select = () => { selected = true; };
    const up = press(el);
    expect(up.defaultPrevented).toBe(true);
    expect(selected).toBe(true);
  });

  test('les caselles de només lectura i les que no són de text no canvien', () => {
    for (const el of [field({ readOnly: true }), field({ type: 'checkbox' })]) {
      const up = press(el);
      expect(up.defaultPrevented).toBe(false);
    }
  });

  test('si el clic no hi entra (una app li treu el focus), no fa res', () => {
    const el = field();
    const up = press(el, { focus: false });
    expect(up.defaultPrevented).toBe(false);
  });

  test("s'activa una sola vegada per document", () => {
    expect(selectOnEntry()).toBe(remove);
  });

  test('un cop tret, el clic torna a ser el del navegador', () => {
    remove();
    const el = field();
    const up = press(el);
    expect(up.defaultPrevented).toBe(false);
    expect(el.selectionStart).toBe(1);
    remove = selectOnEntry();
  });
});
