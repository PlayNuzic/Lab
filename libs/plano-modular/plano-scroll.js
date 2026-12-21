/**
 * plano-scroll.js - Scroll synchronization and navigation for plano-modular
 * Handles horizontal/vertical sync, wheel blocking, and smooth scrolling
 */

/**
 * Setup scroll synchronization between grid components
 * @param {HTMLElement} matrix - Matrix container element
 * @param {HTMLElement} soundline - Soundline container element
 * @param {HTMLElement} timeline - Timeline container element
 * @returns {Function} Cleanup function to remove listeners
 */
export function setupScrollSync(matrix, soundline, timeline) {
  let isScrollSyncing = false;

  // Horizontal sync: Matrix → Timeline
  const handleMatrixHorizontalScroll = () => {
    if (timeline) {
      timeline.scrollLeft = matrix.scrollLeft;
    }
  };

  // Vertical sync: Matrix → Soundline
  const handleMatrixVerticalScroll = () => {
    if (isScrollSyncing || !soundline) return;
    isScrollSyncing = true;
    soundline.scrollTop = matrix.scrollTop;
    requestAnimationFrame(() => { isScrollSyncing = false; });
  };

  // Vertical sync: Soundline → Matrix
  const handleSoundlineScroll = () => {
    if (isScrollSyncing || !matrix) return;
    isScrollSyncing = true;
    matrix.scrollTop = soundline.scrollTop;
    requestAnimationFrame(() => { isScrollSyncing = false; });
  };

  // Combined matrix scroll handler
  const handleMatrixScroll = () => {
    handleMatrixHorizontalScroll();
    handleMatrixVerticalScroll();
  };

  // Attach listeners
  if (matrix) {
    matrix.addEventListener('scroll', handleMatrixScroll);
  }
  if (soundline) {
    soundline.addEventListener('scroll', handleSoundlineScroll);
  }

  // Return cleanup function
  return () => {
    if (matrix) {
      matrix.removeEventListener('scroll', handleMatrixScroll);
    }
    if (soundline) {
      soundline.removeEventListener('scroll', handleSoundlineScroll);
    }
  };
}

/**
 * Setup horizontal scroll synchronization between the matrix and a proxy
 * track div placed in a separate grid row (under the timeline). The track
 * has an inner element with `width = matrix.scrollWidth`, so the browser
 * paints a native horizontal scrollbar inside it. Drags on that scrollbar
 * sync back to the matrix's scrollLeft.
 *
 * Used by `showScrollbars` opt-in (vegeu createPlanoModular).
 *
 * @param {HTMLElement} matrix - Matrix container element
 * @param {HTMLElement} hscrollTrack - Proxy track element with an inner child
 * @returns {Function} Cleanup function to remove listeners and observers
 */
export function setupHScrollTrackSync(matrix, hscrollTrack) {
  if (!matrix || !hscrollTrack) return () => {};
  const inner = hscrollTrack.firstElementChild;
  let isSyncing = false;

  function syncInnerWidth() {
    if (!inner) return;
    inner.style.width = `${matrix.scrollWidth}px`;
  }

  function onMatrixScroll() {
    if (isSyncing) return;
    isSyncing = true;
    hscrollTrack.scrollLeft = matrix.scrollLeft;
    requestAnimationFrame(() => { isSyncing = false; });
  }

  function onTrackScroll() {
    if (isSyncing) return;
    isSyncing = true;
    matrix.scrollLeft = hscrollTrack.scrollLeft;
    requestAnimationFrame(() => { isSyncing = false; });
  }

  matrix.addEventListener('scroll', onMatrixScroll);
  hscrollTrack.addEventListener('scroll', onTrackScroll);

  // Mantenir l'amplada interior sincronitzada quan canvia el contingut
  // del matrix (canvis de Lg, registres, etc.). Observem el matrix per
  // canvis de mida i el seu primer fill (.plano-matrix) per canvis de
  // scrollWidth quan s'afegeixen/treuen columnes.
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(syncInnerWidth);
    ro.observe(matrix);
    if (matrix.firstElementChild) ro.observe(matrix.firstElementChild);
  }

  syncInnerWidth();

  return () => {
    matrix.removeEventListener('scroll', onMatrixScroll);
    hscrollTrack.removeEventListener('scroll', onTrackScroll);
    if (ro) ro.disconnect();
  };
}

