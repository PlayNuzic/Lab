// App35: Plano con Fracción Compleja y secuencia N-iT
// Basat en App34 (N-iT editor inline d'App20) + adaptacions d'App33 (complex).
// Lg = floor(BASE_LG/n) * n variable; numerador n=2-6, denominador d=2-8.
// Grid 2D amb 12 notes (0-11) + soundline + editor N-iT sota el grid.
// Àudio melòdic amb selector d'instrument + so de cicle.

import { getMixer } from '../../libs/sound/index.js';
import { createMelodicAudioInitializer, setupAudioDefaults, CHANNEL_TIERS } from '../../libs/app-common/audio-init.js';
import { bindSharedSoundEvents } from '../../libs/app-common/audio.js';
import { initMixerMenu } from '../../libs/app-common/mixer-menu.js';
import { createPreferenceStorage, registerFactoryReset, setupThemeSync, setupMutePersistence } from '../../libs/app-common/preferences.js';
import createFractionEditor from '../../libs/app-common/fraction-editor.js';
import { attachHover } from '../../libs/shared-ui/hover.js';
import { showValidationWarning } from '../../libs/app-common/info-tooltip.js';
import {
  buildGridDOM,
  updateSoundline,
  updateMatrix
} from '../../libs/plano-modular/plano-grid.js';
import { createPlayheadController } from '../../libs/plano-modular/plano-playhead.js';
import { createPlanoGridEditor } from '../../libs/plano-modular/plano-grid-editor.js';
import { createBpmController } from '../../libs/app-common/bpm-controller.js';
import { addRepeatPress } from '../../libs/app-common/spinner-repeat.js';
import { buildSimple12Rows } from '../../libs/app-common/plano-grid-rows.js';
import {
  calculateVariableLg as _calcLg,
  getTotalSubdivisions as _getTotalSubdivs,
  filterInvalidNotes as _filterInvalid
} from '../../libs/plano-fraccion/fraction-math.js';
import { renderNoteBars, renderSilenceLines, removeOverlappingNotes as _removeOverlapping } from '../../libs/app-common/plano-note-renderer.js';
import { renderGhostPulseLines } from '../../libs/plano-fraccion/ghost-pulse.js';
import { gcd } from '../../libs/app-common/number-utils.js';
import { initIdleCaretFlash } from '../../libs/app-common/idle-caret-flash.js';
import { createIntervalLabelBar } from '../../libs/shared-ui/interval-label-bar.js';
import { setupRandomMenu } from '../../libs/random/menu.js';
import { reorderControls } from '../../libs/app-common/template.js';
import { followPlanoColumns, placeAlignedCell } from '../../libs/app-common/aligned-editor.js';
import { randomRhythm } from '../../libs/random/sequence.js';

// ========== CONSTANTS ==========
const BASE_LG = 12;              // Reference length (max pulses)
const DEFAULT_BPM = 60;
const MIN_BPM = 50;
const MAX_BPM = 150;
const DEFAULT_NUMERATOR = 2;     // 2/3 by default
const DEFAULT_DENOMINATOR = 3;
const MIN_NUMERATOR = 2;
const MAX_NUMERATOR = 6;
const MIN_DENOMINATOR = 2;       // min 2 for complex fractions
const MAX_DENOMINATOR = 8;

// Colors per rectangles iT
// Color únic per als note-bars: blau clar (`--nuzic-blue-light`) com a
// apps de plànol anteriors (App19/App20/App32/App33/App34). El highlight
// durant playback usa el blau intens via CSS box-shadow.
const VIBRANT_COLORS = ['#bdd9e6'];

// Notes per àudio
const NOTE_COUNT = 12;       // 12 notes (0-11)
const BASE_MIDI = 48;        // C3 = 48

// ========== STATE ==========
let audio = null;
let isPlaying = false;
let bpmController = null;
let currentNumerator = DEFAULT_NUMERATOR;
let currentDenominator = DEFAULT_DENOMINATOR;
let currentLg = BASE_LG;  // Recomputed via _calcLg whenever the numerator changes

// Notes array: { note: 0-11, startSubdiv: number, duration: number }
let notes = [];

// Grid elements
let gridElements = null;
let playheadController = null;

// DOM elements
// Timeline-integer and fraction labels inside the plano grid (used for highlight during playback).
// Referències VIVES cap als arrays interns de gridEditor (Trap 4): s'assignen
// un cop creat gridEditor i mai es reassignen — gridEditor fa `.length = 0` +
// reompliment intern, no substitueix l'array.
let gridIntegerLabels = [];
let gridFractionLabels = [];
let noteBars = [];     // Rectangles notes al grid

// Controllers
let fractionEditorController = null;
let randomMenu = null;  // Long-press random menu controller (read())

// Playback state
let playbackAbort = null;
let currentMetronomeSound = (() => {
  try {
    const stored = localStorage.getItem('baseSound');
    return stored || 'click9';
  } catch {
    return 'click9';
  }
})();

// ========== PREFERENCE STORAGE ==========
const preferenceStorage = createPreferenceStorage({ prefix: 'app35', separator: '::' });
const { load: loadOpt, save: saveOpt, clear: clearOpt } = preferenceStorage;

registerFactoryReset({
  storage: preferenceStorage,
  onBeforeReload: () => {}
});

// ========== SOUND EVENTS ==========
bindSharedSoundEvents({
  getAudio: () => audio,
  mapping: {
    baseSound: 'setBase',
    cycleSound: 'setCycle'
  }
});

// Listen for metronome sound changes
window.addEventListener('sharedui:baseSound', (e) => {
  if (e.detail?.sound) {
    currentMetronomeSound = e.detail.sound;
  }
});

// Listen for instrument changes - sync with audio engine
window.addEventListener('sharedui:instrument', async (e) => {
  if (e.detail?.instrument && audio && audio.setInstrument) {
    await audio.setInstrument(e.detail.instrument);
  }
});

// ========== DOM ELEMENTS ==========
const timelineWrapper = document.getElementById('timelineWrapper');
const playBtn = document.getElementById('playBtn');
const randomBtn = document.getElementById('randomBtn');
const resetBtn = document.getElementById('resetBtn');
const themeSelect = document.getElementById('themeSelect');
const baseSoundSelect = document.getElementById('baseSoundSelect');
const cycleSoundSelect = document.getElementById('cycleSoundSelect');
const mixerMenu = document.getElementById('mixerMenu');

// .middle layout elements (fraction slot + info pastilles in .middle).
let fractionSlot = null;
let sumDisplay = null;
let availableDisplay = null;
let zigzagEditor = null;

// ========== HOVER TOOLTIPS ==========
if (playBtn) attachHover(playBtn, { text: 'Play / Stop' });
if (randomBtn) attachHover(randomBtn, { text: 'Aleatorizar fracción y notas' });
if (resetBtn) attachHover(resetBtn, { text: 'Reset App' });

// ========== MIXER SETUP ==========
// Canals registrats al motor; setupAudioDefaults dins initAudio() els
// personalitza via CHANNEL_TIERS.MELODIC_FULL.
const globalMixer = getMixer();

// ========== THEME & MUTE PERSISTENCE ==========
const muteButton = document.getElementById('muteBtn');
setupThemeSync({ storage: preferenceStorage, selectEl: themeSelect });
setupMutePersistence({
  storage: preferenceStorage,
  getAudioInstance: () => audio,
  muteButton
});

// ========== MIXER MENU ==========
const mixerTriggers = [playBtn].filter(Boolean);

initMixerMenu({
  menu: mixerMenu,
  triggers: mixerTriggers,
  channels: [
    { id: 'start', label: 'P0', allowSolo: true },
    { id: 'pulse', label: 'Pulso', allowSolo: true },
    { id: 'subdivision', label: 'Subdivisión', allowSolo: true },
    { id: 'instrument', label: 'Instrumento', allowSolo: true },
    { id: 'master', label: 'Master', allowSolo: false, isMaster: true }
  ]
});

