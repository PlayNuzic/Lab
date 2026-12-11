// Editor alineat amb el plànol (reunió del SI del 20/11/2026, punt 19).
// Les caselles d'un editor fan el mateix ample que les del plànol: cada
// casella comença a la columna on comença el seu esdeveniment i n'ocupa
// tantes com dura, com al quadre de la Nova App. L'aspecte és a
// aligned-editor.css.
//
// Dues geometries de plànol:
//  · musical-grid (App12, App15, App25, App25B): l'editor és dins del
//    .grid-container i en fa servir les columnes (subgrid, al CSS). Aquí
//    només cal repartir la columna del plànol en parts iguals.
//  · plano-modular (App20, App34, App35): l'editor és fora del plànol. La
//    tira de caselles copia les columnes de la matriu, s'hi posa a sota i,
//    si el plànol fa scroll horitzontal, el segueix (followPlanoColumns).
// I les línies temporals sense plànol (App13, App28-31): la tira es posa
// sota el tram de la línia del pols 0 al final (followTimeline). Un iT hi
// ocupa columnes; un Pfr, que és un punt, hi va centrat (placeAtPoint).

/** Reparteix la tira de caselles en `columns` columnes iguals (musical-grid). */
export function alignColumns(cellsEl, columns) {
  cellsEl.classList.add('aligned-editor__cells');
  cellsEl.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
  cellsEl.style.setProperty('--aligned-step', `calc(100% / ${columns})`);
}

/** Col·loca una casella a partir de la columna `start` (des de 0), `span` columnes. */
export function placeAlignedCell(cell, start, span = 1) {
  cell.classList.add('aligned-editor__cell');
  cell.style.gridColumn = `${start + 1} / span ${span}`;
  cell.style.setProperty('--aligned-span', String(span));
}

/**
 * Casella d'un punt de la línia (un Pfr): centrada sota el punt `at` i amb
 * `width` d'ample, tots dos en fracció de la tira (0-1).
 */
export function placeAtPoint(cell, at, width, span = 1) {
  cell.classList.add('aligned-editor__cell', 'aligned-editor__cell--point');
  cell.style.left = `${at * 100}%`;
  cell.style.width = `${width * 100}%`;
  cell.style.setProperty('--aligned-span', String(span));
}

/** Col·loca una casella segons `where`: { start, span } (columnes) o { point, width, span? } (un punt). */
export function placeAt(cell, where) {
  if ('point' in where) placeAtPoint(cell, where.point, where.width, where.span);
  else placeAlignedCell(cell, where.start, where.span);
}

/**
 * Un punt no dura: la casella de cada punt s'eixampla fins a mig camí del
 * punt més proper de cada costat (i com a mínim fa el seu ample). Així un
 * Pfr aïllat té lloc per al seu valor (el CSS no el deixa passar de l'ample
 * d'un valor) i dos de veïns no es trepitgen. Rep i torna llocs
 * { point, width } amb `span` (quantes vegades el seu ample); els altres
 * llocs (columnes, null) hi passen igual.
 */
export function spreadPoints(wheres) {
  const points = wheres.filter(w => w && 'point' in w).map(w => w.point).sort((a, b) => a - b);
  return wheres.map(w => {
    if (!w || !('point' in w)) return w;
    const i = points.indexOf(w.point);
    const prev = i > 0 ? w.point - points[i - 1] : Infinity;
    const next = i < points.length - 1 ? points[i + 1] - w.point : Infinity;
    const width = Math.max(w.width, Math.min(prev, next, 1));
    return { ...w, width, span: width / w.width };
  });
}

/**
 * Clic a la tira per posar-hi un punt (un Pfr), sense casella oberta per
 * escriure: en passar per sobre del lloc d'un punt lliure, s'hi veu el seu
 * valor en fantasma, i un clic l'hi posa. `free()` → [{ point, width, label,
 * pick }] (els punts lliures, amb point i width com a placeAtPoint). Cada lloc
 * és del seu punt: també compta el tros d'un lloc lliure que tapa una casella
 * veïna eixamplada (spreadPoints); al lloc d'un punt ja posat, el clic va a
 * la seva casella, que s'edita. Torna { destroy }.
 */