/**
 * Block vertical wheel scroll on elements (only programmatic scroll allowed)
 * @param {...HTMLElement} elements - Elements to block wheel scroll on
 * @returns {Function} Cleanup function to remove listeners
 */
export function blockVerticalWheel(...elements) {
  const handler = (e) => {
    if (e.deltaY !== 0) {
      e.preventDefault();
    }
  };

  const options = { passive: false };

  for (const el of elements) {
    if (el) {
      el.addEventListener('wheel', handler, options);
    }
  }

  // Return cleanup function
  return () => {
    for (const el of elements) {
      if (el) {
        el.removeEventListener('wheel', handler, options);
      }
    }
  };
}

/**
 * Smooth scroll animation using requestAnimationFrame
 * @param {HTMLElement} element - Element to scroll
 * @param {number} target - Target scroll position
 * @param {'top' | 'left'} direction - Scroll direction
 * @param {number} duration - Animation duration in ms (default 200)
 * @returns {Promise<void>} Resolves when animation completes
 */
export function smoothScrollTo(element, target, direction = 'top', duration = 200, easing = 'easeOut') {
  return new Promise((resolve) => {
    if (!element) {
      resolve();
      return;
    }

    // Respect prefers-reduced-motion
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const prop = direction === 'top' ? 'scrollTop' : 'scrollLeft';
      element[prop] = target;
      resolve();
      return;
    }

    const prop = direction === 'top' ? 'scrollTop' : 'scrollLeft';
    const start = element[prop];
    const distance = target - start;

    if (Math.abs(distance) < 1) {
      resolve();
      return;
    }

    // Cancel any previous animation on this element
    if (element._smoothScrollRafId) {
      cancelAnimationFrame(element._smoothScrollRafId);
    }

    const easingFunctions = {
      easeOut: (t) => 1 - Math.pow(1 - t, 3),
      easeInOut: (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    };
    const easeFn = easingFunctions[easing] || easingFunctions.easeOut;

    const startTime = performance.now();

    function animate(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      element[prop] = start + (distance * easeFn(progress));

      if (progress < 1) {
        element._smoothScrollRafId = requestAnimationFrame(animate);
      } else {
        element._smoothScrollRafId = null;
        resolve();
      }
    }

    element._smoothScrollRafId = requestAnimationFrame(animate);
  });
}

/**
 * Pla del seguiment vertical durant el playback (App19, App20; reunió del SI
 * 20/11/2026): on ha d'anar l'scroll i quan, perquè cada nota es vegi quan sona.
 * Pur (sense DOM), per als tests.
 *
 * Perquè sigui suau:
 * - Només es mou quan una nota no cabria a la finestra (amb `margin` files de
 *   marge a dalt i a baix).
 * - Quan es mou, encabeix el grup de notes que venen que hi caben juntes i el
 *   centra: així hi ha menys moviments i no rebota amunt i avall.
 * - El moviment comença un o dos polsos abans (dos si hi ha silenci al davant)
 *   i dura fins que sona la nota, en lloc d'un salt ràpid.
 * - Si la primera nota no es veu, `startTop` diu on posar la vista abans del
 *   Play (d'un salt, com l'scroll horitzontal, que torna al pols 0).
 *
 * @param {Array<{step: number, row: number}>} notes - Notes en ordre de pas
 *   (`row` = índex de fila, 0 = la de dalt)
 * @param {Object} options
 * @param {number} options.cellH - Alçada d'una fila (px)
 * @param {number} options.visibleHeight - Alçada visible de la matriu (px)
 * @param {number} options.maxTop - scrollTop màxim (scrollHeight - clientHeight)
 * @param {number} [options.startTop=0] - scrollTop en prémer Play
 * @param {number} options.stepMs - Durada d'un pols (ms)
 * @param {number} [options.margin=1] - Files de marge a dalt i a baix
 * @returns {{startTop: number, moves: Array<{step: number, scrollTop: number, duration: number}>}}
 *   `moves` en ordre de `step` (el pols en què comença cada moviment)
 */
