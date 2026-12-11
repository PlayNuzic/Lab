// App11: notes del plànol (una per pols) i melodia que sona.
// Separat de main.js perquè es pugui provar sense àudio.

/** Treu la nota d'una cel·la: classe i etiqueta P-N. */
export function deselectCell(cell) {
  cell.classList.remove('active', 'fading-out');
  cell.querySelector('.cell-label')?.remove();
}

/**
 * Posa la nota de la cel·la i treu qualsevol altra del mateix pols: el plànol
 * és monofònic. Ho fan servir tant el clic de l'usuari com el playback (test
 * P2-02: un clic just després del ▶ i la nota aleatòria del pols 0 quedaven
 * totes dues).
 * @param {ParentNode} root - on buscar les altres notes (el plànol o document)
 * @param {HTMLElement} cell - cel·la amb data-pulse i data-note
 * @returns {HTMLElement} la mateixa cel·la
 */
export function selectCell(root, cell) {
  const { pulse, note } = cell.dataset;
  root.querySelectorAll('.musical-cell.active').forEach(prev => {
    if (prev !== cell && prev.dataset.pulse === pulse) deselectCell(prev);
  });
  cell.classList.add('active');
  if (!cell.querySelector('.cell-label')) {
    const label = document.createElement('span');
    label.className = 'cell-label';
    label.textContent = `( ${pulse} , ${note} )`;
    cell.appendChild(label);
  }
  return cell;
}

/**
 * Silencis del plànol (reunió del SI 20/11/2026, Fase 2): cada pols sense
 * nota, de 0 a `upTo`, es dibuixa com a silenci (la línia discontínua i la
 * «s» de musical-grid) a la fila de la nota d'abans; abans de la primera
 * nota, a la fila d'aquesta. Sense notes, cap. Es refà sencer a cada crida.
 * @param {ParentNode} root - on hi ha les cel·les (el plànol o document)
 * @param {number} upTo - l'últim pols on es dibuixen (mentre sona l'aleatori,
 *   el pols on som: els silencis surten a mesura que sonen, com les notes)
 */
export function markRests(root, upTo) {
  root.querySelectorAll('.musical-cell.rest').forEach(c => c.classList.remove('rest', 'rest-start'));
  const rowAt = new Map();
  root.querySelectorAll('.musical-cell.active').forEach(c => rowAt.set(Number(c.dataset.pulse), c.dataset.note));
  const shown = [...rowAt.keys()].filter(p => p <= upTo).sort((a, b) => a - b);
  if (!shown.length) return;
  let row = rowAt.get(shown[0]);
  for (let pulse = 0; pulse <= upTo; pulse++) {
    if (rowAt.has(pulse)) { row = rowAt.get(pulse); continue; }
    root.querySelector(`.musical-cell[data-pulse="${pulse}"][data-note="${row}"]`)
      ?.classList.add('rest', 'rest-start');
  }
}

/**
 * La melodia que està sonant. Es fixa en prémer ▶, però un clic durant la
 * reproducció la canvia: el que es veu al plànol és el que sona. Fora de la
 * reproducció no guarda res (set/remove no fan res).
 */
export function createLiveSequence() {
  let byPulse = null;
  return {
    /** @param {Array<{pulse: number, note: number}>} notes */
    start(notes) {
      byPulse = new Map(notes.map(({ pulse, note }) => [pulse, note]));
    },
    stop() { byPulse = null; },
    isPlaying() { return byPulse !== null; },
    /** @returns {number|undefined} */
    noteAt(pulse) { return byPulse?.get(pulse); },
    set(pulse, note) { byPulse?.set(pulse, note); },
    remove(pulse) { byPulse?.delete(pulse); }
  };
}
