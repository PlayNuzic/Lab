// libs/app-common/note-names.js
// Noms de les notes (solfeig) a les línies sonores: una franja a l'esquerra dels
// números (reunió del SI 20/11/2026, Fase 4). Amb una escala, els sostinguts i els
// bemolls surten de la seva armadura, com a la Nova App i com al pentagrama. L'estil,
// l'amplada (`--note-names-w`) i el rosa són a nuzic-theme.css.

import { getNoteSpelling } from '../scales/index.js';

const SOLFEGE = { c: 'do', d: 're', e: 'mi', f: 'fa', g: 'sol', a: 'la', b: 'si' };
const SIGNS = { '#': '♯', b: '♭', '': '' };
const STORAGE_KEY = 'nuzic-note-names';

// Escala i transposició de l'app: la nota real d'una fila és `midi + semitones`. Són
// úniques per document, així els noms les conserven encara que l'app refaci la línia.
// Sense escala (cromàtica de do), sostinguts.
let spelling = getNoteSpelling('CROM', 0);
let semitones = 0;

/**
 * Nom d'una nota, escrit segons l'escala de l'app.
 * @param {number} midi - MIDI, o número de nota 0-11
 * @returns {string} '' si no és un enter
 */
export function noteName(midi) {
  if (!Number.isInteger(midi)) return '';
  const { letter, sign } = spelling[((midi % 12) + 12) % 12];
  return SOLFEGE[letter] + SIGNS[sign];
}

/**
 * Dibuixa (o redibuixa) la franja de noms d'una línia sonora. Sense files, la treu.
 * @param {HTMLElement} host - Element posicionat que conté la línia
 * @param {Array<{midi: number, top: string}>} rows - `top` CSS del centre de cada fila
 */
export function renderNoteNames(host, rows) {
  host.querySelector(':scope > .note-names')?.remove();
  if (!rows.length) return;

  const strip = document.createElement('div');
  strip.className = 'note-names';
  rows.forEach(({ midi, top }) => {
    const name = document.createElement('span');
    name.className = 'note-name';
    name.dataset.noteMidi = midi;
    name.style.top = top;
    name.textContent = noteName(midi + semitones);
    strip.appendChild(name);
  });
  host.appendChild(strip);
}

/**
 * Diu l'escala i la transposició de l'app, i reescriu els noms que ja es veuen.
 * Cal cridar-la a l'inici i cada cop que canvien.
 * @param {Object} [scale]
 * @param {string} [scale.scaleId] - Escala mare ('CROM' = sense escala)
 * @param {number} [scale.root] - Tònica de l'escala mare (0-11), no la del mode:
 *   la menor natural «la» fa servir la de «do»
 * @param {number} [scale.semitones] - Transposició (0-11)
 */
export function setNoteNamesScale({ scaleId = 'CROM', root = 0, semitones: transposition = 0 } = {}) {
  spelling = getNoteSpelling(scaleId, root);
  semitones = transposition;
  document.querySelectorAll('.note-name').forEach((name) => {
    name.textContent = noteName(Number(name.dataset.noteMidi) + semitones);
  });
}

// ========== AMAGAR-LOS DES DE LA CONSOLA ==========

function setVisible(visible) {
  if (visible) delete document.documentElement.dataset.noteNames;
  else document.documentElement.dataset.noteNames = 'off';
}

function applyStored() {
  let stored = null;
  try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* sense emmagatzematge */ }
  setVisible(stored !== 'off');
}

// Les columnes canvien d'amplada: els qui la mesuren (capçalera de compassos,
// editors alineats) ja es refan amb `resize`.
function notifyLayout() {
  window.dispatchEvent(new Event('resize'));
}

/**
 * A la consola: `nuzicNoteNames(false)` amaga els noms i `nuzicNoteNames(true)` els
 * torna a ensenyar. Es recorda en aquest navegador. Des de la pàgina del SI val per
 * a totes les apps.
 */
export function showNoteNames(visible = true) {
  setVisible(visible);
  try {
    if (visible) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, 'off');
  } catch { /* només val per a aquesta pàgina */ }
  notifyLayout();
}

if (typeof window !== 'undefined') {
  applyStored();
  // `storage` arriba als altres documents del mateix origen (els iframes del SI),
  // no al que fa el canvi. `key` és null quan es buida tot.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    applyStored();
    notifyLayout();
  });
  window.nuzicNoteNames = showNoteNames;
}
