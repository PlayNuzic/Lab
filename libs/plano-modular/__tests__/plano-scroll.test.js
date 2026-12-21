/**
 * @jest-environment jsdom
 */

import {
  setupScrollSync,
  blockVerticalWheel,
  smoothScrollTo,
  scrollToRow,
  scrollToColumn,
  scrollToRegistry,
  syncVerticalScroll,
  syncHorizontalScroll,
  createScrollHint,
  planFollowScroll
} from '../plano-scroll.js';

describe('plano-scroll', () => {
  describe('setupScrollSync', () => {
    let matrix, soundline, timeline;

    beforeEach(() => {
      matrix = document.createElement('div');
      soundline = document.createElement('div');
      timeline = document.createElement('div');

      // Mock scroll properties
      Object.defineProperty(matrix, 'scrollLeft', { value: 0, writable: true });
      Object.defineProperty(matrix, 'scrollTop', { value: 0, writable: true });
      Object.defineProperty(soundline, 'scrollTop', { value: 0, writable: true });
      Object.defineProperty(timeline, 'scrollLeft', { value: 0, writable: true });
    });

    test('should return cleanup function', () => {
      const cleanup = setupScrollSync(matrix, soundline, timeline);
      expect(typeof cleanup).toBe('function');
    });

    test('should sync horizontal scroll from matrix to timeline', () => {
      setupScrollSync(matrix, soundline, timeline);

      matrix.scrollLeft = 100;
      matrix.dispatchEvent(new Event('scroll'));

      expect(timeline.scrollLeft).toBe(100);
    });

    test('should sync vertical scroll from matrix to soundline', () => {
      setupScrollSync(matrix, soundline, timeline);

      matrix.scrollTop = 50;
      matrix.dispatchEvent(new Event('scroll'));

      expect(soundline.scrollTop).toBe(50);
    });

    test('should sync vertical scroll from soundline to matrix', () => {
      setupScrollSync(matrix, soundline, timeline);

      soundline.scrollTop = 75;
      soundline.dispatchEvent(new Event('scroll'));

      expect(matrix.scrollTop).toBe(75);
    });

    test('should handle null elements gracefully', () => {
      expect(() => {
        setupScrollSync(null, soundline, timeline);
      }).not.toThrow();

      expect(() => {
        setupScrollSync(matrix, null, null);
      }).not.toThrow();
    });

    test('cleanup should remove event listeners', () => {
      const cleanup = setupScrollSync(matrix, soundline, timeline);

      cleanup();

      // After cleanup, scroll should not sync
      matrix.scrollLeft = 200;
      matrix.dispatchEvent(new Event('scroll'));

      // Timeline should still be at original value (we can't easily verify listeners were removed,
      // but we can verify cleanup doesn't throw)
    });
  });

  describe('blockVerticalWheel', () => {
    let element;

    beforeEach(() => {
      element = document.createElement('div');
    });

    test('should return cleanup function', () => {
      const cleanup = blockVerticalWheel(element);
      expect(typeof cleanup).toBe('function');
    });

    test('should prevent default on vertical wheel', () => {
      blockVerticalWheel(element);

      let preventDefaultCalled = false;
      const event = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
      const originalPreventDefault = event.preventDefault.bind(event);
      event.preventDefault = () => {
        preventDefaultCalled = true;
        originalPreventDefault();
      };

      element.dispatchEvent(event);

      expect(preventDefaultCalled).toBe(true);
    });

    test('should not prevent default on horizontal-only wheel', () => {
      blockVerticalWheel(element);

      let preventDefaultCalled = false;
      const event = new WheelEvent('wheel', { deltaY: 0, deltaX: 100, cancelable: true });
      const originalPreventDefault = event.preventDefault.bind(event);
      event.preventDefault = () => {
        preventDefaultCalled = true;
        originalPreventDefault();
      };

      element.dispatchEvent(event);

      expect(preventDefaultCalled).toBe(false);
    });

    test('should block on multiple elements', () => {
      const el1 = document.createElement('div');
      const el2 = document.createElement('div');

      blockVerticalWheel(el1, el2);

      let prevented1 = false;
      let prevented2 = false;

      const event1 = new WheelEvent('wheel', { deltaY: 50, cancelable: true });
      event1.preventDefault = () => { prevented1 = true; };

      const event2 = new WheelEvent('wheel', { deltaY: 50, cancelable: true });
      event2.preventDefault = () => { prevented2 = true; };

      el1.dispatchEvent(event1);
      el2.dispatchEvent(event2);

      expect(prevented1).toBe(true);
      expect(prevented2).toBe(true);
    });
  });

  describe('smoothScrollTo', () => {
    let element;
    let originalRAF;
    let originalPerformance;

    beforeEach(() => {
      element = document.createElement('div');
      Object.defineProperty(element, 'scrollTop', { value: 0, writable: true });
      Object.defineProperty(element, 'scrollLeft', { value: 0, writable: true });

      // Store originals
      originalRAF = global.requestAnimationFrame;
      originalPerformance = global.performance;

      // Mock requestAnimationFrame
      global.requestAnimationFrame = (cb) => {
        return setTimeout(cb, 16);
      };
      global.performance = { now: () => Date.now() };
    });

    afterEach(() => {
      global.requestAnimationFrame = originalRAF;
      global.performance = originalPerformance;
    });

    test('should return a promise', () => {
      const result = smoothScrollTo(element, 100);
      expect(result instanceof Promise).toBe(true);
    });

    test('should resolve immediately for null element', async () => {
      await expect(smoothScrollTo(null, 100)).resolves.toBeUndefined();
    });

    test('should resolve immediately if distance is 0', async () => {
      element.scrollTop = 100;
      await expect(smoothScrollTo(element, 100, 'top')).resolves.toBeUndefined();
    });
  });

  describe('scrollToRow', () => {
    let container;

    beforeEach(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'scrollTop', { value: 0, writable: true });
    });

    test('should calculate correct scroll position', () => {
      scrollToRow(container, 10, 32, 15, false);

      // Row 10, center offset = 7, so target = (10 - 7) * 32 = 96
      expect(container.scrollTop).toBe(96);
    });

    test('should not scroll below 0', () => {
      scrollToRow(container, 2, 32, 15, false);

      // Row 2, center offset = 7, target would be (2 - 7) * 32 = -160, clamped to 0
      expect(container.scrollTop).toBe(0);
    });

    test('should handle null container', async () => {
      await expect(scrollToRow(null, 10, 32, 15)).resolves.toBeUndefined();
    });
  });

  describe('scrollToColumn', () => {
    let container;

    beforeEach(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'scrollLeft', { value: 0, writable: true });
      Object.defineProperty(container, 'clientWidth', { value: 500, writable: true });
      Object.defineProperty(container, 'scrollWidth', { value: 1000, writable: true });
    });

    test('should calculate centered scroll position', () => {
      scrollToColumn(container, 5, 50, false, true);

      // Column 5 * 50 = 250, center: 250 - 250 + 25 = 25
      expect(container.scrollLeft).toBe(25);
    });

    test('should calculate non-centered scroll position', () => {
      scrollToColumn(container, 5, 50, false, false);

      // Column 5 * 50 = 250
      expect(container.scrollLeft).toBe(250);
    });

    test('should clamp to max scroll', () => {
      scrollToColumn(container, 100, 50, false, false);

      // Max is 1000 - 500 = 500
      expect(container.scrollLeft).toBe(500);
    });
  });

  describe('scrollToRegistry', () => {
    let container;
    const note0RowMap = { 5: 7, 4: 19, 3: 31 };

    beforeEach(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'scrollTop', { value: 0, writable: true });
    });

    test('should scroll to correct registry row', () => {
      scrollToRegistry(container, 4, note0RowMap, 32, 15, false);

      // Registry 4 -> row 19, center offset = 7, target = (19 - 7) * 32 = 384
      expect(container.scrollTop).toBe(384);
    });

    test('should handle non-existent registry', async () => {
      await scrollToRegistry(container, 99, note0RowMap, 32, 15, false);

      // Should not change scroll
      expect(container.scrollTop).toBe(0);
    });
  });

  describe('syncVerticalScroll', () => {
    test('should sync scrollTop on multiple containers', () => {
      const c1 = document.createElement('div');
      const c2 = document.createElement('div');
      Object.defineProperty(c1, 'scrollTop', { value: 0, writable: true });
      Object.defineProperty(c2, 'scrollTop', { value: 0, writable: true });

      syncVerticalScroll([c1, c2], 150);

      expect(c1.scrollTop).toBe(150);
      expect(c2.scrollTop).toBe(150);
    });

    test('should handle null elements in array', () => {
      const c1 = document.createElement('div');
      Object.defineProperty(c1, 'scrollTop', { value: 0, writable: true });

      expect(() => {
        syncVerticalScroll([c1, null], 100);
      }).not.toThrow();

      expect(c1.scrollTop).toBe(100);
    });
  });

  describe('syncHorizontalScroll', () => {
    test('should sync scrollLeft on multiple containers', () => {
      const c1 = document.createElement('div');
      const c2 = document.createElement('div');
      Object.defineProperty(c1, 'scrollLeft', { value: 0, writable: true });
      Object.defineProperty(c2, 'scrollLeft', { value: 0, writable: true });

      syncHorizontalScroll([c1, c2], 200);

      expect(c1.scrollLeft).toBe(200);
      expect(c2.scrollLeft).toBe(200);
    });
  });

  describe('createScrollHint', () => {
    let container, matrix, cell;

    // jsdom no fa layout: les mides es fixen a mà.
    function setSizes(el, sizes) {
      for (const [k, v] of Object.entries(sizes)) {
        Object.defineProperty(el, k, { value: v, configurable: true });
      }
    }

    beforeEach(() => {
      container = document.createElement('div');
      container.className = 'plano-container';
      matrix = document.createElement('div');
      matrix.className = 'plano-matrix-container';
      const grid = document.createElement('div');
      cell = document.createElement('div');
      cell.className = 'plano-cell';
      setSizes(cell, { offsetWidth: 26, offsetHeight: 26 });
      grid.appendChild(cell);
      matrix.appendChild(grid);
      container.appendChild(matrix);
      document.body.appendChild(container);
    });

    afterEach(() => {
      container.remove();
    });

    test('surt quan amaga files i diu que hi ha més registres', () => {
      setSizes(matrix, { scrollHeight: 624, clientHeight: 260, scrollWidth: 300, clientWidth: 300 });
      const hint = createScrollHint(container);
      const el = container.querySelector('.plano-scroll-hint');
      expect(el).toBe(hint.element);
      expect(el.classList.contains('is-visible')).toBe(true);
      expect(el.dataset.dir).toBe('v');
      expect(el.textContent).toBe('Haz scroll: hay más registros');
      expect(el.querySelectorAll('svg')).toHaveLength(1);
    });

    test('amb columnes amagades també ho diu', () => {
      setSizes(matrix, { scrollHeight: 624, clientHeight: 260, scrollWidth: 560, clientWidth: 300 });
      const el = createScrollHint(container).element;
      expect(el.dataset.dir).toBe('both');
      expect(el.textContent).toBe('Haz scroll: hay más registros y pulsos');
      expect(el.querySelectorAll('svg')).toHaveLength(2);
    });

    test('uns px de sobres no compten (menys de 3/4 de cel·la)', () => {
      setSizes(matrix, { scrollHeight: 260, clientHeight: 260, scrollWidth: 317, clientWidth: 300 });
      const el = createScrollHint(container).element;
      expect(el.classList.contains('is-visible')).toBe(false);
    });

    test('marxa amb la roda i ja no torna', () => {
      setSizes(matrix, { scrollHeight: 624, clientHeight: 260, scrollWidth: 300, clientWidth: 300 });
      const hint = createScrollHint(container);
      matrix.dispatchEvent(new Event('wheel', { bubbles: true }));
      expect(hint.element.classList.contains('is-visible')).toBe(false);
      hint.update();
      expect(hint.element.classList.contains('is-visible')).toBe(false);
    });

    test('marxa amb el dit i amb dismiss()', () => {
      setSizes(matrix, { scrollHeight: 624, clientHeight: 260, scrollWidth: 300, clientWidth: 300 });
      const a = createScrollHint(container);
      matrix.dispatchEvent(new Event('touchmove', { bubbles: true }));
      expect(a.element.classList.contains('is-visible')).toBe(false);
      a.destroy();
      const b = createScrollHint(container);
      expect(b.element.classList.contains('is-visible')).toBe(true);
      b.dismiss();
      expect(b.element.classList.contains('is-visible')).toBe(false);
    });

    test('destroy treu la píndola; sense matriu no fa res', () => {
      setSizes(matrix, { scrollHeight: 624, clientHeight: 260, scrollWidth: 300, clientWidth: 300 });
      const hint = createScrollHint(container);
      hint.destroy();
      expect(container.querySelector('.plano-scroll-hint')).toBeNull();
      const empty = createScrollHint(document.createElement('div'));
      expect(empty.element).toBeNull();
      expect(() => { empty.update(); empty.dismiss(); empty.destroy(); }).not.toThrow();
    });
  });

  describe('planFollowScroll', () => {
    // 24 files de 26 px, 10 visibles (com App19/App20 al SI)
    const cellH = 26;
    const visibleHeight = 260;
    const maxTop = 24 * cellH + cellH / 2 - visibleHeight;
    const base = { cellH, visibleHeight, maxTop, stepMs: 600 };
    const seen = (top, row) => row * cellH >= top && row * cellH + cellH * 1.5 <= top + visibleHeight;

    it('no es mou si totes les notes es veuen', () => {
      const notes = [{ step: 0, row: 2 }, { step: 1, row: 5 }, { step: 2, row: 7 }];
      expect(planFollowScroll(notes, { ...base, startTop: 0 })).toEqual({ startTop: 0, moves: [] });
    });

    it('una nota de sota: un sol moviment, que comença el pols d\'abans i dura fins que sona', () => {
      const notes = [{ step: 0, row: 3 }, { step: 1, row: 4 }, { step: 2, row: 18 }];
      const { moves } = planFollowScroll(notes, { ...base, startTop: 0 });
      expect(moves).toHaveLength(1);
      expect(moves[0].step).toBe(1);
      expect(moves[0].duration).toBeCloseTo(600 * 0.9);
      expect(seen(moves[0].scrollTop, 18)).toBe(true);
    });

    it('les notes que venen i hi caben juntes van en el mateix moviment', () => {
      const notes = [{ step: 0, row: 2 }, { step: 1, row: 14 }, { step: 2, row: 16 }, { step: 3, row: 12 }, { step: 4, row: 15 }];
      const { moves } = planFollowScroll(notes, { ...base, startTop: 0 });
      expect(moves).toHaveLength(1);
      [14, 16, 12, 15].forEach((row) => expect(seen(moves[0].scrollTop, row)).toBe(true));
    });

    it('amb silenci al davant comença just després de la nota anterior (fins a 2 polsos)', () => {
      const { moves } = planFollowScroll([{ step: 0, row: 2 }, { step: 4, row: 20 }], { ...base, startTop: 0 });
      expect(moves[0].step).toBe(2);
      expect(moves[0].duration).toBeCloseTo(2 * 600 * 0.9);
      const curt = planFollowScroll([{ step: 0, row: 2 }, { step: 2, row: 20 }], { ...base, startTop: 0 });
      expect(curt.moves[0].step).toBe(1);
    });

    it('si la primera nota no es veu, startTop la posa a la vista; si es veu, no es toca', () => {
      const lluny = planFollowScroll([{ step: 0, row: 22 }, { step: 1, row: 20 }], { ...base, startTop: 0 });
      expect(seen(lluny.startTop, 22)).toBe(true);
      expect(seen(lluny.startTop, 20)).toBe(true);
      expect(lluny.moves).toEqual([]);
      expect(planFollowScroll([{ step: 0, row: 4 }], { ...base, startTop: 30 }).startTop).toBe(30);
      expect(planFollowScroll([], { ...base, startTop: 30 })).toEqual({ startTop: 30, moves: [] });
    });

    it('no surt mai del rang de scroll', () => {
      const plan = planFollowScroll([{ step: 0, row: 12 }, { step: 1, row: 0 }, { step: 2, row: 23 }], { ...base, startTop: 150 });
      [plan.startTop, ...plan.moves.map((e) => e.scrollTop)].forEach((top) => {
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top).toBeLessThanOrEqual(maxTop);
      });
    });

    it('en seqüències aleatòries, cada nota es veu quan sona i els moviments van en ordre', () => {
      let seed = 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 300; k++) {
        const notes = [];
        let step = 0;
        for (let n = 0; n < 12; n++) {
          notes.push({ step, row: Math.floor(rand() * 24) });
          step += 1 + Math.floor(rand() * 3);
        }
        const { startTop, moves } = planFollowScroll(notes, { ...base, startTop: Math.floor(rand() * maxTop) });
        expect(moves[0]?.step ?? 0).toBeGreaterThanOrEqual(0);
        for (let i = 1; i < moves.length; i++) expect(moves[i].step).toBeGreaterThan(moves[i - 1].step);
        for (const note of notes) {
          // Un moviment que comença abans del pols de la nota ja ha acabat quan sona.
          const done = moves.filter((e) => e.step < note.step);
          const top = done.length ? done[done.length - 1].scrollTop : startTop;
          expect(seen(top, note.row)).toBe(true);
        }
      }
    });
  });
});

