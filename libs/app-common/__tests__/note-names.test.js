/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals';
import { noteName, renderNoteNames, setNoteNamesTransposition, showNoteNames } from '../note-names.js';
import { createSoundline } from '../soundline.js';

const names = (root) => Array.from(root.querySelectorAll('.note-name')).map((el) => el.textContent);
const html = document.documentElement;

afterEach(() => {
  setNoteNamesTransposition(0);
  showNoteNames(true);
  document.body.innerHTML = '';
});

describe('noteName', () => {
  it('dona el solfeig amb sostinguts, a qualsevol octava', () => {
    expect([60, 61, 68, 71, 72].map(noteName)).toEqual(['do', 'do♯', 'sol♯', 'si', 'do']);
    expect(noteName(0)).toBe('do');
    expect(noteName(-1)).toBe('si');
  });

  it('sense un enter no hi ha nom', () => {
    expect([undefined, null, NaN, '60', 1.5].map(noteName)).toEqual(['', '', '', '', '']);
  });
});

describe('renderNoteNames', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  it('posa cada nom a l\'alçada de la seva fila', () => {
    renderNoteNames(host, [{ midi: 61, top: '25%' }, { midi: 60, top: '75%' }]);
    expect(names(host)).toEqual(['do♯', 'do']);
    expect(host.querySelectorAll('.note-name')[0].style.top).toBe('25%');
  });

  it('redibuixar no en deixa dues, i sense files la treu', () => {
    renderNoteNames(host, [{ midi: 60, top: '0%' }]);
    renderNoteNames(host, [{ midi: 62, top: '0%' }]);
    expect(host.querySelectorAll('.note-names')).toHaveLength(1);
    expect(names(host)).toEqual(['re']);
    renderNoteNames(host, []);
    expect(host.querySelector('.note-names')).toBeNull();
  });

  it('la transposició canvia els noms visibles i els que es dibuixin després', () => {
    renderNoteNames(host, [{ midi: 60, top: '0%' }, { midi: 71, top: '0%' }]);
    setNoteNamesTransposition(2);
    expect(names(host)).toEqual(['re', 'do♯']);
    renderNoteNames(host, [{ midi: 64, top: '0%' }]);
    expect(names(host)).toEqual(['fa♯']);
  });
});

describe('línia sonora (createSoundline)', () => {
  const mount = (options) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return createSoundline({ container, ...options });
  };

  it('té el nom de cada número, a la mateixa alçada', () => {
    const { element } = mount({});
    expect(names(element)).toEqual(['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si']);
    expect(element.querySelectorAll('.note-name')[3].style.top)
      .toBe(element.querySelector('.soundline-number[data-note="3"]').style.top);
  });

  it('a les escales només en porten els graus, també en canviar d\'escala', () => {
    const soundline = mount({ visibleNotes: [0, 2, 4], labelFormatter: (i) => [0, 2, 4].indexOf(i) });
    expect(names(soundline.element)).toEqual(['do', 're', 'mi']);
    soundline.setVisibleNotes([0, 3], (i) => [0, 3].indexOf(i));
    expect(names(soundline.element)).toEqual(['do', 're♯']);
  });

  it('sense etiquetes (App18 sense registre) no hi ha franja', () => {
    const { element } = mount({ labelFormatter: () => '' });
    expect(element.querySelector('.note-names')).toBeNull();
  });
});

describe('nuzicNoteNames (consola)', () => {
  it('amaga els noms, ho recorda i els torna a ensenyar', () => {
    window.nuzicNoteNames(false);
    expect(html.dataset.noteNames).toBe('off');
    expect(localStorage.getItem('nuzic-note-names')).toBe('off');
    window.nuzicNoteNames(true);
    expect(html.dataset.noteNames).toBeUndefined();
    expect(localStorage.getItem('nuzic-note-names')).toBeNull();
  });

  it('segueix el canvi fet en un altre document (el SI i les seves apps) i avisa del canvi d\'amplada', () => {
    const onResize = jest.fn();
    window.addEventListener('resize', onResize);
    localStorage.setItem('nuzic-note-names', 'off');
    window.dispatchEvent(new StorageEvent('storage', { key: 'una-altra-cosa' }));
    expect(html.dataset.noteNames).toBeUndefined();
    expect(onResize).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: 'nuzic-note-names' }));
    expect(html.dataset.noteNames).toBe('off');
    expect(onResize).toHaveBeenCalledTimes(1);
    window.removeEventListener('resize', onResize);
  });
});
