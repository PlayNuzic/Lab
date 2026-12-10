// App12: Plano-Secuencia - 2D Step Sequencer with dual N+P sequences
// Uses musical-grid module for 2D grid visualization
// (editor N-P inline; el createGridEditor de matrix-seq es va eliminar — no s'usava)

import { createMusicalGrid } from '../../libs/musical-grid/index.js';
import { initMixerMenu } from '../../libs/app-common/mixer-menu.js';
import { initRandomMenu } from '../../libs/random/menu.js';
import { initP1ToggleUI } from '../../libs/shared-ui/sound-dropdown.js';
import { initAudioToggles } from '../../libs/app-common/audio-toggles.js';
import { getMixer, subscribeMixer } from '../../libs/sound/index.js';
import { registerFactoryReset, createPreferenceStorage } from '../../libs/app-common/preferences.js';
import { createMatrixHighlightController } from '../../libs/app-common/matrix-highlight-controller.js';
import { clearElement } from '../../libs/app-common/dom-utils.js';
import { createMelodicAudioInitializer, setupAudioDefaults, CHANNEL_TIERS, createMixerPersistence } from '../../libs/app-common/audio-init.js';
import { setupPianoPreload, isPianoLoaded } from '../../libs/sound/piano.js';
import { createBpmController } from '../../libs/app-common/bpm-controller.js';
import { initIdleCaretFlash } from '../../libs/app-common/idle-caret-flash.js';
import { alignColumns, placeAlignedCell } from '../../libs/app-common/aligned-editor.js';

// ========== CONFIGURATION ==========
const TOTAL_PULSES = 9;   // Horizontal: 0-8
const TOTAL_NOTES = 12;   // Vertical: 0-11 (MIDI 60-71)
const TOTAL_SPACES = 8;   // Spaces between pulses: 0-7
const DEFAULT_BPM = 90;
const MIN_BPM = 50;
const MAX_BPM = 150;

// ========== STATE ==========
let audio = null;
let musicalGrid = null;
let gridEditor = null; // Nuzic N-P editor (replaces matrix-seq grid-editor)
let bpmController = null;
let currentBPM = DEFAULT_BPM;
let isPlaying = false;
let polyphonyEnabled = false; // Default: polyphony DISABLED (monophonic mode)

// Elements
let playBtn = null;
let resetBtn = null;
let randomBtn = null;
// ========== STORAGE HELPERS ==========
// Use shared preference storage module
const preferenceStorage = createPreferenceStorage('app12');

// ========== AUDIO INITIALIZATION ==========
// Use standardized melodic audio initializer (ensures Tone.js loads before AudioContext)
const _initAudio = createMelodicAudioInitializer({
  defaultInstrument: 'piano',
  getPreferences: () => preferenceStorage.load() || {}
});

async function initAudio() {
  if (!audio) {
    audio = await _initAudio();

    // Configuració canònica d'àudio (FX, canals); valors a CANONICAL_FX
    if (audio) {
      setupAudioDefaults(audio, { channels: CHANNEL_TIERS.MELODIC_FULL });
    }

    // Sync P1 toggle state with audio engine (P1 defaults to enabled in audio,
    // but user may have saved it as disabled - sync from localStorage)
    const p1Stored = localStorage.getItem('app12:p1Toggle');
    if (audio && p1Stored === 'false' && typeof audio.setStartEnabled === 'function') {
      audio.setStartEnabled(false);
    }
  }
  return audio;
}

// ========== VISUAL FEEDBACK ==========
// Using shared matrix highlight controller module

let highlightController = null;

// ========== PLAYBACK ==========