// ========== AUDIO INITIALIZATION ==========
const _baseInitAudio = createMelodicAudioInitializer({
  defaultInstrument: 'piano'
});

async function initAudio() {
  if (!audio) {
    audio = await _baseInitAudio();
    if (audio) {
      setupAudioDefaults(audio, { channels: CHANNEL_TIERS.MELODIC_FULL });
    }

    // Apply saved mute state
    const savedMute = loadOpt('mute');
    if (audio && savedMute === '1' && typeof audio.setMute === 'function') {
      audio.setMute(true);
    }

    // Configure sounds from dropdowns (like createRhythmAudioInitializer does)
    // This ensures the metronome and cycle sounds are properly initialized
    if (audio && baseSoundSelect?.dataset?.value && typeof audio.setBase === 'function') {
      await audio.setBase(baseSoundSelect.dataset.value);
    }
    if (audio && cycleSoundSelect?.dataset?.value && typeof audio.setCycle === 'function') {
      await audio.setCycle(cycleSoundSelect.dataset.value);
    }

    if (typeof window !== 'undefined') {
      window.__labAudio = audio;
      window.NuzicAudioEngine = audio;
    }
  }
  return audio;
}

if (typeof window !== 'undefined') {
  window.__labInitAudio = initAudio;
  // Initialize audio on first interaction to ensure NuzicAudioEngine is ready
  // before instrument-dropdown tries to preload instruments
  document.addEventListener('click', () => initAudio(), { once: true });
  document.addEventListener('touchstart', () => initAudio(), { once: true });
}

// ========== EDITOR DE GRAELLA (compartit, H-01) ==========
// Factory amb context (Trap 1): l'estat de drag/labels/scroll-sync viu dins
// la closure de gridEditor, no a nivell de mòdul d'aquesta app. `getFraction`
// és VIU (es llegeix a cada crida) perquè App35 és la variant COMPLEXA amb
// numerador i denominador editables — no hi ha cap sync addicional necessari.
const gridEditor = createPlanoGridEditor({
  getGridElements: () => gridElements,
  getFraction: () => ({ lg: currentLg, numerator: currentNumerator, denominator: currentDenominator }),
  initAudio,
  getBpm: () => bpmController?.getValue() || DEFAULT_BPM,
  getNotes: () => notes,
  onNoteCreated: addNote,
  getInfoDisplays: () => ({ sum: sumDisplay, available: availableDisplay }),
  noteCount: NOTE_COUNT,
  baseMidi: BASE_MIDI,
  previewMaxSeconds: 2
});
// Referències vives (Trap 4): gridEditor reomple aquests arrays in-place
// (`.length = 0` + reompliment), mai els reassigna — es poden capturar un
// cop i quedar-se vàlides per sempre.
gridIntegerLabels = gridEditor.getIntegerLabels();
gridFractionLabels = gridEditor.getFractionLabels();

// ========== UTILITY FUNCTIONS ==========

function getTotalSubdivisions() {
  return _getTotalSubdivs(currentLg, currentNumerator, currentDenominator);
}

// ========== MIDDLE LAYOUT (info pastilles + fraction) ==========
// LU-04: la fracció va ANCORADA A L'ESQUERRA de `.middle` i el grup de
// pastilles d'info a la dreta en absolut (Patró App30 — vegeu styles.css
// `.middle`). Els comentaris antics deien "fraction centered": era l'estat
// previ a la migració, el CSS actual no centra res.
function buildMiddleLayout() {
  const middle = document.querySelector('.middle');
  if (!middle) return null;

  middle.innerHTML = '';
  middle.classList.add('app35-middle');

  // Info pastilles group
  const infoGroup = document.createElement('div');
  infoGroup.className = 'itfr-info-group';

  const sumBox = document.createElement('div');
  sumBox.className = 'bpm-inline visible param sum-it';
  sumBox.innerHTML = `
    <span class="abbr">Suma iT</span>
    <div class="circle">
      <input id="sumItDisplay" type="text" value="0" readonly />
    </div>
  `;

  const dispBox = document.createElement('div');
  dispBox.className = 'bpm-inline visible param it-disponibles';
  dispBox.innerHTML = `
    <span class="abbr">iT Disponibles</span>
    <div class="circle">
      <input id="itDisponiblesDisplay" type="text" value="0" readonly />
    </div>
  `;

  infoGroup.appendChild(sumBox);
  infoGroup.appendChild(dispBox);
  middle.appendChild(infoGroup);

  // Fraction slot (center column)
  fractionSlot = document.createElement('div');
  fractionSlot.className = 'itfr-fraction-slot';
  middle.appendChild(fractionSlot);

  // Resolve info displays
  sumDisplay = document.getElementById('sumItDisplay');
  availableDisplay = document.getElementById('itDisponiblesDisplay');

  return middle;
}

function createGrid() {
  // Create grid container AFTER timeline-wrapper (nuzic order: timeline →
  // grid → editor → controls; here there's no editor so grid becomes the
  // dominant visual element, replacing the timeline).
  let gridContainer = document.getElementById('gridContainer');
  if (!gridContainer) {
    gridContainer = document.createElement('div');
    gridContainer.id = 'gridContainer';
    gridContainer.className = 'grid-container';
    if (timelineWrapper && timelineWrapper.parentNode) {
      timelineWrapper.parentNode.insertBefore(gridContainer, timelineWrapper.nextSibling);
    }
  }

  // Build grid DOM
  gridElements = buildGridDOM(gridContainer);

  // ResizeObserver: refresh cellWidth on viewport changes so note bars
  // stay aligned with the dynamic 1fr columns. Debounced via rAF.
  if (gridElements?.matrixContainer && typeof ResizeObserver !== 'undefined') {
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        gridEditor.refreshCellWidth();
        renderNotes();
        renderGhostLines();
      });
    });
    ro.observe(gridElements.matrixContainer);
  }

  // Create playhead controller. With columnSizing='fr' we pass 0 so the
  // controller uses DOM-based positioning (cell.offsetLeft) — see
  // plano-playhead.js line 42-51.
  // `domOffset: -1` perquè el playhead caigui exactament a
  // `cell.offsetLeft` (alineat amb el pulse-number, igual que App33/App34).
  playheadController = createPlayheadController(
    gridElements.matrixContainer,
    () => 0,
    0,
    -1  // domOffset
  );

  // Cancel·lar `marginLeft: -4px` heretat de createPlayhead.
  const playheadEl = gridElements.matrixContainer.querySelector('.plano-playhead');
  if (playheadEl) playheadEl.style.marginLeft = '0';

  renderGrid();
}

function renderGrid() {
  if (!gridElements) return;

  const rows = buildSimple12Rows();
  const columns = getTotalSubdivisions();

  // Update soundline (Y-axis: notes 11 to 0)
  updateSoundline(gridElements.soundlineContainer, rows);

  // Update matrix with columnSizing='fr' — cells fill all horizontal space.
  updateMatrix(gridElements.matrixContainer, rows, columns, {
    columnSizing: 'fr',
    onCellClick: null
  });

  const n = currentNumerator;
  const d = currentDenominator;

  // Mark integer-pulse cells. In complex fractions each cell is n/d pulses,
  // so integer pulses occur where `(colIndex * n) % d === 0`. For n=1 this
  // reduces to `colIndex % d === 0` (simple-fraction case).
  const cells = gridElements.matrixContainer.querySelectorAll('.plano-cell');
  cells.forEach(cell => {
    const colIndex = parseInt(cell.dataset.colIndex, 10);
    if ((colIndex * n) % d === 0) {
      cell.classList.add('pulse-boundary');
    }
  });

  // Render fractional timeline in grid
  gridEditor.renderGridTimeline();

  // Read actual cell width from DOM now that grid is rendered.
  gridEditor.refreshCellWidth();

  // Ghost pulse lines: vertical markers for integer pulses that don't land
  // on a grid cell boundary (they fall between cells because each cell is
  // n/d pulses wide). E.g. with 2/3, pulses 1, 3, 5, ... are ghost.
  renderGhostLines();

  // Attach drag handlers to cells
  gridEditor.attachGridDragHandlers();

  // Sync scroll
  gridEditor.syncGridScrolls();

  // Render existing notes (uses cellWidth for positioning bars).
  renderNotes();

  // Update info displays
  gridEditor.updateInfoDisplays();
}