export function planFollowScroll(notes, { cellH, visibleHeight, maxTop, startTop = 0, stepMs, margin = 1 } = {}) {
  const pad = margin * cellH;
  // La nota ocupa la fila i l'etiqueta sobresurt mitja fila per sota.
  const top = (n) => n.row * cellH;
  const bottom = (n) => n.row * cellH + cellH * 1.5;
  const clamp = (v) => Math.max(0, Math.min(maxTop, v));

  // On ha d'anar la vista per a la nota i: centrada sobre ella i les que
  // venen mentre càpiguen totes juntes (amb el marge).
  function targetFor(i) {
    let lo = top(notes[i]);
    let hi = bottom(notes[i]);
    for (let j = i + 1; j < notes.length; j++) {
      const nlo = Math.min(lo, top(notes[j]));
      const nhi = Math.max(hi, bottom(notes[j]));
      if (nhi - nlo + 2 * pad > visibleHeight) break;
      lo = nlo;
      hi = nhi;
    }
    return Math.round(clamp((lo + hi) / 2 - visibleHeight / 2));
  }

  let current = clamp(startTop);
  const inView = (n, m = pad) => top(n) - m >= current && bottom(n) + m <= current + visibleHeight;
  if (notes.length && !inView(notes[0])) current = targetFor(0);
  const first = current;

  const moves = [];
  for (let i = 1; i < notes.length; i++) {
    const note = notes[i];
    if (inView(note)) continue;
    const target = targetFor(i);
    // Un moviment de menys de mitja fila no val la pena si la nota ja es veu sencera.
    if (Math.abs(target - current) < cellH / 2 && inView(note, 0)) continue;
    // Quants polsos abans comença: just després de la nota anterior, fins a 2;
    // si la nota anterior és al pols d'abans, durant aquella (1).
    const gap = note.step - notes[i - 1].step;
    const lead = gap <= 1 ? 1 : Math.min(2, gap - 1);
    moves.push({
      step: note.step - lead,
      scrollTop: target,
      duration: Math.min(1500, Math.max(250, lead * stepMs * 0.9)),
    });
    current = target;
  }
  return { startTop: first, moves };
}

/**
 * Scroll to a specific row (vertical scroll)
 * @param {HTMLElement} container - Scrollable container
 * @param {number} rowIndex - Target row index
 * @param {number} cellHeight - Height of each cell
 * @param {number} visibleRows - Number of visible rows
 * @param {boolean} animated - Whether to animate scroll
 * @returns {Promise<void>}
 */
export function scrollToRow(container, rowIndex, cellHeight, visibleRows, animated = false) {
  if (!container) return Promise.resolve();

  // Center the row in visible area
  const centerOffset = Math.floor(visibleRows / 2);
  const targetScrollTop = Math.max(0, (rowIndex - centerOffset) * cellHeight);

  if (animated) {
    return smoothScrollTo(container, targetScrollTop, 'top');
  } else {
    container.scrollTop = targetScrollTop;
    return Promise.resolve();
  }
}

/**
 * Scroll to a specific column (horizontal scroll)
 * @param {HTMLElement} container - Scrollable container
 * @param {number} colIndex - Target column index
 * @param {number} cellWidth - Width of each cell
 * @param {boolean} animated - Whether to animate scroll
 * @param {boolean} center - Whether to center the column
 * @returns {Promise<void>}
 */
export function scrollToColumn(container, colIndex, cellWidth, animated = false, center = true) {
  if (!container) return Promise.resolve();

  let targetScrollLeft;

  if (center) {
    const containerWidth = container.clientWidth;
    targetScrollLeft = Math.max(0, (colIndex * cellWidth) - (containerWidth / 2) + (cellWidth / 2));
  } else {
    targetScrollLeft = colIndex * cellWidth;
  }

  // Clamp to valid range
  const maxScroll = container.scrollWidth - container.clientWidth;
  targetScrollLeft = Math.max(0, Math.min(targetScrollLeft, maxScroll));

  if (animated) {
    return smoothScrollTo(container, targetScrollLeft, 'left');
  } else {
    container.scrollLeft = targetScrollLeft;
    return Promise.resolve();
  }
}