async function handlePlay() {
  if (isPlaying) {
    // Immediate stop via audio engine
    stopPlayback();
    return;
  }

  // Show loading indicator if piano not yet loaded
  const playIcon = playBtn?.querySelector('.icon-play');
  const stopIcon = playBtn?.querySelector('.icon-stop');
  let wasLoading = false;

  if (!isPianoLoaded() && playBtn) {
    wasLoading = true;
    playBtn.disabled = true;
    if (playIcon) playIcon.style.opacity = '0.5';
  }

  // Ensure audio is initialized
  await initAudio();

  // Restore button state after loading
  if (wasLoading && playBtn) {
    playBtn.disabled = false;
    if (playIcon) playIcon.style.opacity = '1';
  }

  if (!window.Tone) {
    console.error('Tone.js not available');
    return;
  }

  // Auto-fill gaps with silences: al fer play, els pulsos sense parell es
  // converteixen en silencis explícits a l'editor + grid. Així l'usuari veu
  // tota la seqüència (notes + silencis) coherent amb l'audio.
  if (gridEditor.fillGapsWithSilences && gridEditor.fillGapsWithSilences()) {
    syncGridFromPairs(gridEditor.getPairs());
  }

  const allPairs = gridEditor.getPairs();

  // Group pairs by pulse for polyphonic playback (skip rests)
  const pulseGroups = {};
  allPairs.forEach(pair => {
    if (pair.isRest || pair.note === null) return;
    if (!pulseGroups[pair.pulse]) {
      pulseGroups[pair.pulse] = [];
    }
    pulseGroups[pair.pulse].push(60 + pair.note);
  });

  isPlaying = true;

  // Disable random button during playback
  if (randomBtn) randomBtn.disabled = true;

  // Switch to stop icon (playIcon and stopIcon already declared above)
  if (playIcon && stopIcon) {
    playIcon.style.display = 'none';
    stopIcon.style.display = 'block';
  }

  const intervalSec = (60 / currentBPM);
  const totalPulseSounds = TOTAL_SPACES; // 8 pulse sounds (spaces 0-7)

  // Register note provider before play (declarative scheduling)
  audio.registerNoteProvider('melody', (step) => {
    const notes = pulseGroups[step];
    if (!notes || notes.length === 0) return null;
    const duration = intervalSec * 0.9;
    return notes.map(midi => ({ midi, duration, velocity: 0.8 }));
  });

  // Start TimelineAudio transport-based playback
  audio.play(
    totalPulseSounds,
    intervalSec,
    new Set(), // No accent sounds (pulse plays automatically on all beats)
    false, // No loop initially
    (step) => {
      // onPulse callback: visual feedback only

      // Playhead vertical line sobre la cel·la actual.
      musicalGrid?.updatePlayhead?.(step);

      // 1) Visual feedback for pulse column
      highlightController?.highlightPulse(step);

      // 2) Visual feedback for playing cells
      const notes = pulseGroups[step];
      if (notes && notes.length > 0) {
        const duration = intervalSec * 0.9;

        notes.forEach(midi => {
          const noteIndex = midi - 60;
          const cell = musicalGrid.getCellElement(noteIndex, step);
          if (cell) {
            cell.classList.add('playing');
            setTimeout(() => cell.classList.remove('playing'), duration * 1000);
          }
        });
      }

      // 2b) Il·luminem les cel·les de l'EDITOR (valor N i P) del pols actual.
      document.querySelectorAll('.editor-cell.playing').forEach(c => c.classList.remove('playing'));
      document.querySelectorAll(`.editor-cell[data-pulse="${step}"]`).forEach(c => {
        c.classList.add('playing');
        setTimeout(() => c.classList.remove('playing'), intervalSec * 0.9 * 1000);
      });

      // 3) Pulse sound plays AUTOMATICALLY via TimelineAudio
      //    (controlled by pulseToggleBtn + mixer 'pulse' channel)
    },
    () => {
      // onComplete: delay stop to show last pulse highlight
      const lastNoteDelay = intervalSec * 0.9 * 1000;
      setTimeout(() => stopPlayback(), lastNoteDelay);
    }
  );
}

function stopPlayback() {
  isPlaying = false;

  // Re-enable random button after playback
  if (randomBtn) randomBtn.disabled = false;

  // Stop audio
  audio?.stop();

  // Clear highlights
  highlightController?.clearHighlights();

  // Amaga el playhead vertical.
  musicalGrid?.hidePlayhead?.();

  // Clear any active playing animations
  document.querySelectorAll('.musical-cell.playing').forEach(cell => {
    cell.classList.remove('playing');
  });

  // Clear highlights de les cel·les de l'editor.
  document.querySelectorAll('.editor-cell.playing').forEach(cell => {
    cell.classList.remove('playing');
  });

  // Switch back to play icon
  const playIcon = playBtn?.querySelector('.icon-play');
  const stopIcon = playBtn?.querySelector('.icon-stop');
  if (playIcon && stopIcon) {
    playIcon.style.display = 'block';
    stopIcon.style.display = 'none';
  }
}

// ========== RESET ==========

function handleReset() {
  // Clear selections
  gridEditor?.clear();
  musicalGrid?.clear();

  // Clear interval paths
  if (musicalGrid?.clearIntervalPaths) {
    musicalGrid.clearIntervalPaths();
  }

  // Stop playback if playing
  if (isPlaying) {
    stopPlayback();
  }

  console.log('Reset to default state');
}

// ========== RANDOM GENERATION ==========