function renderGhostLines() {
  const matrix = gridElements?.matrixContainer?.querySelector('.plano-matrix');
  const cellWidth = gridEditor.getCellWidth();
  if (!matrix || !cellWidth) return;
  renderGhostPulseLines(matrix, {
    lg: currentLg,
    numerator: currentNumerator,
    denominator: currentDenominator,
    cellWidth
  });
}

// ========== NUZIC N-iT EDITOR ==========
// Editor de dues files (N rosa / iTfr groc) alineat amb el plànol: cada nota
// ocupa, a les dues files, les columnes (subdivisions) del seu iTfr
// (libs/app-common/aligned-editor.js). Adaptat d'App20. Pairs are
// committed as the user types alternately into N and iT inputs. The editor
// is the authoritative source: every commit calls `handleZigzagChange` which
// rebuilds `notes[]` and re-renders the 2D grid. Direct grid edits sync back
// via `syncGridToZigzag()` → `zigzagEditor.setPairs()`.
//
// Differences vs App20 (which uses NrR note+registry):
//   - N value is a bare note 0-11 (no registry) or 'S' for silence.
//   - No `validateNoteRegistry` — the range check is inline.
//   - Només «1» espera (2000 ms) el 2n dígit de 10/11; cada fila té la seva
//     espera i sortir de la casella llegeix el que hi ha escrit.
//
// Validation rules (aligned with legacy createGridEditor behaviour):
//   N      → 0..11 or 'S'            error "N: 0-11 o S" / "Nota 12 fuera de rango (0-11)"
//   iT     → ≥ 1                      error "iT debe ser ≥ 1"
//   iT     → ≤ remaining (maxTotalPulse − currentSum) error "iT máximo: N"
//   Full   → tooltip "Longitud completa" on the last iT cell
//   Edit of a committed cell that breaks a rule → revert to original value.
//   Buidar una casella desada (N o iT) → treu la nota, com un clic al plànol.
//
// Note: App20 ships a hardcoded `iT: 1-8` upper bound because its pulse
// range is fixed at 0-7. App34/App35 have variable `maxTotalPulse` (up to
// 96 for Lg=12, d=8, n=1), so no hardcoded ceiling — the `remaining`
// check is the only upper bound.
function initZigzagEditor() {
  const container = document.getElementById('zigzagEditorContainer');
  if (!container) return;

  container.innerHTML = '';
  container.classList.add('nit-editor');

  // ---- DOM structure ----
  // Cada fila: etiqueta + finestra (.nit-editor-cells) amb la tira de
  // caselles a dins, que té les columnes del plànol.
  function createRow(type, text) {
    const bar = document.createElement('div');
    bar.className = 'nit-editor-bar';
    const label = document.createElement('div');
    label.className = `nit-editor-label ${type}-label`;
    label.textContent = text;
    const view = document.createElement('div');
    view.className = 'nit-editor-cells';
    const track = document.createElement('div');
    track.className = 'nit-editor-track';
    view.appendChild(track);
    bar.append(label, view);
    container.appendChild(bar);
    return track;
  }
  const nCells = createRow('n', 'N');
  const itCells = createRow('it', 'iTfr');
  itCells.dataset.row = 'temps';

  const planoMatrix = gridElements?.matrixContainer;
  const followers = planoMatrix
    ? [nCells, itCells].map(track => followPlanoColumns(track, planoMatrix))
    : [];

  // ---- State ----
  let entries = [];            // [{ note, temporalInterval, isRest }]
  let pendingN = null;         // number | 'S' | null
  let pendingIT = null;        // number | null
  // Cada fila té la seva espera (la N, per si «1» acaba sent 10 o 11; l'iT,
  // per si arriba el 2n dígit). Abans n'hi havia una de sola i escriure l'iT
  // cancel·lava l'espera de la N: la nota es perdia.
  const waitTimers = { n: null, it: null };
  // Cada renderCells crea caselles noves; les velles no han de fer res si
  // encara reben un blur en treure-les del DOM.
  let renderGen = 0;
  let maxTotalPulse = getTotalSubdivisions();
  let suppressNotify = false;  // set when setPairs() drives the change

  const currentSum = () => entries.reduce((s, e) => s + (e.temporalInterval || 0), 0);

  function cancelWait(type) {
    clearTimeout(waitTimers[type]);
    waitTimers[type] = null;
  }

  function cancelAutoJump() {
    cancelWait('n');
    cancelWait('it');
  }

  // ---- Tooltip (single DOM node shared across cells) ----
  function showTooltip(cell, message) {
    let tooltip = document.querySelector('.nit-editor-tooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.className = 'nit-editor-tooltip';
      document.body.appendChild(tooltip);
    }
    tooltip.textContent = message;
    const rect = cell.getBoundingClientRect();
    tooltip.style.left = `${rect.left + rect.width / 2}px`;
    tooltip.style.top = `${rect.top - 8}px`;
    tooltip.style.transform = 'translate(-50%, -100%)';
    tooltip.classList.add('visible');
    setTimeout(() => tooltip.classList.remove('visible'), 1500);
  }

  // ---- Parsing ----
  // Accepts: 'S'/'s' → silence, '0'..'11' → note. Returns 'S' | number | null.
  function parseN(raw) {
    const val = raw.trim();
    if (/^[sS]$/.test(val)) return 'S';
    if (/^\d+$/.test(val)) {
      const n = parseInt(val, 10);
      if (n >= 0 && n <= 11) return n;
    }
    return null;
  }
  const formatN = entry => (entry.isRest ? 'S' : String(entry.note));

  // ---- Cell factories ----
  function createValueCell(type, displayValue, entryIndex) {
    const cell = document.createElement('input');
    cell.type = 'text';
    cell.inputMode = type === 'it' ? 'numeric' : 'text';
    cell.maxLength = 2;
    cell.className = `nit-editor-cell ${type}-cell`;
    cell.value = displayValue;
    cell.dataset.entryIndex = entryIndex;
    cell.readOnly = false;

    let originalValue = cell.value;

    cell.addEventListener('focus', () => {
      originalValue = cell.value;
      cell.select();
    });

    cell.addEventListener('blur', () => {
      const val = cell.value.trim();
      if (val === originalValue) return;
      const idx = parseInt(cell.dataset.entryIndex, 10);
      const entry = entries[idx];
      if (!entry) { cell.value = originalValue; return; }

      // Buidar la casella (N o iT) i sortir-ne treu la nota, igual que un
      // clic sobre la nota al plànol: al mig en queda el silenci (les notes
      // següents no es mouen) i al final desapareix. Abans la casella tornava
      // al valor d'abans i no hi havia manera d'esborrar una nota escrivint.
      if (!val) {
        removeEntry(idx);
        return;
      }

      if (type === 'n') {
        const parsed = parseN(val);
        if (parsed === null) {
          showTooltip(cell, 'N: 0-11 o S');
          cell.value = originalValue;
          return;
        }
        if (parsed === 'S') { entry.isRest = true; entry.note = 0; }
        else {
          entry.isRest = false;
          entry.note = parsed;
          // Editar la N d'una entrada existent també fa sonar la nota nova.
          gridEditor.playNotePreview({ note: entry.note, duration: entry.temporalInterval });
        }
      } else {
        const num = parseInt(val, 10);
        if (isNaN(num) || num < 1) {
          showTooltip(cell, 'iT debe ser ≥ 1');
          cell.value = originalValue;
          return;
        }
        const oldIT = entry.temporalInterval;
        const newSum = currentSum() - oldIT + num;
        if (newSum > maxTotalPulse) {
          showTooltip(cell, `iT máximo: ${maxTotalPulse - currentSum() + oldIT}`);
          cell.value = originalValue;
          return;
        }
        entry.temporalInterval = num;
      }

      notifyChange();
      renderCells();
    });

    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); cell.blur(); return; }
      if (e.key === 'Tab') {
        e.preventDefault();
        cell.blur();
        const parent = type === 'n' ? nCells : itCells;
        const all = Array.from(parent.querySelectorAll('.nit-editor-cell'));
        const i = all.indexOf(cell);
        const next = e.shiftKey ? all[i - 1] : all[i + 1];
        if (next) next.focus();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const parent = type === 'n' ? nCells : itCells;
        const all = Array.from(parent.querySelectorAll('.nit-editor-cell'));
        const i = all.indexOf(cell);
        const next = e.key === 'ArrowRight' ? all[i + 1] : all[i - 1];
        if (next) { e.preventDefault(); next.focus(); }
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const other = type === 'n' ? itCells : nCells;
        const entryIdx = parseInt(cell.dataset.entryIndex, 10);
        const match = other.querySelector(`.nit-editor-cell[data-entry-index="${entryIdx}"]`);
        if (match) match.focus();
      }
    });

    return cell;
  }

  // Llegeix el text d'una casella per escriure i el deixa com a valor
  // pendent de la seva fila. Si no és vàlid, avisa, buida la casella i
  // torna false.
  function resolveInput(type, cell) {
    const val = (cell.value || '').trim();
    if (!val) return true;
    if (type === 'n') {
      pendingN = parseN(val);
      if (pendingN === null) {
        showTooltip(cell, /^\d+$/.test(val) ? `Nota ${val} fuera de rango (0-11)` : 'N: 0-11 o S');
        cell.value = '';
        return false;
      }
      if (pendingN === 'S') cell.value = 'S';
      return true;
    }
    pendingIT = null;
    const num = parseInt(val, 10);
    const remaining = maxTotalPulse - currentSum();
    if (!Number.isFinite(num) || num < 1) {
      showTooltip(cell, 'iT debe ser ≥ 1');
      cell.value = '';
      return false;
    }
    if (num > remaining) {
      showTooltip(cell, `iT máximo: ${remaining}`);
      cell.value = '';
      return false;
    }
    pendingIT = num;
    return true;
  }

  // Després de llegir una fila: amb la parella plena, es desa la nota; si
  // no, el focus passa a l'altra fila.
  function advanceFrom(type) {
    if (pendingN !== null && pendingIT !== null) { commitEntry(); return; }
    const target = (type === 'n' ? itCells : nCells).querySelector('.active-input');
    if (target) target.focus();
  }

  function createInputCell(type) {
    const cell = document.createElement('input');
    cell.type = 'text';
    cell.inputMode = type === 'it' ? 'numeric' : 'text';
    cell.maxLength = 2;
    cell.className = `nit-editor-cell ${type}-cell active-input`;
    cell.readOnly = false;
    const gen = renderGen;

    cell.addEventListener('input', () => {
      const val = cell.value;
      // El text ha canviat: el valor d'abans ja no compta fins que es torni
      // a llegir. Buidar la casella, doncs, en treu el valor pendent.
      cancelWait(type);
      if (type === 'n') pendingN = null; else pendingIT = null;
      if (val === '') return;

      if (type === 'n') {
        // S = silenci, a l'instant.
        if (/^[sS]$/.test(val)) {
          resolveInput('n', cell);
          advanceFrom('n');
          return;
        }

        // Un sol dígit: només "1" és ambigu (pot ser 10/11) → espera 2000ms per
        // si arriba un 2n dígit; la resta es llegeix directe. Sortir de la
        // casella també el llegeix (blur).
        if (val === '1') {
          waitTimers.n = setTimeout(() => {
            waitTimers.n = null;
            if (resolveInput('n', cell)) advanceFrom('n');
          }, 2000);
          return;
        }

        // Un altre dígit, o dos ("10"/"11"; "12" avisa que és fora de rang).
        if (/^\d{1,2}$/.test(val)) {
          if (resolveInput('n', cell)) advanceFrom('n');
          return;
        }

        // Qualsevol altra cosa no és una nota.
        cell.value = '';
        return;
      }

      // iT: positive integer bounded by remaining subdivisions. No
      // hardcoded upper limit — `remaining` (maxTotalPulse - currentSum)
      // is the only ceiling, matching the legacy createGridEditor.
      if (!/^\d+$/.test(val)) { cell.value = ''; return; }
      const num = parseInt(val, 10);
      const remaining = maxTotalPulse - currentSum();

      // Un sol dígit ambigu (num*10 ≤ remaining, encara pot ser 2-dígit) →
      // espera 2000ms per si arriba el 2n dígit; la resta es llegeix directe.
      if (/^\d$/.test(val) && num >= 1 && num * 10 <= remaining) {
        waitTimers.it = setTimeout(() => {
          waitTimers.it = null;
          if (resolveInput('it', cell)) advanceFrom('it');
        }, 2000);
        return;
      }

      if (resolveInput('it', cell)) advanceFrom('it');
    });

    // Sortir de la casella amb un valor escrit i encara no llegit (el «1» que
    // espera el 2n dígit, l'iT que també l'espera) el llegeix ara: és el que
    // la persona veu escrit. Si amb això la parella és plena, es desa la nota;
    // el focus només torna a l'editor si la persona hi continua.
    cell.addEventListener('blur', (e) => {
      if (gen !== renderGen) return; // caselles d'un render anterior
      const pending = type === 'n' ? pendingN : pendingIT;
      if (!cell.value.trim() || pending !== null) return;
      cancelWait(type);
      if (!resolveInput(type, cell)) return;
      if (pendingN !== null && pendingIT !== null) {
        const staysInEditor = !!e.relatedTarget && container.contains(e.relatedTarget);
        commitEntry({ refocus: staysInEditor });
      }
    });

    cell.addEventListener('keydown', (e) => {
      // Enter / Tab → "ja he acabat": llegeix el valor de seguida (sense
      // esperar l'auto-salt) i salta a la fila parella; commit si el parell
      // N+iT és ple.
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        cancelWait(type);
        if (resolveInput(type, cell)) advanceFrom(type);
        return;
      }

      // Backspace on empty: unwind pending state, then pop last entry.
      if (e.key === 'Backspace' && !cell.value) {
        e.preventDefault();
        cancelWait(type);
        if (type === 'it') {
          if (pendingIT !== null) pendingIT = null;
          else if (pendingN !== null) {
            pendingN = null;
            const nInput = nCells.querySelector('.active-input');
            if (nInput) { nInput.value = ''; nInput.focus(); }
          } else if (entries.length > 0) {
            entries.pop();
            notifyChange();
            renderCells();
          }
        } else {
          if (pendingN !== null) pendingN = null;
          else if (entries.length > 0) {
            entries.pop();
            notifyChange();
            renderCells();
          }
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const parent = type === 'n' ? nCells : itCells;
        const all = Array.from(parent.querySelectorAll('.nit-editor-cell'));
        const i = all.indexOf(cell);
        const next = e.key === 'ArrowRight' ? all[i + 1] : all[i - 1];
        if (next) { e.preventDefault(); next.focus(); }
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const other = type === 'n' ? itCells : nCells;
        const target = other.querySelector('.active-input') || other.querySelector('.nit-editor-cell');
        if (target) target.focus();
      }
    });

    return cell;
  }

  // ---- Commit ----
  // refocus: false quan es desa en sortir de la casella cap a fora de
  // l'editor (play, plànol…): no se li ha de prendre el focus.
  function commitEntry({ refocus = true } = {}) {
    if (pendingN === null || pendingIT === null) return;
    if (pendingN === 'S') {
      entries.push({ note: 0, temporalInterval: pendingIT, isRest: true });
    } else {
      entries.push({ note: pendingN, temporalInterval: pendingIT, isRest: false });
      // La nota entrada des de l'editor sona igual que quan es crea des de la
      // graella (mateix preview compartit de plano-grid-editor).
      gridEditor.playNotePreview({ note: pendingN, duration: pendingIT });
    }
    pendingN = null;
    pendingIT = null;
    notifyChange();
    renderCells({ refocus });
    if (currentSum() >= maxTotalPulse) showTooltip(itCells.lastElementChild, 'Longitud completa');
  }

  // Treu la nota de l'entrada idx com ho fa un clic sobre la nota al plànol
  // (removeNote → syncGridToZigzag): els forats entre notes tornen a ser
  // silencis, així que al mig en queda un silenci (fos amb els veïns) i al
  // final desapareix. Buidar un silenci no canvia res.
  function removeEntry(idx) {
    const kept = entriesToPairs().filter((p, i) => i !== idx && !p.isRest);
    const rebuilt = [];
    let cursor = 0;
    for (const p of kept) {
      if (p.pulse > cursor) rebuilt.push({ note: 0, temporalInterval: p.pulse - cursor, isRest: true });
      rebuilt.push({ note: p.note, temporalInterval: p.temporalInterval, isRest: false });
      cursor = p.pulse + p.temporalInterval;
    }
    entries = rebuilt;
    notifyChange();
    renderCells();
  }

  // ---- Sync ----
  function entriesToPairs() {
    let pulse = 0;
    return entries.map(e => {
      const pair = {
        note: e.isRest ? null : e.note,
        pulse,
        temporalInterval: e.temporalInterval,
        isRest: e.isRest || false
      };
      pulse += e.temporalInterval;
      return pair;
    });
  }

  function notifyChange() {
    if (suppressNotify) return;
    handleZigzagChange(entriesToPairs());
  }

  // ---- Render ----
  function renderCells({ refocus = true } = {}) {
    renderGen++;
    nCells.replaceChildren();
    itCells.replaceChildren();

    // Una iT pendent que ja no hi cap (s'ha allargat una nota d'abans) es
    // descarta: la nota desada passaria de la longitud.
    if (pendingIT !== null && pendingIT > maxTotalPulse - currentSum()) pendingIT = null;

    // Cada nota, a les dues files, comença a la subdivisió on sona (suma dels
    // iT anteriors) i n'ocupa tantes com el seu iT. `data-pulse`/`data-it`:
    // el play hi busca la casella que sona (highlightBarAtPosition).
    let start = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const iT = entry.temporalInterval;
      const nCell = createValueCell('n', formatN(entry), i);
      const itCell = createValueCell('it', String(iT), i);
      for (const cell of [nCell, itCell]) {
        placeAlignedCell(cell, start, iT);
        cell.dataset.pulse = String(start);
        cell.dataset.it = String(iT);
      }
      nCell.classList.toggle('is-silence', !!entry.isRest);
      nCells.appendChild(nCell);
      itCells.appendChild(itCell);
      start += iT;
    }

    // Si queda temps: les caselles per escriure la nota següent, on començarà.
    const full = start >= maxTotalPulse || maxTotalPulse <= 0;
    if (!full) {
      const nInput = createInputCell('n');
      const itInput = createInputCell('it');
      placeAlignedCell(nInput, start);
      placeAlignedCell(itInput, start);
      // El que ja s'ha escrit de la nota següent (una N o una iT que esperen
      // la seva parella) es continua veient: el que hi ha escrit és el que
      // compta.
      if (pendingN !== null) nInput.value = String(pendingN);
      if (pendingIT !== null) itInput.value = String(pendingIT);
      nCells.appendChild(nInput);
      itCells.appendChild(itInput);

      // Primer la N i, després, l'iT: el focus va a la que falta (abans,
      // després d'entrar la N l'última, saltava a l'iT de la nota següent).
      if (refocus) {
        const focusTarget = pendingN !== null && pendingIT === null ? itInput : nInput;
        setTimeout(() => focusTarget?.focus({ preventScroll: true }), 30);
      }
    }
  }

  renderCells();

  // ---- Public API (matches the old createGridEditor surface) ----
  zigzagEditor = {
    getPairs: () => entriesToPairs().map(p => ({ ...p })),

    setPairs: (pairs) => {
      suppressNotify = true;
      entries = pairs
        .filter(p => p.isRest || (p.note !== null && p.note !== undefined))
        .map(p => ({
          note: p.isRest ? 0 : p.note,
          temporalInterval: p.temporalInterval || 1,
          isRest: p.isRest || false
        }));
      pendingN = null;
      pendingIT = null;
      cancelAutoJump();
      renderCells();
      suppressNotify = false;
    },

    clear: () => {
      suppressNotify = true;
      entries = [];
      pendingN = null;
      pendingIT = null;
      cancelAutoJump();
      renderCells();
      suppressNotify = false;
    },

    clearHighlights: () => {},

    setMaxTotalPulse: (n) => {
      maxTotalPulse = Math.max(0, n || 0);
      // Trim entries that no longer fit.
      let running = 0;
      const kept = [];
      for (const e of entries) {
        if (running + e.temporalInterval > maxTotalPulse) break;
        kept.push(e);
        running += e.temporalInterval;
      }
      if (kept.length !== entries.length) {
        entries = kept;
        notifyChange();
      }
      renderCells();
    },

    destroy: () => {
      cancelAutoJump();
      followers.forEach(f => f.destroy());
      container.innerHTML = '';
    }
  };
}