/**
 * Scroll to a registry using note0RowMap
 * @param {HTMLElement} container - Scrollable container
 * @param {number|string} registryId - Registry identifier
 * @param {Object} note0RowMap - Map of registry to row index where note 0 is
 * @param {number} cellHeight - Height of each cell
 * @param {number} visibleRows - Number of visible rows
 * @param {boolean} animated - Whether to animate scroll
 * @returns {Promise<void>}
 */
export function scrollToRegistry(container, registryId, note0RowMap, cellHeight, visibleRows, animated = false) {
  const rowIndex = note0RowMap[registryId];
  if (rowIndex === undefined) return Promise.resolve();

  return scrollToRow(container, rowIndex, cellHeight, visibleRows, animated);
}

/**
 * Scroll to make a specific row visible, only if it's not already in the viewport.
 * When scrolling is needed, moves the minimum distance to bring the row into view.
 * @param {HTMLElement} container - Scrollable container
 * @param {number} rowIndex - Target row index
 * @param {number} cellHeight - Height of each cell
 * @param {number} visibleRows - Number of visible rows
 * @param {boolean} animated - Whether to animate scroll
 * @param {number} margin - Rows of margin from edge (default 2)
 * @param {number} duration - Animation duration in ms (default 350)
 * @returns {Promise<void>}
 */
export function scrollToRowIfNeeded(container, rowIndex, cellHeight, visibleRows, animated = false, margin = 2, duration = 350) {
  if (!container) return Promise.resolve();

  const currentScrollTop = container.scrollTop;
  const firstVisible = Math.floor(currentScrollTop / cellHeight);
  const lastVisible = firstVisible + visibleRows - 1;

  // Already visible with sufficient margin — no scroll needed
  if (rowIndex >= firstVisible + margin && rowIndex <= lastVisible - margin) {
    return Promise.resolve();
  }

  let targetScrollTop;
  if (rowIndex < firstVisible + margin) {
    // Row above viewport: place it near the top with margin
    targetScrollTop = Math.max(0, (rowIndex - margin) * cellHeight);
  } else {
    // Row below viewport: place it near the bottom with margin
    targetScrollTop = Math.max(0, (rowIndex - visibleRows + 1 + margin) * cellHeight);
  }

  if (animated) {
    return smoothScrollTo(container, targetScrollTop, 'top', duration);
  } else {
    container.scrollTop = targetScrollTop;
    return Promise.resolve();
  }
}

/**
 * Sync scroll position between multiple containers
 * @param {Array<HTMLElement>} containers - Containers to sync
 * @param {number} scrollTop - Target scrollTop value
 */
export function syncVerticalScroll(containers, scrollTop) {
  for (const container of containers) {
    if (container) {
      container.scrollTop = scrollTop;
    }
  }
}

/**
 * Sync horizontal scroll between containers
 * @param {Array<HTMLElement>} containers - Containers to sync
 * @param {number} scrollLeft - Target scrollLeft value
 */
export function syncHorizontalScroll(containers, scrollLeft) {
  for (const container of containers) {
    if (container) {
      container.scrollLeft = scrollLeft;
    }
  }
}

// Fletxes de l'avís de scroll: amunt/avall i esquerra/dreta.
const HINT_ICONS = {
  v: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="7 9 12 4 17 9"/><polyline points="7 15 12 20 17 15"/></svg>',
  h: '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 7 4 12 9 17"/><polyline points="15 7 20 12 15 17"/></svg>'
};