function handleRandom() {
  // Prevent random during playback
  if (isPlaying) return;

  // Get parameters from random menu
  const randPMax = parseInt(document.getElementById('randPMax')?.value || 7, 10);
  const randNMax = parseInt(document.getElementById('randNMax')?.value || 11, 10);

  // Calculate min/max pairs (similar to App11's MIN_NOTES/MAX_NOTES)
  const MIN_PAIRS = Math.max(1, Math.floor(randPMax * 0.5)); // At least 50% of max
  const MAX_PAIRS = randPMax;

  // Generate random number of pairs (MIN_PAIRS to MAX_PAIRS)
  const numPairs = Math.floor(Math.random() * (MAX_PAIRS - MIN_PAIRS + 1)) + MIN_PAIRS;

  // Create array of all available pulses (0 to TOTAL_SPACES-1 = 0 to 7)
  const allPulses = Array.from({length: TOTAL_SPACES}, (_, i) => i);

  // Shuffle pulses using Fisher-Yates algorithm (more reliable than sort)
  for (let i = allPulses.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allPulses[i], allPulses[j]] = [allPulses[j], allPulses[i]];
  }

  // Select first numPairs pulses from shuffled array
  const selectedPulses = allPulses.slice(0, numPairs).sort((a, b) => a - b);

  // Generate pairs with random notes (no silences in nuzic editor)
  const pairs = selectedPulses.map(pulse => {
    return { note: Math.floor(Math.random() * (randNMax + 1)), pulse };
  });

  // Set pairs
  gridEditor?.setPairs(pairs);

  // Update visual grid
  syncGridFromPairs(pairs);

  console.log('Random generation:', { bpm: currentBPM, pairs, numPairs, selectedPulses });
}

// ========== SYNCHRONIZATION ==========

function syncGridFromPairs(pairs) {
  if (!musicalGrid) return;

  // PERFORMANCE: Incremental update instead of full redraw
  // Track which cells should be active (skip rests)
  const activeCells = new Set(pairs.filter(p => !p.isRest && p.note !== null).map(p => `${p.note}-${p.pulse}`));

  // Clear only cells that are no longer active
  document.querySelectorAll('.musical-cell.active, .musical-cell.rest').forEach(cell => {
    const note = parseInt(cell.dataset.note);
    const pulse = parseInt(cell.dataset.pulse);
    const key = `${note}-${pulse}`;

    if (!activeCells.has(key)) {
      cell.classList.remove('active');
      const label = cell.querySelector('.cell-label');
      if (label) {
        label.remove();
      }
    }
    cell.classList.remove('rest');
  });

  // Clear interval paths before updating
  if (musicalGrid.clearIntervalPaths) {
    musicalGrid.clearIntervalPaths();
  }

  // Filter out null notes and rests for active cell rendering
  const validPairs = pairs.filter(p => !p.isRest && p.note !== null);

  // Calculate labels - P-N coordinate mode (pols primer, després nota)
  const labelsMap = new Map(); // Map: "note-pulse" -> label text
  validPairs.forEach(({ note, pulse }) => {
    labelsMap.set(`${note}-${pulse}`, `( ${pulse} , ${note} )`);
  });

  // Activate cells and apply labels (only update if changed)
  validPairs.forEach(({ note, pulse }) => {
    const cell = musicalGrid.getCellElement(note, pulse);
    if (cell) {
      cell.classList.add('active');

      // PERFORMANCE: Only update label if text changed
      const expectedText = labelsMap.get(`${note}-${pulse}`) || `( ${pulse} , ${note} )`;
      let label = cell.querySelector('.cell-label');

      if (!label) {
        label = document.createElement('span');
        label.className = 'cell-label';
        label.textContent = expectedText;
        cell.appendChild(label);
      } else if (label.textContent !== expectedText) {
        label.textContent = expectedText;
      }
    }
  });

  // Marquem cada silenci amb `.rest` a la cel·la de la fila de la nota
  // PRECEDENT (per ordre de puls), de la mateixa manera que App15: el
  // silenci continua "ressonant" a la mateixa altura de la nota anterior.
  // Si no hi ha cap nota prèvia, default fila 0.
  const sortedByPulse = [...pairs].sort((a, b) => a.pulse - b.pulse);
  let lastNoteRow = 0;
  sortedByPulse.forEach(p => {
    if (p.isRest) {
      const cell = musicalGrid.getCellElement(lastNoteRow, p.pulse);
      if (cell) cell.classList.add('rest');
    } else if (p.note !== null && p.note !== undefined) {
      lastNoteRow = p.note;
    }
  });

  // Highlight interval paths (if enabled)
  if (musicalGrid.highlightIntervalPath) {
    // Pass polyphonic flag to enable voice separation
    musicalGrid.highlightIntervalPath(validPairs, polyphonyEnabled);
  }
}

// ========== NUZIC N-P EDITOR ==========

let currentPairs = []; // Array of { note: 0-11, pulse: 0-7, isRest? }

/**
 * Preview d'una nota entrada des de l'editor N-P: mateix so que el clic a la
 * graella (midi = 60 + nota, durada d'1 pols). `initAudio` es crida aquí dins,
 * en el mateix gest de teclat, per mantenir el desbloqueig de l'AudioContext.
 */