function handleZigzagChange(pairs) {
  const newNotes = [];
  let currentStart = 0;
  pairs.forEach(pair => {
    if (!pair.temporalInterval) return;
    if (pair.isRest) {
      newNotes.push({ note: null, startSubdiv: currentStart, duration: pair.temporalInterval, isRest: true });
    } else if (pair.note !== null) {
      newNotes.push({ note: pair.note, startSubdiv: currentStart, duration: pair.temporalInterval });
    }
    currentStart += pair.temporalInterval;
  });
  notes = newNotes;
  renderNotes();
  gridEditor.updateInfoDisplays();
}

function syncGridToZigzag() {
  if (!zigzagEditor) return;
  const sorted = [...notes].filter(n => !n.isRest).sort((a, b) => a.startSubdiv - b.startSubdiv);
  const pairs = [];
  let cursor = 0;
  for (const noteData of sorted) {
    if (noteData.startSubdiv > cursor) {
      pairs.push({ note: null, pulse: cursor, temporalInterval: noteData.startSubdiv - cursor, isRest: true });
    }
    pairs.push({ note: noteData.note, pulse: noteData.startSubdiv, temporalInterval: noteData.duration });
    cursor = noteData.startSubdiv + noteData.duration;
  }
  zigzagEditor.setPairs(pairs);
}

