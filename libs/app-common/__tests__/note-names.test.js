/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals';
import { noteName, renderNoteNames, setNoteNamesScale, showNoteNames } from '../note-names.js';
import { createSoundline } from '../soundline.js';
import { getNoteSpelling, getKeySignature, isSymmetricScale, scaleSemis } from '../../scales/index.js';

// El pentagrama carrega VexFlow, que jsdom no pot; aquí només en cal l'escriptura.
jest.unstable_mockModule('../../vendor/vexflow/entry/vexflow-nuzic.js', () => ({ KeySignature: class {} }));
const { midiSequenceToChromaticParts, midiToPartsByKeySig, parseKeySignatureArray } = await import('../../notation/helpers.js');

const names = (root) => Array.from(root.querySelectorAll('.note-name')).map((el) => el.textContent);
const html = document.documentElement;

afterEach(() => {
  setNoteNamesScale();
  showNoteNames(true);
  document.body.innerHTML = '';
});

describe('noteName', () => {
  it('sense escala, dona el solfeig amb sostinguts, a qualsevol octava', () => {
    expect([60, 61, 68, 71, 72].map(noteName)).toEqual(['do', 'do♯', 'sol♯', 'si', 'do']);
    expect(noteName(0)).toBe('do');
    expect(noteName(-1)).toBe('si');
  });

  it('sense un enter no hi ha nom', () => {
    expect([undefined, null, NaN, '60', 1.5].map(noteName)).toEqual(['', '', '', '', '']);
  });
});

// Els valors són els de la Nova App (prova_noms_de_nota.cpp).
describe('♯ o ♭ segons l\'escala', () => {
  const chromatic = (scaleId, root) => {
    setNoteNamesScale({ scaleId, root });
    return Array.from({ length: 12 }, (_, pc) => noteName(pc)).join(' ');
  };

  it('amb do, les notes de fora de l\'escala van amb bemolls', () => {
    const flats = 'do re♭ re mi♭ mi fa sol♭ sol la♭ la si♭ si';
    expect(chromatic('DIAT', 0)).toBe(flats);
    expect(chromatic('ARMme', 0)).toBe(flats);
    expect(chromatic('ACUS', 0)).toBe('do re♭ re mi♭ mi fa fa♯ sol la♭ la si♭ si');
  });

  it('amb una altra tònica, porten el signe de l\'armadura', () => {
    expect(chromatic('DIAT', 7)).toBe('do do♯ re re♯ mi fa fa♯ sol sol♯ la la♯ si');
    expect(chromatic('DIAT', 5)).toBe('do re♭ re mi♭ mi fa sol♭ sol la♭ la si♭ si');
  });

  it('cada grau té la seva lletra: en fa♯ major, la 5 és mi♯', () => {
    expect(chromatic('DIAT', 6)).toBe('do do♯ re re♯ mi mi♯ fa♯ sol sol♯ la la♯ si');
    expect(chromatic('ARMme', 8)).toContain('do♭');
  });

  it('si l\'armadura barreja signes mana el que més surt, i en un empat, la tònica', () => {
    expect(chromatic('ARMme', 7)).toBe('do re♭ re mi♭ mi fa fa♯ sol la♭ la si♭ si');
    expect(chromatic('ARMme', 2)).toBe('do do♯ re re♯ mi fa fa♯ sol sol♯ la si♭ si');
  });

  it('escriu el mateix que el pentagrama, a totes les escales i tòniques', () => {
    ['DIAT', 'ACUS', 'ARMme', 'ARMma', 'PENT', 'CROM', 'OCT', 'HEX', 'TON'].forEach((scaleId) => {
      for (let root = 0; root < 12; root++) {
        const midis = [...scaleSemis(scaleId), 12].map((semi) => 60 + root + semi);
        const signature = parseKeySignatureArray(getKeySignature(scaleId, root));
        const staff = isSymmetricScale(scaleId)
          ? midiSequenceToChromaticParts(midis, signature)
          : midis.map((midi) => midiToPartsByKeySig(midi, signature));
        const spelling = getNoteSpelling(scaleId, root);
        expect([scaleId, root, ...midis.map((midi) => spelling[midi % 12].letter + spelling[midi % 12].sign)])
          .toEqual([scaleId, root, ...staff.map(({ key, accidental }) => key[0] + accidental.replace(/[n♮]/, ''))]);
      }
    });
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
    setNoteNamesScale({ semitones: 2 });
    expect(names(host)).toEqual(['re', 'do♯']);
    renderNoteNames(host, [{ midi: 64, top: '0%' }]);
    expect(names(host)).toEqual(['fa♯']);
  });

  it('un mode s\'escriu amb la tònica de la seva escala mare', () => {
    renderNoteNames(host, [0, 2, 3, 5, 7, 8, 10].map((semi) => ({ midi: 60 + semi, top: '0%' })));
    setNoteNamesScale({ scaleId: 'DIAT', root: 3 });   // do menor natural = mi♭ major
    expect(names(host)).toEqual(['do', 're', 'mi♭', 'fa', 'sol', 'la♭', 'si♭']);
    setNoteNamesScale({ scaleId: 'DIAT', root: 4, semitones: 1 });   // do♯ menor natural = mi major
    expect(names(host)).toEqual(['do♯', 're♯', 'mi', 'fa♯', 'sol♯', 'la', 'si']);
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