export function pickPointOnTrack(track, free) {
  const ghost = document.createElement('div');
  ghost.className = 'aligned-editor__ghost';
  ghost.setAttribute('aria-hidden', 'true');
  track.classList.add('aligned-editor__cells--pick');

  // El punt lliure del lloc on és la x de pantalla `clientX`.
  function freeAt(clientX) {
    const r = track.getBoundingClientRect();
    if (!r.width) return null;
    const x = (clientX - r.left) / r.width;
    return free().find(c => Math.abs(c.point - x) <= c.width / 2) ?? null;
  }
  const under = e => (track.contains(e.target) ? freeAt(e.clientX) : null);

  function hide() {
    ghost.remove();
    track.classList.remove('is-picking');
  }
  function preview(e) {
    const spot = under(e);
    if (!spot) { hide(); return; }
    placeAtPoint(ghost, spot.point, spot.width);
    ghost.textContent = spot.label;
    if (ghost.parentElement !== track) track.appendChild(ghost);
    track.classList.add('is-picking');
  }
  // Sobre el tros d'una casella que és d'un lloc lliure, la casella no agafa el focus.
  function keepFocus(e) {
    if (under(e)) e.preventDefault();
  }
  function pick(e) {
    if (!under(e)) return;
    hide();
    // Una casella a mig escriure es desa abans (blur → onEditEntry), i el lloc
    // es torna a mirar, que l'edició el pot haver ocupat.
    if (track.contains(document.activeElement)) document.activeElement.blur();
    freeAt(e.clientX)?.pick();
  }

  track.addEventListener('pointermove', preview);
  track.addEventListener('pointerleave', hide);
  track.addEventListener('mousedown', keepFocus);
  track.addEventListener('click', pick);

  return {
    destroy() {
      hide();
      track.removeEventListener('pointermove', preview);
      track.removeEventListener('pointerleave', hide);
      track.removeEventListener('mousedown', keepFocus);
      track.removeEventListener('click', pick);
    }
  };
}

/**
 * Línia temporal sense plànol: la tira de caselles `track` es posa just a
 * sota del tram de la línia que va del pols 0 al final (`timeline`, on els
 * polsos es col·loquen en %), amb el mateix ample, repartit en columnes
 * iguals. layout() → { columns, to = 1 }: `to` < 1 si les columnes no
 * arriben al final de la línia. El pare de `track` és la finestra (la fila
 * sota la línia). Es refà sola quan la línia canvia de mida; update() quan
 * canvien les columnes. Torna { update, destroy }.
 */
export function followTimeline(track, timeline, layout) {
  const view = track.parentElement;
  track.classList.add('aligned-editor__cells');
  view.classList.add('aligned-editor__line');

  function update() {
    const { columns, to = 1 } = layout();
    const line = timeline.getBoundingClientRect();
    if (!(columns > 0) || !line.width) return;
    const width = line.width * to;
    const viewLeft = view.getBoundingClientRect().left + view.clientLeft;
    track.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    track.style.width = `${width}px`;
    track.style.marginLeft = `${line.left - viewLeft}px`;
    const step = `${width / columns}px`;
    track.style.setProperty('--aligned-step', step);
    track.style.setProperty('--aligned-col-w', step);
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => update()) : null;
  ro?.observe(timeline);
  ro?.observe(view);
  update();

  return {
    update,
    destroy() { ro?.disconnect(); }
  };
}

/**
 * Fa que la tira de caselles `track` tingui les columnes de la matriu d'un
 * plano-modular i quedi just a sota. `container` és el .plano-matrix-container:
 * hi ha la .plano-matrix a dins, i és el que fa scroll horitzontal si el
 * plànol no hi cap. El pare de `track` és la finestra: es posa on es veu el
 * plànol i en talla el que no es veu; la tira segueix l'scroll del plànol.
 * Es manté sola quan el plànol canvia de mida o es torna a dibuixar
 * (plano-modular crea una matriu nova a cada canvi de columnes).
 * Torna { update, destroy }.
 */
