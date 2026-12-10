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
  let row, view, track, matrix, container;

  function newMatrix(columns) {
    const m = document.createElement('div');
    m.className = 'plano-matrix';
    m.style.gridTemplateColumns = columns;
    return m;
  }

  beforeEach(() => {
    document.body.innerHTML = '';
    row = withRect(document.createElement('div'), { left: 0, width: 500 });
    view = document.createElement('div');
    track = document.createElement('div');
    view.appendChild(track);
    row.appendChild(view);
    container = document.createElement('div');
    matrix = newMatrix('50px 50px 50px 50px');
    container.appendChild(matrix);
    document.body.append(container, row);
  });

  test('copia les columnes de la matriu i es posa a sota de la part visible', () => {
    withRect(view, { left: 60, width: 400 });
    withRect(matrix, { left: 107, width: 200 }); // 7px de marge dins del plànol
    withRect(container, { left: 100, width: 150 });
    Object.defineProperty(container, 'clientWidth', { value: 150 });

    followPlanoColumns(track, container);

    expect(track.style.gridTemplateColumns).toBe('50px 50px 50px 50px');
    expect(track.style.width).toBe('200px');
    expect(track.style.getPropertyValue('--aligned-col-w')).toBe('50px');
    expect(view.classList.contains('aligned-editor__view')).toBe(true);
    expect(view.style.marginLeft).toBe('40px');   // 100 (plànol) − 60 (on queia)
    expect(view.style.width).toBe('150px');
    expect(row.style.getPropertyValue('--aligned-label-w')).toBe('100px'); // de la fila al plànol
    expect(track.style.marginLeft).toBe('7px');
    expect(track.style.transform).toBe('translateX(0px)');
  });

  test('segueix l\'scroll horitzontal del plànol', () => {
    withRect(view, { left: 100, width: 150 });
    withRect(matrix, { left: 100, width: 200 });
    withRect(container, { left: 100, width: 150 });
    let scrollLeft = 0;
    Object.defineProperty(container, 'scrollLeft', { get: () => scrollLeft });

    followPlanoColumns(track, container);
    scrollLeft = 50;
    container.dispatchEvent(new Event('scroll'));

    expect(track.style.transform).toBe('translateX(-50px)');
  });

  test('columnes fr: la mateixa plantilla sobre el mateix ample que la matriu', () => {
    matrix.style.gridTemplateColumns = 'repeat(72, 1fr)';
    withRect(view, { left: 60, width: 300 });
    withRect(matrix, { left: 60, width: 477.5 });
    withRect(container, { left: 60, width: 477.5 });
    Object.defineProperty(container, 'clientWidth', { value: 477 });

    followPlanoColumns(track, container);

    expect(track.style.gridTemplateColumns).toBe('repeat(72, 1fr)');
    expect(track.style.width).toBe('477.5px');
    expect(view.style.marginLeft).toBe('0px');
    expect(track.style.marginLeft).toBe('0px');
  });

  test('quan el plànol es torna a dibuixar, agafa les columnes noves', async () => {
    [view, matrix, container].forEach(el => withRect(el, { left: 0, width: 200 }));
    followPlanoColumns(track, container);

    const redrawn = withRect(newMatrix('40px 40px 40px'), { left: 0, width: 120 });
    container.replaceChildren(redrawn);
    await Promise.resolve(); // el MutationObserver avisa en una microtasca

    expect(track.style.gridTemplateColumns).toBe('40px 40px 40px');
    expect(track.style.width).toBe('120px');
  });

  test('una casella amb el focus fora de la part visible fa fer scroll al plànol', () => {
    [view, matrix, container].forEach(el => withRect(el, { left: 0, width: 100 }));
    Object.defineProperty(container, 'clientWidth', { value: 100 });
    let scrollLeft = 0;
    Object.defineProperty(container, 'scrollLeft', {
      get: () => scrollLeft, set: v => { scrollLeft = v; }
    });
    followPlanoColumns(track, container);

    const cell = document.createElement('input');
    track.appendChild(cell);
    withRect(track, { left: 0, width: 200 });
    withRect(cell, { left: 150, width: 50 }); // columna 4, fora (0-100 es veu)
    cell.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(scrollLeft).toBe(100);

    withRect(cell, { left: 0, width: 50 });   // columna 1, ara fora per l'esquerra
    cell.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(scrollLeft).toBe(0);
  });

  test('destroy deixa de seguir l\'scroll', () => {
    [view, matrix].forEach(el => withRect(el, { left: 0, width: 200 }));
    withRect(container, { left: 0, width: 100 });
    let scrollLeft = 0;
    Object.defineProperty(container, 'scrollLeft', { get: () => scrollLeft });

    const ctrl = followPlanoColumns(track, container);
    ctrl.destroy();
    scrollLeft = 30;
    container.dispatchEvent(new Event('scroll'));

    expect(track.style.transform).toBe('translateX(0px)');
  });
});