/**
 * Avís «Haz scroll» del plànol (SI, 14/12/2026). Als pasos 15 i 16 (App19,
 * App20) el plànol té més registres dels que hi caben (i, amb molts polsos,
 * més columnes), i dins del SI les barres de scroll gairebé no es veuen.
 * Una píndola a baix del plànol diu que n'hi ha més i cap a on. Només surt
 * si el plànol desborda, i marxa (per a aquesta càrrega) quan la persona hi
 * fa scroll: roda, trackpad, dit o arrossegant una barra. Els scrolls
 * programàtics (seguir les notes, els spinners de registre) no compten; per
 * a aquests, l'app pot cridar `dismiss()`.
 *
 * @param {HTMLElement} container - `.plano-container` del plànol
 * @param {Object} [options]
 * @param {{v?: string, h?: string, both?: string}} [options.texts] - Text per
 *   direcció de desbordament: vertical, horitzontal o totes dues
 * @returns {{update: Function, dismiss: Function, destroy: Function, element: HTMLElement|null}}
 */
export function createScrollHint(container, { texts = {} } = {}) {
  const matrix = container?.querySelector('.plano-matrix-container');
  if (!matrix) return { update() {}, dismiss() {}, destroy() {}, element: null };

  const labels = {
    v: 'Haz scroll: hay más registros',
    h: 'Haz scroll: hay más pulsos',
    both: 'Haz scroll: hay más registros y pulsos',
    ...texts
  };

  const el = document.createElement('div');
  el.className = 'plano-scroll-hint';
  el.setAttribute('aria-hidden', 'true');
  const icon = document.createElement('span');
  icon.className = 'plano-scroll-hint__icon';
  const label = document.createElement('span');
  el.append(icon, label);
  container.appendChild(el);

  let dismissed = false;
  let dir = null;

  function update() {
    if (dismissed) return;
    // Només compta si queda amagada gairebé una fila o una columna sencera:
    // el plànol sobresurt uns px (el padding de la matriu i l'ample de
    // columna calculat abans que surti la barra vertical) sense que hi hagi
    // cap pols més a veure.
    const cell = matrix.querySelector('.plano-cell');
    const minV = (cell?.offsetHeight || 2) * 0.75;
    const minH = (cell?.offsetWidth || 2) * 0.75;
    const v = matrix.scrollHeight - matrix.clientHeight >= minV;
    const h = matrix.scrollWidth - matrix.clientWidth >= minH;
    const next = v && h ? 'both' : v ? 'v' : h ? 'h' : null;
    if (next !== dir) {
      dir = next;
      el.dataset.dir = dir || '';
      if (dir) {
        label.textContent = labels[dir];
        icon.innerHTML = (v ? HINT_ICONS.v : '') + (h ? HINT_ICONS.h : '');
      }
    }
    el.classList.toggle('is-visible', !!dir);
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    el.classList.remove('is-visible');
  }

  // Gestos de scroll de la persona sobre el plànol (matriu, línia sonora,
  // línia temporal, barra proxy). La barra vertical de la matriu no té
  // element propi: un clic a la franja dreta, fora de les cel·les, també és
  // un scroll.
  const onGesture = () => dismiss();
  const onPointerDown = (e) => {
    if (e.target?.closest?.('.plano-hscroll-track')) { dismiss(); return; }
    if (e.target === matrix && e.offsetX >= matrix.clientWidth) dismiss();
  };
  container.addEventListener('wheel', onGesture, { passive: true });
  container.addEventListener('touchmove', onGesture, { passive: true });
  container.addEventListener('pointerdown', onPointerDown);

  // Es torna a mesurar quan canvia la mida de la matriu o quan plano-modular
  // la redibuixa (canvi de registres o de columnes: contingut nou).
  let ro = null;
  let mo = null;
  const observeContent = () => {
    if (!ro) return;
    ro.disconnect();
    ro.observe(matrix);
    if (matrix.firstElementChild) ro.observe(matrix.firstElementChild);
  };
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => update());
    observeContent();
  }
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(() => { observeContent(); update(); });
    mo.observe(matrix, { childList: true });
  }

  update();

  return {
    update,
    dismiss,
    destroy() {
      container.removeEventListener('wheel', onGesture);
      container.removeEventListener('touchmove', onGesture);
      container.removeEventListener('pointerdown', onPointerDown);
      ro?.disconnect();
      mo?.disconnect();
      el.remove();
    },
    element: el
  };
}