export function followPlanoColumns(track, container) {
  const view = track.parentElement;
  track.classList.add('aligned-editor__cells');
  view.classList.add('aligned-editor__view');
  let matrix = null;

  const currentMatrix = () => container.querySelector('.plano-matrix');

  function follow() {
    track.style.transform = `translateX(${-container.scrollLeft}px)`;
  }

  function update() {
    const next = currentMatrix();
    if (next !== matrix) {
      if (matrix) ro?.unobserve(matrix);
      matrix = next;
      if (matrix) ro?.observe(matrix);
    }
    if (!matrix) return;

    // Les mateixes columnes que la matriu. Columnes fr: la mateixa plantilla
    // sobre el mateix ample, i el navegador les reparteix igual (els px
    // resolts surten arrodonits i, columna a columna, el desquadrarien).
    const cs = getComputedStyle(matrix);
    const specified = matrix.style.gridTemplateColumns;
    const resolved = cs.gridTemplateColumns;
    const widths = resolved.split(' ').map(parseFloat).filter(Number.isFinite);
    const usesFr = /fr/.test(specified);
    const px = v => parseFloat(v) || 0;
    const total = usesFr
      ? matrix.getBoundingClientRect().width - px(cs.paddingLeft) - px(cs.paddingRight)
        - px(cs.borderLeftWidth) - px(cs.borderRightWidth)
      : widths.reduce((a, b) => a + b, 0);
    track.style.gridTemplateColumns = usesFr ? specified : resolved;
    track.style.width = `${total}px`;
    if (widths.length) {
      // Ample d'una columna: la ratlla del fons i la mida de la lletra (CSS).
      const step = `${total / widths.length}px`;
      track.style.setProperty('--aligned-step', step);
      track.style.setProperty('--aligned-col-w', step);
    }

    // La finestra: on comença i quant fa la part visible del plànol. La fila
    // rep la distància fins al plànol (--aligned-label-w): l'etiqueta pot fer
    // l'ample de la línia sonora, que depèn del contingut.
    const boxLeft = container.getBoundingClientRect().left + container.clientLeft;
    const row = view.parentElement;
    row.style.setProperty('--aligned-label-w', `${boxLeft - row.getBoundingClientRect().left}px`);
    const prevMargin = parseFloat(view.style.marginLeft) || 0;
    const naturalLeft = view.getBoundingClientRect().left - prevMargin;
    view.style.marginLeft = `${boxLeft - naturalLeft}px`;
    view.style.width = `${container.clientWidth}px`;

    // On comencen les columnes dins del plànol (sense l'scroll).
    track.style.marginLeft = `${matrix.getBoundingClientRect().left - boxLeft + container.scrollLeft}px`;
    follow();
  }

  // La casella amb el focus sempre es veu: si cau fora de la part visible,
  // el plànol fa scroll fins a ella (i la tira el segueix). La finestra no
  // fa mai scroll pel seu compte (el navegador hi portaria la casella).
  function reveal(e) {
    const cell = e.target;
    const x = cell.getBoundingClientRect().left - track.getBoundingClientRect().left
      + (parseFloat(track.style.marginLeft) || 0);
    const w = cell.getBoundingClientRect().width;
    const { scrollLeft, clientWidth } = container;
    if (x < scrollLeft) container.scrollLeft = x;
    else if (x + w > scrollLeft + clientWidth) container.scrollLeft = x + w - clientWidth;
  }
  function pinView() {
    if (view.scrollLeft) view.scrollLeft = 0;
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
  const mo = typeof MutationObserver === 'function'
    ? new MutationObserver(() => { if (currentMatrix() !== matrix) update(); })
    : null;
  ro?.observe(container);
  mo?.observe(container, { childList: true });
  container.addEventListener('scroll', follow, { passive: true });
  track.addEventListener('focusin', reveal);
  view.addEventListener('scroll', pinView);
  update();

  return {
    update,
    destroy() {
      ro?.disconnect();
      mo?.disconnect();
      container.removeEventListener('scroll', follow);
      track.removeEventListener('focusin', reveal);
      view.removeEventListener('scroll', pinView);
    }
  };
}
