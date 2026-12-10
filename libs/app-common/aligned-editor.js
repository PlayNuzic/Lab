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
//  · plano-modular (App20, App34): l'editor és fora del plànol. La tira de
//    caselles copia les columnes de la matriu, s'hi posa a sota i, si el
//    plànol fa scroll horitzontal, el segueix.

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
 * Fa que la tira de caselles `track` tingui les columnes de la matriu d'un
 * plano-modular i quedi just a sota (plano-modular). El pare de `track` és
 * la finestra: es posa on es veu la matriu i en talla el que no es veu.
 * Amb `scroller` (l'element que fa scroll horitzontal), la tira el segueix.
 * Torna { update, destroy }: cal cridar update() quan el plànol canvia de
 * nombre de columnes (la mida de la matriu pot no canviar).
 */
export function followPlanoColumns(track, { matrix, scroller = null }) {
  const view = track.parentElement;
  track.classList.add('aligned-editor__cells');
  view.classList.add('aligned-editor__view');

  function follow() {
    track.style.transform = scroller ? `translateX(${-scroller.scrollLeft}px)` : '';
  }

  function update() {
    // Les mateixes columnes que la matriu (px resolts, tant de px com de fr).
    const tracks = getComputedStyle(matrix).gridTemplateColumns;
    const widths = tracks.split(' ').map(parseFloat).filter(Number.isFinite);
    const total = widths.reduce((a, b) => a + b, 0);
    track.style.gridTemplateColumns = tracks;
    track.style.width = `${total}px`;
    if (widths.length) {
      // Ample d'una columna: la ratlla del fons i la mida de la lletra (CSS).
      const step = `${total / widths.length}px`;
      track.style.setProperty('--aligned-step', step);
      track.style.setProperty('--aligned-col-w', step);
    }

    // La finestra: on comença i quant fa la part visible del plànol.
    const box = scroller ?? matrix;
    const boxLeft = box.getBoundingClientRect().left + box.clientLeft;
    const prevMargin = parseFloat(view.style.marginLeft) || 0;
    const naturalLeft = view.getBoundingClientRect().left - prevMargin;
    view.style.marginLeft = `${boxLeft - naturalLeft}px`;
    view.style.width = `${box.clientWidth}px`;

    // On comencen les columnes dins de la finestra (sense l'scroll).
    const scroll = scroller ? scroller.scrollLeft : 0;
    track.style.marginLeft = `${matrix.getBoundingClientRect().left - boxLeft + scroll}px`;
    follow();
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
  ro?.observe(matrix);
  if (scroller) {
    ro?.observe(scroller);
    scroller.addEventListener('scroll', follow, { passive: true });
  }
  update();

  return {
    update,
    destroy() {
      ro?.disconnect();
      scroller?.removeEventListener('scroll', follow);
    }
  };
}
