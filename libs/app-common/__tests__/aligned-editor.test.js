/**
 * @jest-environment jsdom
 */
import { describe, test, expect, beforeEach } from '@jest/globals';
import {
  alignColumns, placeAlignedCell, placeAtPoint, placeAt, spreadPoints, pickPointOnTrack,
  followPlanoColumns, followTimeline
} from '../aligned-editor.js';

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

describe('placeAtPoint / placeAt', () => {
  test('un punt de la línia: la casella hi va centrada, amb l\'ample donat', () => {
    const cell = document.createElement('input');
    placeAtPoint(cell, 0.25, 0.05);
    expect(cell.classList.contains('aligned-editor__cell--point')).toBe(true);
    expect(cell.style.left).toBe('25%');
    expect(cell.style.width).toBe('5%');
  });

  test('spreadPoints: cada punt s\'eixampla fins a mig camí dels veïns, mai menys del seu ample', () => {
    const [a, b, c, col, none] = spreadPoints([
      { point: 0.1, width: 0.05 },
      { point: 0.2, width: 0.05 },     // veí a 0.1 i a 0.22
      { point: 0.22, width: 0.05 },    // massa a prop: es queda el seu ample
      { start: 2, span: 1 },
      null
    ]);
    expect(a.width).toBeCloseTo(0.1);
    expect(a.span).toBeCloseTo(2);
    expect(b.width).toBeCloseTo(0.05);
    expect(c.width).toBeCloseTo(0.05);
    expect(col).toEqual({ start: 2, span: 1 });
    expect(none).toBeNull();
    expect(spreadPoints([{ point: 0.5, width: 0.05 }])[0].width).toBe(1); // sol: el CSS el limita
  });

  test('placeAt tria columnes o punt segons el que rep', () => {
    const span = document.createElement('input');
    const point = document.createElement('input');
    placeAt(span, { start: 2, span: 3 });
    placeAt(point, { point: 0.5, width: 0.1 });
    expect(span.style.gridColumn).toBe('3 / span 3');
    expect(point.style.left).toBe('50%');
  });
});

describe('pickPointOnTrack', () => {
  // Tira de 1000 px a x=100; llocs de 0.1 d'ample. Posat: 0.3 (casella
  // eixamplada fins a 0.2 de cada costat). Lliures: 0.1, 0.2 i 0.5.
  let track, cell, taken, picked, pointer;

  const at = (frac) => 100 + frac * 1000;
  const fire = (type, target, clientX) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
    target.dispatchEvent(e);
    return e;
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    track = withRect(document.createElement('div'), { left: 100, width: 1000 });
    cell = document.createElement('input');
    placeAtPoint(cell, 0.3, 0.2, 2);
    track.appendChild(cell);
    document.body.appendChild(track);
    taken = new Set(['0.3']);
    picked = [];
    const free = () => [0.1, 0.2, 0.3, 0.5]
      .filter(p => !taken.has(String(p)))
      .map(p => ({ point: p, width: 0.1, label: String(p), pick: () => picked.push(p) }));
    pointer = pickPointOnTrack(track, free);
  });

  test('en passar pel lloc d\'un punt lliure s\'hi veu el seu valor en fantasma', () => {
    fire('pointermove', track, at(0.52));
    const ghost = track.querySelector('.aligned-editor__ghost');
    expect(ghost).not.toBeNull();
    expect(ghost.textContent).toBe('0.5');
    expect(ghost.style.left).toBe('50%');
    expect(track.classList.contains('is-picking')).toBe(true);
    fire('pointerleave', track, at(0.52));
    expect(track.querySelector('.aligned-editor__ghost')).toBeNull();
    expect(track.classList.contains('is-picking')).toBe(false);
  });

  test('un clic al lloc lliure hi posa el punt', () => {
    fire('click', track, at(0.49));
    expect(picked).toEqual([0.5]);
  });

  test('fora de tot lloc lliure no fa res', () => {
    fire('pointermove', track, at(0.8));
    fire('click', track, at(0.8));
    expect(track.querySelector('.aligned-editor__ghost')).toBeNull();
    expect(picked).toEqual([]);
  });

  test('al lloc d\'un punt posat, el clic és de la seva casella (s\'edita)', () => {
    const down = fire('mousedown', cell, at(0.31));
    fire('click', cell, at(0.31));
    expect(down.defaultPrevented).toBe(false);
    expect(picked).toEqual([]);
  });

  test('el tros d\'un lloc lliure que tapa la casella veïna eixamplada també el posa', () => {
    fire('pointermove', cell, at(0.21));
    expect(track.querySelector('.aligned-editor__ghost')?.textContent).toBe('0.2');
    const down = fire('mousedown', cell, at(0.21));
    expect(down.defaultPrevented).toBe(true);    // la casella no agafa el focus
    fire('click', cell, at(0.21));
    expect(picked).toEqual([0.2]);
  });

  test('una casella a mig escriure es desa abans de posar el punt', () => {
    const order = [];
    cell.addEventListener('blur', () => { order.push('blur'); taken.add('0.5'); });
    cell.focus();
    fire('click', track, at(0.5));
    expect(order).toEqual(['blur']);
    expect(picked).toEqual([]);                  // l'edició ja ha ocupat el lloc
  });

  test('destroy treu els escoltadors', () => {
    pointer.destroy();
    fire('click', track, at(0.5));
    expect(picked).toEqual([]);
  });
});

describe('followTimeline', () => {
  let view, track, timeline;

  beforeEach(() => {
    document.body.innerHTML = '';
    view = document.createElement('div');
    track = document.createElement('div');
    view.appendChild(track);
    timeline = document.createElement('section');
    document.body.append(timeline, view);
  });

  test('la tira ocupa el tram de la línia del pols 0 al final, en columnes iguals', () => {
    withRect(view, { left: 60, width: 880 });
    withRect(timeline, { left: 80, width: 840 });

    followTimeline(track, timeline, () => ({ columns: 48 }));

    expect(view.classList.contains('aligned-editor__line')).toBe(true);
    expect(track.style.gridTemplateColumns).toBe('repeat(48, minmax(0, 1fr))');
    expect(track.style.width).toBe('840px');
    expect(track.style.marginLeft).toBe('20px');
    expect(track.style.getPropertyValue('--aligned-col-w')).toBe('17.5px');
  });

  test('to < 1: les columnes no arriben al final de la línia', () => {
    withRect(view, { left: 0, width: 400 });
    withRect(timeline, { left: 0, width: 400 });
    followTimeline(track, timeline, () => ({ columns: 3, to: 0.75 }));
    expect(track.style.width).toBe('300px');
    expect(track.style.getPropertyValue('--aligned-step')).toBe('100px');
  });

  test('update() agafa les columnes noves', () => {
    withRect(view, { left: 0, width: 400 });
    withRect(timeline, { left: 0, width: 400 });
    let columns = 8;
    const ctrl = followTimeline(track, timeline, () => ({ columns }));
    columns = 16;
    ctrl.update();
    expect(track.style.gridTemplateColumns).toBe('repeat(16, minmax(0, 1fr))');
    expect(track.style.getPropertyValue('--aligned-col-w')).toBe('25px');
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