// (pulse-start alignment handled via CSS `transform: translateX(-50%)`.)

// ========== NOTE RENDERING ==========
function renderNotes() {
  const totalColumns = getTotalSubdivisions();
  renderNoteBars({
    matrixContainer: gridElements?.matrixContainer,
    notes,
    totalColumns,            // % EXACTE (encaixa amb les columnes 1fr)
    noteCount: NOTE_COUNT,
    colors: VIBRANT_COLORS,
    onClickNote: removeNote,
    formatBarLabel: (n) => n.note   // número de nota dins el rectangle (no l'iT)
  });
  // `leadingGap: true` → també es pinta el silenci abans de la primera nota.
  // Els segments retornats reben halter discontinu (com els silencis explícits).
  const gaps = renderSilenceLines({ matrixContainer: gridElements?.matrixContainer, notes, totalColumns, noteCount: NOTE_COUNT, leadingGap: true });
  renderNoteHalters(gaps);
}

// Halter d'iT sota cada note-bar (patró App13/App20/App30/App32/App33/App34).
// Notes: sòlid. Silencis (isRest explícits + forats calculats `gaps`): DISCONTINU,
// alineat amb la fila on viu la seva línia de silenci.
function renderNoteHalters(gaps = []) {
  const matrix = gridElements?.matrixContainer?.querySelector('.plano-matrix');
  if (!matrix) return;

  matrix.querySelectorAll('.note-halter').forEach(el => el.remove());

  const firstCell = matrix.querySelector('.plano-cell');
  const cellH = firstCell?.offsetHeight || 32;
  const totalColumns = getTotalSubdivisions();
  if (!totalColumns) return;

  const drawHalter = (startSubdiv, duration, row, dashed) => {
    const rowIndex = (NOTE_COUNT - 1) - row;
    const barHeight = cellH - 2;
    const barTop = (rowIndex + 1) * cellH - barHeight / 2;
    const halter = createIntervalLabelBar({
      startPercent: (startSubdiv / totalColumns) * 100,
      widthPercent: (duration / totalColumns) * 100,
      label: duration,
      variant: dashed ? 'dashed' : 'solid'
    });
    halter.classList.add('note-halter');
    halter.style.top = `${barTop + barHeight}px`;
    matrix.appendChild(halter);
  };

  let lastNoteRow = Math.floor(NOTE_COUNT / 2);
  notes.forEach((noteData) => {
    const isRest = !!noteData.isRest;
    const noteRow = isRest ? lastNoteRow : noteData.note;
    if (!isRest) lastNoteRow = noteData.note;
    drawHalter(noteData.startSubdiv, noteData.duration, noteRow, isRest);
  });

  // Forats calculats (silenci inicial + forats no coberts entre notes).
  gaps.forEach((gap) => drawHalter(gap.startSubdiv, gap.duration, gap.row, true));
}