async function playNotePreview(note) {
  const audioInstance = await initAudio();
  if (!window.Tone || !audioInstance) return;
  const midi = 60 + note;
  const duration = (60 / currentBPM) * 0.9;
  audioInstance.playNote(midi, duration, window.Tone.now());
}

// Editor N-P alineat amb el plànol (reunió del SI del 20/11/2026, punt 19):
// les caselles fan el mateix ample que les del plànol. Una columna per pols
// (0-7), just sota la seva columna del plànol: a la fila N, la nota del pols
// o «s» si no en té; a la fila P, el pols. Com al quadre de la Nova App, cada
// casella comença on comença l'esdeveniment i fa l'ample de la seva durada
// (a App12, sempre 1 pols). L'editor comparteix les columnes de la graella
// del plànol (libs/app-common/aligned-editor): l'alineació no depèn de cap
// mida fixa.
function createNuzicEditor(timelineWrapper) {
  const editorEl = document.createElement('div');
  editorEl.className = 'np-editor aligned-editor';

  const isRestValue = (v) => v === 's' || v === 'S' || v === '.' || v === '·';
  const rows = { n: [], p: [] };
  let pendingTimer = null;

  for (const type of ['n', 'p']) {
    const bar = document.createElement('div');
    bar.className = `editor-bar editor-bar--${type} aligned-editor__row`;
    const label = document.createElement('div');
    label.className = `editor-label editor-label--${type}`;
    label.textContent = type.toUpperCase();
    const cellsEl = document.createElement('div');
    cellsEl.className = 'editor-cells';
    alignColumns(cellsEl, TOTAL_SPACES);
    if (type === 'p') cellsEl.dataset.row = 'temps';
    for (let pulse = 0; pulse < TOTAL_SPACES; pulse++) {
      const cell = createColumnCell(type, pulse);
      placeAlignedCell(cell, pulse);
      cellsEl.appendChild(cell);
      rows[type].push(cell);
    }
    bar.append(label, cellsEl);
    editorEl.appendChild(bar);
  }

  // Dins del .grid-container, a la fila de sota del plànol.
  const gridContainer = timelineWrapper.closest('.grid-container');
  if (gridContainer) {
    gridContainer.appendChild(editorEl);
  } else {
    timelineWrapper.insertAdjacentElement('afterend', editorEl);
  }

  function notesAt(pulse) {
    return currentPairs.filter(p => p.pulse === pulse && !p.isRest && p.note !== null);
  }

  // Text de la casella N: la nota (o les notes, amb polifonia) o «s».
  function noteText(pulse) {
    const notes = notesAt(pulse);
    return notes.length ? notes.map(p => p.note).join(' ') : 's';
  }

  function render() {
    for (let pulse = 0; pulse < TOTAL_SPACES; pulse++) {
      const hasNote = notesAt(pulse).length > 0;
      const nCell = rows.n[pulse];
      const pCell = rows.p[pulse];
      nCell.value = noteText(pulse);
      pCell.value = String(pulse);
      nCell.classList.toggle('is-silence', !hasNote);
      pCell.classList.toggle('is-silence', !hasNote);
      // Només es pot moure (canviar la P) un pols que té nota.
      pCell.readOnly = !hasNote;
    }
  }

  function commitChange() {
    currentPairs.sort((a, b) => a.pulse - b.pulse);
    render();
    syncGridFromPairs(currentPairs);
  }

  // Escriure a la N: una nota, «s» (silenci) o res (el pols queda buit).
  function commitNote(pulse) {
    const cell = rows.n[pulse];
    const val = cell.value.trim();
    if (val === noteText(pulse)) return true;
    if (val !== '' && !isRestValue(val) && (!/^\d+$/.test(val) || Number(val) > TOTAL_NOTES - 1)) {
      showEditorTooltip(cell, 'Nota: 0-11 o "s"');
      cell.value = noteText(pulse);
      return false;
    }
    currentPairs = currentPairs.filter(p => p.pulse !== pulse);
    if (isRestValue(val)) {
      currentPairs.push({ note: null, pulse, isRest: true });
    } else if (val !== '') {
      const note = Number(val);
      currentPairs.push({ note, pulse });
      // La nota entrada des de l'editor sona igual que el clic a la graella.
      playNotePreview(note);
    }
    commitChange();
    return true;
  }

  // Escriure a la P: mou la nota del pols a un altre pols lliure. Torna el
  // pols on ha anat la nota, o null si no s'ha mogut.
  function commitPulse(pulse) {
    const cell = rows.p[pulse];
    const val = cell.value.trim();
    if (cell.readOnly || val === String(pulse) || val === '') {
      cell.value = String(pulse);
      return null;
    }
    const target = Number(val);
    if (!/^\d+$/.test(val) || target > TOTAL_SPACES - 1) {
      showEditorTooltip(cell, `Pulso: 0-${TOTAL_SPACES - 1}`);
      cell.value = String(pulse);
      return null;
    }
    if (notesAt(target).length) {
      showEditorTooltip(cell, 'Pulso ya usado');
      cell.value = String(pulse);
      return null;
    }
    const moving = notesAt(pulse);
    currentPairs = currentPairs.filter(p => p.pulse !== pulse && p.pulse !== target);
    moving.forEach(p => currentPairs.push({ ...p, pulse: target }));
    commitChange();
    return target;
  }

  function focusCell(type, pulse) {
    const cell = rows[type][pulse];
    if (cell) cell.focus({ preventScroll: true });
    return !!cell;
  }

  // Valor complet: es desa i el caret passa a la casella següent.
  function advance(type, pulse) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
    if (type === 'n') {
      if (commitNote(pulse)) focusCell('n', pulse + 1);
      else rows.n[pulse].select();
    } else {
      const target = commitPulse(pulse);
      if (target !== null) focusCell('p', target);
    }
  }

  function createColumnCell(type, pulse) {
    const cell = document.createElement('input');
    cell.type = 'text';
    cell.inputMode = 'numeric';
    cell.maxLength = 2;
    cell.className = `editor-cell editor-cell--${type}`;
    cell.dataset.pulse = String(pulse);
    cell.dataset.row = type;
    cell.setAttribute('aria-label', type === 'n' ? `Nota del pulso ${pulse}` : `Pulso ${pulse}`);

    cell.addEventListener('focus', () => cell.select());

    cell.addEventListener('input', () => {
      clearTimeout(pendingTimer);
      pendingTimer = null;
      const val = cell.value.trim();
      if (val === '') return; // s'està esborrant: es decideix en sortir
      // «1» pot ser 10 o 11: s'espera el segon dígit (2 s), com abans.
      if (type === 'n' && val === '1') {
        pendingTimer = setTimeout(() => advance('n', pulse), 2000);
        return;
      }
      advance(type, pulse);
    });

    cell.addEventListener('blur', () => {
      clearTimeout(pendingTimer);
      pendingTimer = null;
      if (type === 'n') commitNote(pulse);
      else commitPulse(pulse);
    });

    // Fletxes: columna del costat o l'altra fila. Tab i Enter: columna
    // següent (Maj, l'anterior). Retrocés en una casella buida: l'anterior.
    cell.addEventListener('keydown', (e) => {
      const other = type === 'n' ? 'p' : 'n';
      let moved = false;
      if (e.key === 'ArrowRight') moved = focusCell(type, pulse + 1);
      else if (e.key === 'ArrowLeft') moved = focusCell(type, pulse - 1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') moved = focusCell(other, pulse);
      else if (e.key === 'Tab' || e.key === 'Enter') {
        moved = focusCell(type, pulse + (e.shiftKey ? -1 : 1));
        if (!moved && e.key === 'Enter') { cell.blur(); moved = true; }
      } else if (e.key === 'Backspace' && cell.value === '') moved = focusCell(type, pulse - 1);
      else return;
      if (moved || e.key.startsWith('Arrow')) e.preventDefault();
    });

    return cell;
  }

  // Simple tooltip
  let tooltipEl = null;
  function showEditorTooltip(anchor, message) {
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'editor-tooltip';
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.textContent = message;
    const rect = anchor.getBoundingClientRect();
    tooltipEl.style.left = `${rect.left}px`;
    tooltipEl.style.top = `${rect.bottom + 4}px`;
    tooltipEl.classList.add('visible');
    clearTimeout(tooltipEl._timer);
    tooltipEl._timer = setTimeout(() => tooltipEl.classList.remove('visible'), 2000);
  }

  // Public API (compatible with old gridEditor interface)
  gridEditor = {
    getPairs: () => currentPairs.map(p => ({ ...p })),
    setPairs: (pairs) => {
      clearTimeout(pendingTimer);
      pendingTimer = null;
      // Accepta notes i silencis (isRest=true). Filtrem entrades sense pols
      // vàlid però conservem rests perquè es renderitzin com a 's'.
      currentPairs = (pairs || [])
        .filter(p => p && typeof p.pulse === 'number' && (p.isRest || p.note !== null))
        .map(p => ({ ...p }));
      render();
    },
    clear: () => {
      clearTimeout(pendingTimer);
      pendingTimer = null;
      currentPairs = [];
      render();
      // Sync visual: neteja `.active`/`.rest` de la graella (musicalGrid.clear
      // només treu `.active`/`.highlighted`; calia això per als silencis).
      syncGridFromPairs(currentPairs);
    },
    // Omple els pulsos sense parell amb silencis (per a l'auto-fill al play).
    fillGapsWithSilences: () => {
      const existing = new Set(currentPairs.map(p => p.pulse));
      let added = false;
      for (let p = 0; p < TOTAL_SPACES; p++) {
        if (!existing.has(p)) {
          currentPairs.push({ note: null, pulse: p, isRest: true });
          added = true;
        }
      }
      if (added) {
        currentPairs.sort((a, b) => a.pulse - b.pulse);
        render();
      }
      return added;
    },
    clearHighlights: () => {
      // No-op: nuzic editor doesn't have per-cell highlights
    },
    destroy: () => {
      editorEl.remove();
    }
  };

  render();
  // El caret comença a la N del primer pols (convida a escriure).
  setTimeout(() => focusCell('n', 0), 30);
  return editorEl;
}

