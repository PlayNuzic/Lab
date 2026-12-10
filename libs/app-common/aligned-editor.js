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
//    plànol fa scroll horitzontal, el segueix (followPlanoColumns).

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