// ========== NOTE MANAGEMENT ==========
function removeOverlappingNotes(startSubdiv, duration) {
  notes = _removeOverlapping(notes, startSubdiv, duration);
}

function addNote(noteData) {
  // Monophonic mode: remove ALL notes that overlap in columns (any row)
  removeOverlappingNotes(noteData.startSubdiv, noteData.duration);

  notes.push(noteData);
  notes.sort((a, b) => a.startSubdiv - b.startSubdiv || a.note - b.note);
  renderNotes();
  gridEditor.updateInfoDisplays();
  syncGridToZigzag();
}

function removeNote(idx) {
  notes.splice(idx, 1);
  renderNotes();
  gridEditor.updateInfoDisplays();
  syncGridToZigzag();
}

function clearNotes() {
  notes = [];
  renderNotes();
  gridEditor.updateInfoDisplays();
  syncGridToZigzag();
}

// ========== FRACTION EDITOR ==========
function initFractionEditorController() {
  if (!fractionSlot) return;

  currentNumerator = DEFAULT_NUMERATOR;
  currentDenominator = DEFAULT_DENOMINATOR;
  currentLg = _calcLg(currentNumerator, BASE_LG);

  const controller = createFractionEditor({
    mode: 'block',
    host: fractionSlot,
    defaults: { numerator: DEFAULT_NUMERATOR, denominator: DEFAULT_DENOMINATOR },
    autoReduce: true,
    startEmpty: false,
    minNumerator: MIN_NUMERATOR,
    maxNumerator: MAX_NUMERATOR,
    minDenominator: MIN_DENOMINATOR,
    maxDenominator: MAX_DENOMINATOR,
    storage: {},
    addRepeatPress,
    labels: {
      numerator: {
        placeholder: 'n',
        ariaUp: 'Incrementar numerador',
        ariaDown: 'Decrementar numerador'
      },
      denominator: {
        placeholder: 'd',
        ariaUp: 'Incrementar denominador',
        ariaDown: 'Decrementar denominador'
      }
    },
    onChange: ({ cause }) => {
      if (cause !== 'init') {
        handleFractionChange();
      }
    }
  });

  fractionEditorController = controller || null;

  // Complex mode: both numerator and denominator editable.
  if (fractionEditorController && typeof fractionEditorController.setComplexMode === 'function') {
    fractionEditorController.setComplexMode();
  }
}

function handleFractionChange() {
  if (!fractionEditorController) return;

  const fraction = fractionEditorController.getFraction();
  let newN = fraction?.numerator;
  let newD = fraction?.denominator;

  // Skip if value is not yet valid (user is typing)
  if (!Number.isFinite(newN) || !Number.isFinite(newD)) {
    return;
  }

  // Clamp numerator and denominator to valid ranges.
  if (newN < MIN_NUMERATOR) newN = MIN_NUMERATOR;
  else if (newN > MAX_NUMERATOR) newN = MAX_NUMERATOR;
  if (newD < MIN_DENOMINATOR) newD = MIN_DENOMINATOR;
  else if (newD > MAX_DENOMINATOR) newD = MAX_DENOMINATOR;

  if (newN !== fraction?.numerator || newD !== fraction?.denominator) {
    fractionEditorController.setFraction(
      { numerator: newN, denominator: newD },
      { cause: 'clamp', persist: true, silent: true }
    );
  }

  currentNumerator = newN;
  currentDenominator = newD;
  currentLg = _calcLg(currentNumerator, BASE_LG);

  // Filter invalid notes
  filterInvalidNotes();

  // Keep the zigzag editor's max bound in sync with the new subdivisions.
  // Fires on BOTH numerator and denominator changes (getTotalSubdivisions
  // depends on both).
  if (zigzagEditor?.setMaxTotalPulse) {
    zigzagEditor.setMaxTotalPulse(getTotalSubdivisions());
  }

  // Redraw grid (contains both the grid and the timeline row).
  renderGrid();

  // Hot-reload audio if playing
  if (audio && isPlaying) {
    applyTransportConfig();
  }
}

function filterInvalidNotes() {
  notes = _filterInvalid(notes, getTotalSubdivisions());
}

/**
 * Apply current fraction config to running audio transport
 * Enables hot-reload when fraction changes during playback
 */
function applyTransportConfig() {
  if (!audio || typeof audio.updateTransport !== 'function') return;

  const lg = currentLg;
  const bpm = (bpmController?.getValue() || DEFAULT_BPM);
  const n = currentNumerator;
  const d = currentDenominator;

  const scaledTotal = lg * d;
  const scaledBpm = bpm * d;

  audio.updateTransport({
    totalPulses: scaledTotal,
    bpm: scaledBpm,
    baseResolution: d,
    patternBeats: lg * d,
    cycle: {
      numerator: n * d,
      denominator: d,
      onTick: highlightCycle
    }
  });
}

// ========== TIMELINE RENDERING ==========
// Legacy timeline rendering removed — the plano-modular grid handles its own
// timeline row, and notes are drawn as `.note-bar` elements inside the matrix
// via renderNoteBars(). No external #timeline is needed.

// ========== PLAYBACK ==========
/**
 * Get note that starts at a given scaled index
 * Returns the note object or null if no note starts there
 */
function getNoteAtScaledStart(scaledIndex) {
  const n = currentNumerator;

  for (const noteData of notes) {
    // Convert note start (in subdivisions) to scaled index
    const noteScaledStart = noteData.startSubdiv * n;
    if (noteScaledStart === scaledIndex) {
      return noteData;
    }
  }
  return null;
}