// ========== DOM INJECTION ==========

function injectGridEditor() {
  // Create main grid wrapper for proper CSS grid layout
  const appRoot = document.getElementById('app-root');
  if (appRoot) {
    const mainElement = appRoot.querySelector('main');
    if (mainElement) {
      const gridWrapper = document.createElement('div');
      gridWrapper.className = 'app12-main-grid';
      mainElement.appendChild(gridWrapper);
    }
  }
}

// ========== INITIALIZATION ==========

async function init() {
  console.log('Initializing App12: Plano-Secuencia...');

  // Setup piano preload in background (reduces latency on first play)
  setupPianoPreload({ delay: 300 });

  // Inject DOM elements
  injectGridEditor();

  // Save BPM before removing obsolete sections
  const bpmParam = document.getElementById('bpmParam');

  // Remove obsolete template sections (Lg/V/T inputs, formula, middle)
  document.querySelector('.inputs')?.remove();
  document.querySelector('.middle')?.remove();

  // Load preferences
  const prefs = preferenceStorage.load() || {};

  // Create musical grid inside the main grid wrapper
  const mainGridWrapper = document.querySelector('.app12-main-grid');
  musicalGrid = createMusicalGrid({
    parent: mainGridWrapper || document.getElementById('app-root'), // Use grid wrapper if exists
    notes: TOTAL_NOTES,
    pulses: TOTAL_PULSES,
    // The last pulse (index TOTAL_PULSES-1) renders as a `·` cycle-end
    // marker — visual only, not clickable. Sequence spans 0..7.
    showCycleEnd: true,
    startMidi: 60, // C4
    fillSpaces: true, // Cells between pulses (spaces 0-7)
    cellClassName: 'musical-cell',
    activeClassName: 'active',
    highlightClassName: 'highlight',
    showIntervals: {
      horizontal: true,
      vertical: false
    },
    intervalColor: '#4A9EFF',
    cellRenderer: (noteIndex, pulseIndex, cellElement) => {
      // Custom rendering: add label structure for N/P pairs
      clearElement(cellElement); // Clear any default content (XSS-safe)
    },
    onCellClick: async (noteIndex, pulseIndex, cellElement) => {
      if (!gridEditor) return;

      // Treure una nota no la fa sonar (com App11): només sona la que es posa.
      const removing = gridEditor.getPairs().some(p => p.note === noteIndex && p.pulse === pulseIndex);
      if (!removing) {
        // Play MIDI note on click via audio engine
        const audioInstance = await initAudio();

        if (!window.Tone || !audioInstance) {
          console.warn('Audio not available');
          return;
        }

        const midi = 60 + noteIndex; // C4 = MIDI 60
        const duration = (60 / currentBPM) * 0.9; // 1 pulse duration (90% for clean separation)
        audioInstance.playNote(midi, duration, window.Tone.now());
      }

      // Check polyphony mode
      // Don't manipulate DOM directly - let syncGridFromPairs handle all visual updates
      const currentPairs = gridEditor.getPairs();
      const isActive = currentPairs.some(p => p.note === noteIndex && p.pulse === pulseIndex);

      let newPairs;
      if (!polyphonyEnabled) {
        // ========== MONOPHONIC MODE ==========
        // Only one note per pulse allowed
        if (isActive) {
          // Remove this pair
          newPairs = currentPairs.filter(p => !(p.note === noteIndex && p.pulse === pulseIndex));
        } else {
          // Remove all pairs for this pulse, add only this one
          newPairs = currentPairs.filter(p => p.pulse !== pulseIndex);
          newPairs.push({ note: noteIndex, pulse: pulseIndex });
        }
      } else {
        // ========== POLYPHONIC MODE ==========
        // Multiple notes per pulse allowed
        if (isActive) {
          // Remove pair
          newPairs = currentPairs.filter(p => !(p.note === noteIndex && p.pulse === pulseIndex));
        } else {
          // Add pair
          newPairs = [...currentPairs, { note: noteIndex, pulse: pulseIndex }];
        }
      }

      // Update grid editor and sync visual state
      gridEditor.setPairs(newPairs);
      syncGridFromPairs(newPairs);
    },
    onDotClick: null // N-P dots not clickable in N-P mode
  });

  // Create nuzic N-P editor below timeline
  const timelineWrapper = document.querySelector('.timeline-wrapper');
  if (timelineWrapper) {
    createNuzicEditor(timelineWrapper);
  }

  // Move controls out of timeline-wrapper into main grid, reorder as compact row
  const controls = document.querySelector('.controls');
  const gridWrapper = document.querySelector('.app12-main-grid');
  if (controls && gridWrapper) {
    // bpmParam already saved before .inputs removal
    const playBtnEl = controls.querySelector('.play') || document.getElementById('playBtn');
    const randomBtnEl = controls.querySelector('.random');
    const resetBtnEl = controls.querySelector('.reset');
    const randomMenu = controls.querySelector('.random-menu');

    while (controls.firstChild) controls.removeChild(controls.firstChild);

    if (playBtnEl) controls.appendChild(playBtnEl);
    if (bpmParam) controls.appendChild(bpmParam);
    if (randomBtnEl) controls.appendChild(randomBtnEl);
    if (randomMenu) controls.appendChild(randomMenu);
    if (resetBtnEl) controls.appendChild(resetBtnEl);

    // Move controls to end of main grid (below editor)
    gridWrapper.appendChild(controls);
  }

  // Initialize highlight controller using shared module.
  highlightController = createMatrixHighlightController({
    musicalGrid,
    gridEditor,
    totalNotes: TOTAL_NOTES,
    currentBPM: currentBPM,
    getBPM: () => currentBPM
  });

  // Wait for DOM to be fully populated by template system
  await new Promise(resolve => setTimeout(resolve, 50));

  // Query control buttons AFTER template has rendered
  playBtn = document.getElementById('playBtn');
  randomBtn = document.getElementById('randomBtn');
  resetBtn = document.getElementById('resetBtn');

  // Event listeners (now buttons exist).
  // NOTE: el randomBtn NO té un `click` listener directe — el cableig
  // viu a `initRandomMenu(...)` més avall, que distingeix shortpress
  // (handleRandom) de longpress (obrir el menú de configuració). Un
  // `addEventListener('click', handleRandom)` aquí dispararia també en
  // longpress, anul·lant la protecció anti-longpress del menú.
  playBtn?.addEventListener('click', handlePlay);
  resetBtn?.addEventListener('click', handleReset);

  // BPM Controller
  const inputBpm = document.getElementById('inputBpm');
  const bpmUp = document.getElementById('bpmUp');
  const bpmDown = document.getElementById('bpmDown');
  if (inputBpm && bpmUp && bpmDown) {
    bpmController = createBpmController({
      inputEl: inputBpm,
      upBtn: bpmUp,
      downBtn: bpmDown,
      min: MIN_BPM,
      max: MAX_BPM,
      defaultValue: DEFAULT_BPM,
      onChange: (bpm) => {
        currentBPM = bpm;
        if (isPlaying && audio) audio.setTempo(bpm);
      }
    });
    bpmController.attach();
  }

  // Idle caret flash on grid editor (note inputs)
  initIdleCaretFlash({ targets: [document.querySelector('.np-editor')] });

  // P1 Toggle (Pulse 0 special sound) - MUST be before mixer init
  const startIntervalToggle = document.getElementById('startIntervalToggle');
  const startSoundRow = document.querySelector('.interval-select-row');
  if (startIntervalToggle && startSoundRow) {
    window.__p1Controller = initP1ToggleUI({
      checkbox: startIntervalToggle,
      startSoundRow: startSoundRow,
      storageKey: 'app12:p1Toggle',
      onChange: async (enabled) => {
        const audioInstance = await initAudio();
        if (audioInstance && typeof audioInstance.setStartEnabled === 'function') {
          audioInstance.setStartEnabled(enabled);
        }
      }
    });
  }

  // Mixer integration (longpress on play button)
  const mixerMenu = document.getElementById('mixerMenu');
  if (mixerMenu) {
    initMixerMenu({
      menu: mixerMenu,
      triggers: [playBtn].filter(Boolean),
      channels: [
        { id: 'start', label: 'P0', allowSolo: true },
        { id: 'pulse', label: 'Pulso', allowSolo: true },
        { id: 'instrument', label: 'Piano', allowSolo: true },
        { id: 'master', label: 'Master', allowSolo: false, isMaster: true }
      ]
    });
  }

  // Mixer state persistence (helper centralitzat)
  const mixerPersist = createMixerPersistence({ storageKey: 'app12-mixer' });
  setTimeout(() => mixerPersist.hydrate(audio), 50);
  mixerPersist.subscribe(audio);

  // Audio toggles (sync with mixer)
  const pulseToggleBtn = document.getElementById('pulseToggleBtn');
  if (pulseToggleBtn) {
    const globalMixer = getMixer();
    initAudioToggles({
      toggles: [
        {
          id: 'pulse',
          button: pulseToggleBtn,
          storageKey: 'app12:pulseAudio',
          mixerChannel: 'pulse',
          defaultEnabled: true,
          onChange: (enabled) => {
            if (audio && typeof audio.setPulseEnabled === 'function') {
              audio.setPulseEnabled(enabled);
            }
          }
        }
      ],
      storage: {
        load: () => preferenceStorage.load() || {},
        save: (data) => {
          // Save all keys from data object
          Object.entries(data).forEach(([key, value]) => {
            preferenceStorage.save({ [key]: value });
          });
        }
      },
      mixer: globalMixer,
      subscribeMixer
    });
  }

  // Random menu (longpress to open configuration)
  const randomMenu = document.getElementById('randomMenu');
  if (randomBtn && randomMenu) {
    initRandomMenu(randomBtn, randomMenu, handleRandom);
  }

  // Color picker change listener (initial value set in index.html)
  const selectColor = document.getElementById('selectColor');
  if (selectColor) {
    selectColor.addEventListener('input', (e) => {
      const color = e.target.value;
      document.documentElement.style.setProperty('--select-color', color);
      document.documentElement.style.setProperty('--selection-color', color);
      const currentPrefs = preferenceStorage.load() || {};
      currentPrefs.selectColor = color;
      preferenceStorage.save(currentPrefs);
    });
  }

  // Polyphony toggle (NOT persistent - always starts disabled)
  const polyphonyToggle = document.getElementById('polyphonyToggle');
  if (polyphonyToggle) {
    // Always start disabled (monophonic mode)
    polyphonyEnabled = false;
    polyphonyToggle.checked = false;

    // Listen for changes
    polyphonyToggle.addEventListener('change', (e) => {
      polyphonyEnabled = e.target.checked;
      console.log('Polyphony mode:', polyphonyEnabled ? 'ENABLED (polyphonic)' : 'DISABLED (monophonic)');

      // When disabling polyphony, filter to keep only first note per pulse
      if (!polyphonyEnabled && gridEditor) {
        const currentPairs = gridEditor.getPairs();
        const pulsesMap = new Map();
        const filteredPairs = [];

        // Keep only N1 per pulse
        currentPairs.forEach(pair => {
          if (!pulsesMap.has(pair.pulse)) {
            pulsesMap.set(pair.pulse, true);
            filteredPairs.push(pair);
          }
        });

        // Update grid-editor and sync visual state (including interval paths)
        gridEditor.setPairs(filteredPairs);
        syncGridFromPairs(filteredPairs);

        console.log(`Polyphony disabled: ${currentPairs.length} → ${filteredPairs.length} notes (monophonic mode applied)`);
      }
    });
  }

  // Wire instrument dropdown to audio engine
  window.addEventListener('sharedui:instrument', async (e) => {
    const instrument = e.detail.instrument;
    console.log('Instrument changed to:', instrument);

    await initAudio();
    await audio.setInstrument(instrument);

    // Save to preferences
    const currentPrefs = preferenceStorage.load() || {};
    currentPrefs.selectedInstrument = instrument;
    preferenceStorage.save(currentPrefs);
  });

  // Factory reset using shared module
  registerFactoryReset({
    storage: preferenceStorage,
    onBeforeReload: () => {
      handleReset();

      // Clear keys with separate namespace (used by shared UI components)
      localStorage.removeItem('app12:p1Toggle');
      localStorage.removeItem('app12:pulseAudio');

      // Reset mixer to factory defaults (remove saved state)
      localStorage.removeItem('app12-mixer');

      // Polyphony is NOT persistent - no need to reset (always starts disabled)

      // Reset random menu to factory defaults (if present)
      const randPMax = document.getElementById('randPMax');
      const randNMax = document.getElementById('randNMax');
      if (randPMax) randPMax.value = '7';
      if (randNMax) randNMax.value = '11';
    }
  });

  console.log('App12 initialized successfully');
}

// createSoundlineWrapper and createTimelineWrapper removed - now handled by createMusicalGrid()

// ========== CLEANUP ==========

window.addEventListener('beforeunload', () => {
  // Stop audio engine and cleanup Tone.Transport
  if (audio) {
    audio.stop();
  }

  // Cleanup grid components
  if (musicalGrid) {
    musicalGrid.destroy?.();
  }

  if (gridEditor) {
    gridEditor.destroy?.();
  }
});

// Start initialization
init().catch(err => {
  console.error('Failed to initialize App12:', err);
});
