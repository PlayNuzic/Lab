/**
 * @jest-environment jsdom
 */
import { describe, test, expect, beforeEach } from '@jest/globals';
import { alignColumns, placeAlignedCell, followPlanoColumns } from '../aligned-editor.js';

// jsdom no fa layout: cada element porta el rectangle que li posem.
function withRect(el, { left, width }) {
  el.getBoundingClientRect = () => ({ left, right: left + width, width, top: 0, bottom: 20, height: 20 });
  return el;
}

describe('alignColumns', () => {
  test('reparteix la tira en columnes iguals', () => {
    const cells = document.createElement('div');
    alignColumns(cells, 8);
    expect(cells.classList.contains('aligned-editor__cells')).toBe(true);
    expect(cells.style.gridTemplateColumns).toBe('repeat(8, 1fr)');
    expect(cells.style.getPropertyValue('--aligned-step')).toBe('calc(100% / 8)');
  });
});

describe('placeAlignedCell', () => {
  test('la casella comença a la columna del seu pols i n\'ocupa la durada', () => {
    const cell = document.createElement('input');
    placeAlignedCell(cell, 3, 2);
    expect(cell.classList.contains('aligned-editor__cell')).toBe(true);
    expect(cell.style.gridColumn).toBe('4 / span 2');
    expect(cell.style.getPropertyValue('--aligned-span')).toBe('2');
  });

  test('per defecte ocupa una columna', () => {
    const cell = document.createElement('input');
    placeAlignedCell(cell, 0);
    expect(cell.style.gridColumn).toBe('1 / span 1');
  });
});

describe('followPlanoColumns', () => {
  let view, track, matrix, scroller;

  beforeEach(() => {
    document.body.innerHTML = '';
    view = document.createElement('div');
    track = document.createElement('div');
    view.appendChild(track);
    matrix = document.createElement('div');
    scroller = document.createElement('div');
    scroller.appendChild(matrix);
    document.body.append(scroller, view);
    matrix.style.gridTemplateColumns = '50px 50px 50px 50px';
  });

  test('copia les columnes de la matriu i es posa a sota de la part visible', () => {
    withRect(view, { left: 60, width: 400 });
    withRect(matrix, { left: 107, width: 200 }); // 7px de marge dins del plànol
    withRect(scroller, { left: 100, width: 150 });
    Object.defineProperty(scroller, 'clientWidth', { value: 150 });

    followPlanoColumns(track, { matrix, scroller });

    expect(track.style.gridTemplateColumns).toBe('50px 50px 50px 50px');
    expect(track.style.width).toBe('200px');
    expect(track.style.getPropertyValue('--aligned-col-w')).toBe('50px');
    expect(view.classList.contains('aligned-editor__view')).toBe(true);
    expect(view.style.marginLeft).toBe('40px');   // 100 (plànol) − 60 (on queia)
    expect(view.style.width).toBe('150px');
    expect(track.style.marginLeft).toBe('7px');
    expect(track.style.transform).toBe('translateX(0px)');
  });

  test('segueix l\'scroll horitzontal del plànol', () => {
    withRect(view, { left: 100, width: 150 });
    withRect(matrix, { left: 100, width: 200 });
    withRect(scroller, { left: 100, width: 150 });
    let scrollLeft = 0;
    Object.defineProperty(scroller, 'scrollLeft', { get: () => scrollLeft });

    followPlanoColumns(track, { matrix, scroller });
    scrollLeft = 50;
    scroller.dispatchEvent(new Event('scroll'));

    expect(track.style.transform).toBe('translateX(-50px)');
  });

  test('sense scroll, la finestra és la mateixa matriu (fr resolts en px)', () => {
    matrix.style.gridTemplateColumns = '25.5px 25.5px';
    withRect(view, { left: 60, width: 300 });
    withRect(matrix, { left: 60, width: 51 });
    Object.defineProperty(matrix, 'clientWidth', { value: 51 });

    followPlanoColumns(track, { matrix });

    expect(track.style.width).toBe('51px');
    expect(view.style.marginLeft).toBe('0px');
    expect(track.style.marginLeft).toBe('0px');
    expect(track.style.transform).toBe('');
  });

  test('destroy deixa de seguir l\'scroll', () => {
    withRect(view, { left: 0, width: 100 });
    withRect(matrix, { left: 0, width: 200 });
    withRect(scroller, { left: 0, width: 100 });
    let scrollLeft = 0;
    Object.defineProperty(scroller, 'scrollLeft', { get: () => scrollLeft });

    const ctrl = followPlanoColumns(track, { matrix, scroller });
    ctrl.destroy();
    scrollLeft = 30;
    scroller.dispatchEvent(new Event('scroll'));

    expect(track.style.transform).toBe('translateX(0px)');
  });
});