async function startPlayback() {
  // Allow playback even with no notes (just metronome)

  const lg = currentLg;
  const bpm = (bpmController?.getValue() || DEFAULT_BPM);
  const n = currentNumerator;
  const d = currentDenominator;

  // Scale by denominator to include subdivisions (like App29)
  const baseResolution = d;
  const scaledInterval = (60 / bpm) / d; // Each step = 1/d of a beat
  const scaledTotal = lg * d;

  const audioInstance = await initAudio();

  const hasCycle = n > 0 && d > 0 && Math.floor(lg / n) > 0;

  // No accent selection - we use melodic notes from grid
  const audioSelection = { values: new Set(), resolution: 1 };

  const onFinish = () => {
    isPlaying = false;
    updateControlsState();
    clearHighlights();
    audioInstance.stop();
  };

  // Build play options
  const playOptions = {
    baseResolution,
    patternBeats: lg * d // Scaled pattern length
  };

  if (hasCycle) {
    // Scale numerator by d to match scaled timeline
    playOptions.cycle = {
      numerator: n * d,
      denominator: d,
      onTick: highlightCycle
    };
  }

  // Declarative note provider: engine schedules notes automatically in tick()
  audioInstance.registerNoteProvider('melody', (scaledIndex) => {
    const d = currentDenominator;
    const n = currentNumerator;

    const noteData = getNoteAtScaledStart(scaledIndex);
    // Skip rests — they have note:null, which would otherwise play as BASE_MIDI+null = N(0)
    if (noteData && !noteData.isRest && noteData.note !== null) {
      const bpm = bpmController?.getValue() || DEFAULT_BPM;
      const beatDuration = 60 / bpm;
      const durationPulses = noteData.duration * n / d;
      const durationSeconds = durationPulses * beatDuration;
      const midiNote = BASE_MIDI + noteData.note;
      return [{ midi: midiNote, duration: durationSeconds, velocity: 0.8 }];
    }
    return null;
  });

  // Start playback with audio.play() - this handles metronome and subdivision sounds
  // highlightPulse handles ONLY visual updates; note provider handles audio
  audioInstance.play(
    scaledTotal,
    scaledInterval,
    audioSelection,
    true,   // Loop ENABLED (1 cicle en bucle)
    highlightPulse,
    onFinish,
    playOptions
  );

  isPlaying = true;
  updateControlsState();
}

async function stopPlayback() {
  if (!audio) return;

  audio.stop();
  isPlaying = false;
  clearHighlights();
  updateControlsState();
}

async function playMetronomeClick() {
  if (!audio) return;
  try {
    await audio.playSound(currentMetronomeSound, 'pulse');
  } catch (err) {
    console.warn('Error playing metronome:', err);
  }
}

async function playCycleSound() {
  if (!audio) return;
  try {
    await audio.playSound(audio._soundAssignments?.cycle || 'click2', 'subdivision');
  } catch (err) {
    console.warn('Error playing cycle sound:', err);
  }
}

// ========== HIGHLIGHTING ==========
function clearHighlights() {
  gridIntegerLabels.forEach(label => label?.classList.remove('active'));
  gridFractionLabels.forEach(label => label?.classList.remove('active'));
  // Caselles de l'editor (N + iT) que sonaven.
  document.querySelectorAll('.nit-editor-cell.playing').forEach(c => c.classList.remove('playing'));
  hlLastStep = -1;
  // Hide playhead
  if (playheadController) {
    playheadController.hide();
  }
  // Reset scroll to start
  const matrix = gridElements?.matrixContainer;
  if (matrix) {
    matrix.scrollLeft = 0;
  }
}

/**
 * Highlight pulse - receives scaledIndex from audio.play()
 * Like App29: scaledIndex = pulseIndex * d for integer pulses
 * Audio scheduling moved to note provider; this handles ONLY visuals.
 */
function highlightPulse(scaledIndex) {
  if (!isPlaying) return;
  const n = currentNumerator;
  const d = currentDenominator;

  // Transport runs at `lg*d` ticks (so `noteData.startSubdiv * n === scaledIndex`
  // works for note scheduling). The GRID has `lg*d/n` cells. Convert the
  // scaled index to the actual cell index by dividing by n, otherwise the
  // playhead visual advances n-times faster than the audio.
  const cellIndex = Math.floor(scaledIndex / n);

  // Update playhead position at the correct cell
  if (playheadController) {
    playheadController.update(cellIndex);

    // Autoscroll to keep playhead visible
    const matrix = gridElements?.matrixContainer;
    if (matrix) {
      const playheadLeft = cellIndex * gridEditor.getCellWidth();
      const viewportWidth = matrix.clientWidth;
      const scrollLeft = matrix.scrollLeft;
      const margin = viewportWidth * 0.2;

      if (playheadLeft > scrollLeft + viewportWidth - margin) {
        matrix.scrollLeft = playheadLeft - margin;
      }
      if (playheadLeft < scrollLeft + margin) {
        matrix.scrollLeft = Math.max(0, playheadLeft - margin);
      }
    }
  }

  // Integer pulse highlight: in complex fractions, integer pulses occur at
  // cells where `(cellIndex * n) % d === 0`. Pulse number at that cell is
  // `(cellIndex * n) / d`.
  if ((cellIndex * n) % d !== 0) return;

  const pulseIndex = (cellIndex * n) / d;

  gridIntegerLabels.forEach(label => label?.classList.remove('active'));
  const integerLabel = gridIntegerLabels[pulseIndex];
  if (integerLabel) {
    void integerLabel.offsetWidth;
    integerLabel.classList.add('active');
  }

  // Also highlight the note bar that contains this pulse
  highlightBarAtPosition(pulseIndex);
}

/**
 * Highlight cycle subdivision - receives payload from audio.play() cycle callback
 * Like App29: { cycleIndex, subdivisionIndex }
 */
function highlightCycle(payload = {}) {
  if (!isPlaying) return;

  const { cycleIndex: rawCycleIndex, subdivisionIndex: rawSubdivisionIndex } = payload;
  const cycleIndex = Number(rawCycleIndex);
  const subdivisionIndex = Number(rawSubdivisionIndex);

  if (!Number.isFinite(cycleIndex) || !Number.isFinite(subdivisionIndex)) return;

  // Highlight fractional timeline numbers in the grid's timeline row.
  gridFractionLabels.forEach(label => label?.classList.remove('active'));
  if (subdivisionIndex > 0) {
    const fractionalIndex = cycleIndex * currentDenominator + subdivisionIndex - 1;
    const fractionalLabel = gridFractionLabels[fractionalIndex];
    if (fractionalLabel) {
      fractionalLabel.classList.add('active');
    }
  }

  // Calculate position and highlight note bar in grid.
  const n = currentNumerator;
  const position = cycleIndex * n + subdivisionIndex * n / currentDenominator;
  highlightBarAtPosition(position);
}

/**
 * Highlight the note bar (inside the grid matrix) that contains a given
 * position (in user-pulses).
 *
 * `noteData.startSubdiv` and `.duration` are in GRID CELLS (not pulses).
 * Each grid cell is `n/d` pulses wide. So to compare with `position` we
 * convert cells → pulses by multiplying by `n/d`. For n=1 this reduces
 * to `/d` (App34 formula); for n>1 the `n` factor is essential — otherwise
 * the note-bar highlight appears to advance n-times faster than audio.
 */
// P-29: refs cachejades + últim índex actiu — abans cada tick de
// subdivisió (lg·d ticks; ~20/s amb d=8 a 150 BPM) re-consultava totes
// les barres (querySelectorAll) i l'editor sencer (document-wide ×2).
// Ara el tick és matemàtica pura + early-return si l'índex no canvia, i
// quan canvia es toquen ≤2 barres i ≤4 cel·les per referència. Les refs
// es revaliden per length/isConnected (re-render ⇒ refs noves).
let hlBars = null;       // Array de .note-bar alineat amb `notes`
let hlLastIdx = -1;
let hlLastStep = -1;     // subdivisió de l'última il·luminació de l'editor

// Editor (N + iT): s'encén la casella que sona, per posició (subdivisió
// dins de [data-pulse, data-pulse + data-it)). Per índex no anava: `notes`
// no sempre porta els silencis dels forats que sí que té l'editor.
function highlightEditorAtStep(step) {
  if (step === hlLastStep) return;
  hlLastStep = step;
  document.querySelectorAll('.nit-editor-cell[data-pulse]').forEach(c => {
    const start = Number(c.dataset.pulse);
    const it = Number(c.dataset.it) || 1;
    c.classList.toggle('playing', step >= start && step < start + it);
  });
}

function highlightBarAtPosition(position) {
  const n = currentNumerator;
  const d = currentDenominator;

  let activeIdx = -1;
  for (let i = 0; i < notes.length; i++) {
    const noteData = notes[i];
    const startPos = (noteData.startSubdiv * n) / d;
    const endPos = ((noteData.startSubdiv + noteData.duration) * n) / d;
    if (position >= startPos && position < endPos) {
      activeIdx = i;
      break;
    }
  }

  if (!hlBars || hlBars.length !== notes.length || (hlBars[0] && !hlBars[0].isConnected)) {
    const matrix = gridElements?.matrixContainer?.querySelector('.plano-matrix');
    if (!matrix) return;
    hlBars = Array.from(matrix.querySelectorAll('.note-bar'));
    hlLastIdx = -1;
    // Neteja residus d'un render anterior (classes que hagin sobreviscut)
    hlBars.forEach(b => b.classList.remove('highlight'));
  }

  highlightEditorAtStep(Math.floor((position * d) / n + 1e-6));

  if (activeIdx === hlLastIdx) return;

  if (hlLastIdx >= 0) hlBars[hlLastIdx]?.classList.remove('highlight');
  if (activeIdx >= 0) hlBars[activeIdx]?.classList.add('highlight');
  hlLastIdx = activeIdx;
}

// ========== CONTROLS ==========
function updateControlsState() {
  if (playBtn) {
    playBtn.classList.toggle('playing', isPlaying);

    // Toggle play/stop icons
    const iconPlay = playBtn.querySelector('.icon-play');
    const iconStop = playBtn.querySelector('.icon-stop');
    if (iconPlay && iconStop) {
      iconPlay.style.display = isPlaying ? 'none' : 'block';
      iconStop.style.display = isPlaying ? 'block' : 'none';
    }
  }
}

function handlePlay() {
  if (isPlaying) {
    stopPlayback();
  } else {
    startPlayback();
  }
}

function handleRandom() {
  if (isPlaying) return;

  // Random reduced fraction: loop until gcd(n, d) === 1 so the fraction
  // matches `autoReduce: true` on the editor. The longpress menu caps
  // numerator and denominator independently (defaults = MAX_*).
  const { numMax, denomMax } = randomMenu?.read() ?? { numMax: MAX_NUMERATOR, denomMax: MAX_DENOMINATOR };
  const nMax = Math.min(numMax, MAX_NUMERATOR);
  const dMax = Math.min(denomMax, MAX_DENOMINATOR);
  let newN, newD;
  do {
    newN = Math.floor(Math.random() * (nMax - MIN_NUMERATOR + 1)) + MIN_NUMERATOR;
    newD = Math.floor(Math.random() * (dMax - MIN_DENOMINATOR + 1)) + MIN_DENOMINATOR;
  } while (gcd(newN, newD) !== 1);

  if (fractionEditorController) {
    fractionEditorController.setFraction(
      { numerator: newN, denominator: newD },
      { cause: 'random', persist: true }
    );
  }
  currentNumerator = newN;
  currentDenominator = newD;
  currentLg = _calcLg(currentNumerator, BASE_LG);

  // Notes monofòniques (durada d'1 a 2·d subdivisions) que omplen tota la
  // longitud, amb menys silencis que notes (mai el primer ni l'últim ni dos
  // de seguits; libs/random/sequence.js). Un silenci és un forat entre notes:
  // l'editor hi posa la «S».
  const maxSubdivs = getTotalSubdivisions();
  notes = randomRhythm(maxSubdivs, { maxDur: newD * 2 })
    .filter(e => !e.rest)
    .map(e => ({ note: Math.floor(Math.random() * NOTE_COUNT), startSubdiv: e.start, duration: e.dur }));

  if (zigzagEditor?.setMaxTotalPulse) {
    zigzagEditor.setMaxTotalPulse(maxSubdivs);
  }
  renderGrid();
  syncGridToZigzag();
}

function handleReset() {
  if (isPlaying) {
    stopPlayback();
  }

  // Reset to defaults
  currentNumerator = DEFAULT_NUMERATOR;
  currentDenominator = DEFAULT_DENOMINATOR;
  currentLg = _calcLg(currentNumerator, BASE_LG);

  if (fractionEditorController) {
    fractionEditorController.setFraction(
      { numerator: DEFAULT_NUMERATOR, denominator: DEFAULT_DENOMINATOR },
      { cause: 'reset', persist: true }
    );
  }

  clearNotes();

  renderGrid();
}

// ========== EVENT LISTENERS ==========
if (playBtn) {
  playBtn.addEventListener('click', handlePlay);
}

if (randomBtn) {
  randomMenu = setupRandomMenu({
    storage: { load: loadOpt, save: saveOpt }, // LU-03: la config del menú sobreviu recàrregues
    spec: {
      numMax:   { label: 'Numerador máximo',   min: MIN_NUMERATOR,   max: MAX_NUMERATOR,   default: MAX_NUMERATOR },
      denomMax: { label: 'Denominador máximo', min: MIN_DENOMINATOR, max: MAX_DENOMINATOR, default: MAX_DENOMINATOR },
    },
    onRandomize: handleRandom,
  });
}

if (resetBtn) {
  resetBtn.addEventListener('click', handleReset);
}

// ========== INITIALIZATION ==========
function init() {
  // Initialize BPM controller
  const bpmInput = document.getElementById('inputBpm');
  const bpmDown = document.getElementById('bpmDown');
  const bpmUp = document.getElementById('bpmUp');
  if (bpmInput && bpmDown && bpmUp) {
    bpmController = createBpmController({
      inputEl: bpmInput,
      upBtn: bpmUp,
      downBtn: bpmDown,
      min: MIN_BPM,
      max: MAX_BPM,
      defaultValue: DEFAULT_BPM,
      onChange: () => {
        if (isPlaying) {
          applyTransportConfig();
        }
      }
    });
    bpmController.attach();
  }

  // Build .middle layout: info pastilles + fraction (creates fractionSlot).
  buildMiddleLayout();

  // Initialize fraction editor in block mode into fractionSlot.
  initFractionEditorController();

  // Create grid (inserted AFTER timeline-wrapper).
  createGrid();

  // Create zigzag editor container immediately AFTER #gridContainer so it
  // lives full-width below the grid (App20-style N-iT strip). Built here
  // rather than in buildMiddleLayout so insertion order is grid → editor.
  const gridContainerEl = document.getElementById('gridContainer');
  if (gridContainerEl?.parentNode) {
    const zigzagContainer = document.createElement('div');
    zigzagContainer.id = 'zigzagEditorContainer';
    zigzagContainer.className = 'zigzag-editor-container';
    gridContainerEl.parentNode.insertBefore(zigzagContainer, gridContainerEl.nextSibling);
  }

  // Initialize the N-iT zigzag editor (now that its container exists below
  // the grid). `createGridEditor` ships with built-in range validation and
  // contextual tooltips (`iT máx`, invalid-note messages, etc.) — no custom
  // validation layer is required on the app side.
  initZigzagEditor();

  // Ordre nuzic de la fila de controls (helper compartit, H-08) + trasllat
  // sota l'editor: plànol → editor → controls, com a les altres apps (l'editor
  // va just sota el plànol; reunió del SI 20/11/2026).
  const controls = reorderControls();
  const anchor = document.getElementById('zigzagEditorContainer') || document.getElementById('gridContainer');
  if (controls && anchor?.parentNode) {
    anchor.parentNode.insertBefore(controls, anchor.nextSibling);
  }

  // Idle caret flash on the zigzag editor (the primary input target).
  initIdleCaretFlash({
    targets: [document.getElementById('zigzagEditorContainer')].filter(Boolean)
  });
}

// Run initialization
init();
