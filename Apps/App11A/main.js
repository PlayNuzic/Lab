// App11A: Plano Visual - Visual-only 2D musical grid (no cell interaction)
// Simple random note generator with visual playback only

import { createMusicalGrid } from '../../libs/musical-grid/index.js';
import { registerFactoryReset, createPreferenceStorage } from '../../libs/app-common/preferences.js';
import { getMixer, subscribeMixer } from '../../libs/sound/index.js';
import { createMelodicAudioInitializer, setupAudioDefaults, CHANNEL_TIERS, createMixerPersistence } from '../../libs/app-common/audio-init.js';
import { setupPianoPreload, isPianoLoaded } from '../../libs/sound/piano.js';
import { initMixerMenu } from '../../libs/app-common/mixer-menu.js';
import { initAudioToggles } from '../../libs/app-common/audio-toggles.js';
import { initP1ToggleUI } from '../../libs/shared-ui/sound-dropdown.js';
import { initIdleCaretFlash } from '../../libs/app-common/idle-caret-flash.js';
import { randomRhythm } from '../../libs/random/sequence.js';

// ========== CONFIGURATION ==========
const TOTAL_PULSES = 9;   // Horizontal: 0-8 (9 markers)
const TOTAL_NOTES = 12;   // Vertical: 0-11 (MIDI 60-71)
const SEQUENCE_PULSES = 8; // Total pulses in playback sequence (0-7)
const MIN_NOTES = 4;      // Minimum notes in sequence
const MAX_NOTES = 8;      // Maximum notes in sequence
const FIXED_BPM = 120;    // Initial BPM (cell preview before the first Play)
const MIN_BPM = 80;       // Minimum random BPM
const MAX_BPM = 150;      // Maximum random BPM
const BASE_MIDI = 60;     // C4

// ========== STATE ==========
let audio = null;
let musicalGrid = null;
let currentBPM = FIXED_BPM;
let intervalSec = 60 / FIXED_BPM; // 0.5 seconds per pulse
let isPlaying = false;
let playBtn = null;

// Storage de preferencias
const preferenceStorage = createPreferenceStorage('app11a');

// ========== AUDIO INITIALIZATION ==========
// Use standardized melodic audio initializer (ensures Tone.js loads before AudioContext)
const _initAudio = createMelodicAudioInitializer({
  defaultInstrument: 'piano',
  getPreferences: () => preferenceStorage.load() || {}
});

const mixerPersist = createMixerPersistence({ storageKey: 'app11a-mixer' });

async function initAudio() {
  if (!audio) {
    audio = await _initAudio();
    // Configuració canònica d'àudio (FX, canals) + persistència del mixer
    if (audio) {
      setupAudioDefaults(audio, { channels: CHANNEL_TIERS.MELODIC_PULSE });
      mixerPersist.hydrate(audio);
      mixerPersist.subscribe(audio);
    }
  }
  return audio;
}

// ========== RANDOM GENERATORS ==========

function getRandomBPM() {
  return Math.floor(Math.random() * (MAX_BPM - MIN_BPM + 1)) + MIN_BPM;
}

function getRandomNoteIndex() {
  return Math.floor(Math.random() * TOTAL_NOTES);
}

function generateRandomSequence() {
  // Generem una sucessió de notes amb iT variable (1, 2 o 3 pulsos) que
  // omple SEQUENCE_PULSES sencer, amb pes biaixat cap a 1 perquè iT=2 i
  // iT=3 apareguin com a excepcions visibles, no com a norma. Els silencis
  // (un 25 % de probabilitat després de cada nota) mai són el primer ni
  // l'últim ni dos de seguits: menys silencis que notes
  // (libs/random/sequence.js). Duracions: 60% iT=1, 30% iT=2, 10% iT=3.
  const notes = [];
  // Cada silenci continua a la fila de la nota d'abans (mai n'és el primer).
  const rests = [];
  const rhythm = randomRhythm(SEQUENCE_PULSES, {
    deck: [1, 1, 1, 1, 1, 1, 2, 2, 2, 3],
    restChance: 0.25
  });
  for (const { start, dur, rest } of rhythm) {
    if (rest) {
      rests.push({ pulse: start, duration: dur, note: notes[notes.length - 1].note });
    } else {
      notes.push({ note: getRandomNoteIndex(), pulse: start, duration: dur });
    }
  }

  return { notes, rests };
}

/** Treu els silencis dibuixats al plànol. */
function clearRests() {
  document.querySelectorAll('.musical-cell.rest').forEach(cell => {
    cell.classList.remove('rest', 'rest-start');
    cell.style.removeProperty('--rest-span');
  });
}

// ========== PLAY SEQUENCE ==========

async function handlePlay() {
  if (isPlaying) {
    // Stop playback
    stopPlayback();
    return;
  }

  // Set flag immediately to prevent double-click race condition
  isPlaying = true;

  // Switch icon to stop
  const playIcon = playBtn?.querySelector('.icon-play');
  const stopIcon = playBtn?.querySelector('.icon-stop');
  if (playIcon) playIcon.style.display = 'none';
  if (stopIcon) stopIcon.style.display = 'block';

  // Show loading indicator if piano not yet loaded
  if (!isPianoLoaded() && playIcon) {
    if (stopIcon) stopIcon.style.opacity = '0.5';
  }

  playBtn.classList.add('playing');

  // Ensure audio is loaded
  if (!audio) {
    await initAudio();
  }

  // Restore button opacity after loading
  const stopIconRestore = playBtn?.querySelector('.icon-stop');
  if (stopIconRestore) stopIconRestore.style.opacity = '1';

  // Check Tone.js is available
  if (!window.Tone) {
    console.warn('Tone.js not available yet');
    stopPlayback();
    return;
  }

  // Generate random content
  currentBPM = getRandomBPM();
  const { notes, rests } = generateRandomSequence();
  const restsByPulse = new Map(rests.map(r => [r.pulse, r]));

  console.log('=== Play Sequence ===');
  console.log(`BPM: ${currentBPM}`);
  console.log(`Notes (${notes.length}):`, notes.map(({note, pulse}) => `P${pulse}:N${note}`).join(', '));

  // Calculate interval
  intervalSec = 60 / currentBPM;

  // Clear all previous active states (no labels in App11A)
  document.querySelectorAll('.musical-cell.active').forEach(cell => {
    cell.classList.remove('active');
  });
  clearRests();

  // Map de notes per pols d'inici (cada entrada porta note + duration).
  const notesByPulse = {};
  notes.forEach(({note, pulse, duration}) => {
    notesByPulse[pulse] = { note, duration };
  });

  // Register note provider before play (declarative scheduling).
  // Cada nota sona durant `duration` pulsos (× 0.9 per deixar un petit
  // gap audible entre notes consecutives).
  audio.registerNoteProvider('melody', (step) => {
    const entry = notesByPulse[step];
    if (entry === undefined) return null;
    return [{
      midi: BASE_MIDI + entry.note,
      duration: intervalSec * entry.duration * 0.9,
      velocity: 0.8,
    }];
  });

  // Start playback
  audio.play(
    SEQUENCE_PULSES,
    intervalSec,
    new Set(),
    false,
    (step) => {
      // onPulse callback: visual feedback only
      console.log(`Pulse ${step}`);

      // Playhead vertical line sobre la cel·la actual.
      musicalGrid.updatePlayhead(step);

      // Use native interval highlighting from musical-grid
      musicalGrid.onPulseStep(step, intervalSec * 1000);

      const entry = notesByPulse[step];
      if (entry !== undefined) {
        // Visual feedback: highlight cell (no label in App11A).
        // Per a notes amb iT > 1, marquem `active` totes les cel·les
        // del rang [startPulse .. startPulse+duration-1] de la mateixa
        // nota, perquè la barra horitzontal de cel·les enceses
        // representi visualment la durada de la nota.
        // Les cel·les es queden actives fins al pròxim play (vegeu el
        // cleanup al començament de handlePlay i a stopPlayback en
        // mode "no preservar"). A més, marquem `.playing` totes les
        // cel·les del rang durant la durada de la nota perquè la
        // lib musical-grid les pinti de blau intens + glow mentre sona.
        const end = Math.min(step + entry.duration, SEQUENCE_PULSES);
        const playingCells = [];
        for (let p = step; p < end; p++) {
          const cell = musicalGrid.getCellElement(entry.note, p);
          if (cell) {
            cell.classList.add('active');
            cell.classList.add('playing');
            playingCells.push(cell);
          }
        }
        const noteDurationMs = intervalSec * entry.duration * 1000;
        setTimeout(() => {
          playingCells.forEach(c => c.classList.remove('playing'));
        }, noteDurationMs);
      }

      // Un silenci surt quan li toca sonar, com les notes: la línia
      // discontínua i la «s» (Fase 2) a la fila de la nota d'abans.
      const restEntry = restsByPulse.get(step);
      if (restEntry) {
        const end = Math.min(step + restEntry.duration, SEQUENCE_PULSES);
        const first = musicalGrid.getCellElement(restEntry.note, step);
        for (let p = step; p < end; p++) {
          musicalGrid.getCellElement(restEntry.note, p)?.classList.add('rest');
        }
        if (first) {
          first.classList.add('rest-start');
          first.style.setProperty('--rest-span', String(end - step));
        }
      }
    },
    () => {
      // onComplete - delay stop to let the last note ring out.
      // La última nota pot tenir iT=2/3, així que esperem la seva
      // duration sencera abans d'aturar el scheduler.
      const lastNote = notes[notes.length - 1];
      const tailPulses = lastNote ? lastNote.duration : 1;
      const lastNoteDelay = intervalSec * tailPulses * 0.9 * 1000;
      setTimeout(() => stopPlayback({ preserveHighlights: true }), lastNoteDelay);
    }
  );
}

/**
 * @param {Object} [opts]
 * @param {boolean} [opts.preserveHighlights=false]
 *   Quan la seqüència acaba naturalment volem deixar les cel·les
 *   il·luminades fins al pròxim play (passem `true`). Quan l'usuari
 *   prem stop a mig play o reinicia, netegem-ho tot (`false`).
 */
function stopPlayback({ preserveHighlights = false } = {}) {
  if (!isPlaying) return;
  isPlaying = false;

  // Stop audio
  audio?.stop();

  // Reset button icon
  const playIcon = playBtn?.querySelector('.icon-play');
  const stopIcon = playBtn?.querySelector('.icon-stop');
  if (playIcon) playIcon.style.display = 'block';
  if (stopIcon) stopIcon.style.display = 'none';
  playBtn?.classList.remove('playing');

  if (!preserveHighlights) {
    // Clear visual highlights
    document.querySelectorAll('.musical-cell.active, .musical-cell.fading-out').forEach(cell => {
      cell.classList.remove('active', 'fading-out');
    });
    clearRests();
  }

  // `.playing` (blau intens + glow) sempre es neteja — és la marca de
  // "sonant ara", no l'estat de la nota.
  document.querySelectorAll('.musical-cell.playing').forEach(cell => cell.classList.remove('playing'));

  // Clear timeline pulse highlight (sempre — això és el cursor del
  // playback, no l'estat "nota tocada").
  document.querySelectorAll('.pulse-marker.highlighted').forEach(el => el.classList.remove('highlighted'));

  // Amaga el playhead vertical.
  musicalGrid?.hidePlayhead?.();
}

// ========== CELL CLICK PREVIEW ==========
// Clicar una cel·la: sona la nota i apareix el rectangle amb el label P-N
// (pols, nota) durant 2 s; després s'esborra. El label reutilitza el ::after
// de hover via la classe `.preview` perquè es vegi sense passar-hi el ratolí.
const CELL_PREVIEW_MS = 2000;   // durada total del preview
const CELL_FADE_MS = 1000;      // fade-out final (dins dels 2 s) — ha de
                                // coincidir amb la transició de .preview-out
const cellPreviewTimers = new WeakMap();

async function handleCellPreview(noteIndex, pulseIndex, cellElement) {
  if (!cellElement) return;

  // Sona la nota (piano melòdic, com el click de cel·la a App12/App25).
  const audioInstance = await initAudio();
  if (window.Tone && audioInstance) {
    const midi = BASE_MIDI + noteIndex;
    const duration = (60 / currentBPM) * 0.9;
    audioInstance.playNote(midi, duration, window.Tone.now());
  }

  // Rectangle (.active) + label P-N (.preview → ::after). Es manté sòlid i,
  // a l'últim tram, s'esvaeix (.preview-out) fins a desaparèixer als 2 s.
  // Reclicar la mateixa cel·la reinicia el cicle.
  const prev = cellPreviewTimers.get(cellElement);
  if (prev) { clearTimeout(prev.fade); clearTimeout(prev.end); }
  cellElement.classList.remove('preview-out');
  cellElement.classList.add('active', 'preview');

  const fade = setTimeout(() => {
    cellElement.classList.add('preview-out');
  }, CELL_PREVIEW_MS - CELL_FADE_MS);
  const end = setTimeout(() => {
    cellElement.classList.remove('active', 'preview', 'preview-out');
    cellPreviewTimers.delete(cellElement);
  }, CELL_PREVIEW_MS);
  cellPreviewTimers.set(cellElement, { fade, end });
}

// ========== INITIALIZATION ==========

async function init() {
  console.log('Initializing App11A...');

  // Setup piano preload in background (reduces latency on first play)
  setupPianoPreload({ delay: 300 });

  // Find the main element and controls
  const appRoot = document.getElementById('app-root');
  const mainElement = appRoot?.querySelector('main');
  if (!mainElement) {
    console.error('Main element not found');
    return;
  }

  const controls = mainElement.querySelector('.controls');
  if (!controls) {
    console.error('Controls element not found');
    return;
  }

  // Single-column layout: grid fills space, controls at bottom
  const mainGridWrapper = document.createElement('div');
  mainGridWrapper.className = 'app11-main-grid';

  // Grid container fills available space
  const gridContainer = document.createElement('div');
  gridContainer.id = 'grid-container';

  mainGridWrapper.appendChild(gridContainer);
  mainElement.appendChild(mainGridWrapper);

  // Move controls to end of wrapper (below grid)
  mainGridWrapper.appendChild(controls);

  // Load preferences
  const prefs = preferenceStorage.load() || {};

  // Create musical grid (no cell interaction in App11A). The last pulse
  // (index TOTAL_PULSES-1) renders as a `·` cycle-end marker — visual
  // only, not playable. Playback already caps at SEQUENCE_PULSES (0..7).
  musicalGrid = createMusicalGrid({
    parent: gridContainer,
    notes: TOTAL_NOTES,
    pulses: TOTAL_PULSES,
    showCycleEnd: true,
    noteFormatter: (index) => index.toString(),
    pulseFormatter: (index) => index.toString(),
    scrollEnabled: false,
    onCellClick: (noteIndex, pulseIndex, cellElement) => {
      handleCellPreview(noteIndex, pulseIndex, cellElement);
    },
    onPulseClick: null  // No pulse clicks
  });

  console.log('Musical grid created (visual only)');

  // Setup Play button
  playBtn = document.getElementById('playBtn');
  if (playBtn) {
    eventHandlers.playClick = handlePlay;
    playBtn.addEventListener('click', eventHandlers.playClick);
  }

  // Listen for sound changes
  eventHandlers.sharedSound = async (e) => {
    const { type, value } = e.detail;
    const audioInstance = await initAudio();

    if (type === 'base' && audioInstance && typeof audioInstance.setBase === 'function') {
      await audioInstance.setBase(value);
    }

    if (type === 'start' && audioInstance && typeof audioInstance.setStart === 'function') {
      await audioInstance.setStart(value);
    }
  };
  document.addEventListener('sharedui:sound', eventHandlers.sharedSound);

  // Listen for instrument changes (header dispatches on window)
  eventHandlers.sharedInstrument = async (e) => {
    const instrument = e.detail.instrument;
    console.log('Instrument changed to:', instrument);

    await initAudio();
    await audio.setInstrument(instrument);

    const currentPrefs = preferenceStorage.load() || {};
    currentPrefs.selectedInstrument = instrument;
    preferenceStorage.save(currentPrefs);
  };
  window.addEventListener('sharedui:instrument', eventHandlers.sharedInstrument);

  // Initialize P1 toggle
  const startIntervalToggle = document.getElementById('startIntervalToggle');
  const startSoundRow = document.querySelector('.interval-select-row');
  if (startIntervalToggle && startSoundRow) {
    initP1ToggleUI({
      checkbox: startIntervalToggle,
      startSoundRow: startSoundRow,
      storageKey: 'app11a:p1Toggle',
      onChange: async (enabled) => {
        const audioInstance = await initAudio();
        if (audioInstance && typeof audioInstance.setStartEnabled === 'function') {
          audioInstance.setStartEnabled(enabled);
        }
      }
    });
  }

  // Initialize color picker
  const selectColorInput = document.getElementById('selectColor');
  if (selectColorInput) {
    // Set initial color from preferences
    const savedColor = prefs.selectColor || '#FFBB33';
    selectColorInput.value = savedColor;
    document.documentElement.style.setProperty('--select-color', savedColor);

    // Listen for changes
    selectColorInput.addEventListener('input', (e) => {
      const newColor = e.target.value;
      document.documentElement.style.setProperty('--select-color', newColor);

      // Save to preferences
      const currentPrefs = preferenceStorage.load() || {};
      currentPrefs.selectColor = newColor;
      preferenceStorage.save(currentPrefs);
    });
  }

  // Register factory reset (U-10): la lib espera un objecte d'opcions —
  // amb el callback nu, storage.clearAll() i onBeforeReload no s'executaven
  // mai i les preferències reals ('app11a::preferences') sobrevivien al
  // reset. clearAll + reload restauren els defaults del codi.
  registerFactoryReset({ storage: preferenceStorage });

  // Initialize mixer menu
  const mixerMenu = document.getElementById('mixerMenu');
  if (mixerMenu && playBtn) {
    initMixerMenu({
      menu: mixerMenu,
      triggers: [playBtn],
      channels: [
        { id: 'start', label: 'P0', allowSolo: true },
        { id: 'pulse', label: 'Pulso', allowSolo: true },
        { id: 'instrument', label: 'Piano', allowSolo: true },
        { id: 'master', label: 'Master', allowSolo: false, isMaster: true }
      ]
    });
  }

  // Initialize audio toggles
  const pulseToggleBtn = document.getElementById('pulseToggleBtn');
  if (pulseToggleBtn) {
    const globalMixer = getMixer();
    initAudioToggles({
      toggles: [{
        id: 'pulse',
        button: pulseToggleBtn,
        storageKey: 'app11a:pulseAudio',
        mixerChannel: 'pulse',
        defaultEnabled: true,
        onChange: (enabled) => {
          if (audio && typeof audio.setPulseEnabled === 'function') {
            audio.setPulseEnabled(enabled);
          }
        }
      }],
      storage: {
        load: () => preferenceStorage.load() || {},
        save: (data) => preferenceStorage.save(data)
      },
      mixer: globalMixer,
      subscribeMixer
    });
  }

  initIdleCaretFlash({ targets: [document.getElementById('playBtn')] });
  console.log('App11A initialized successfully');
}

// ========== CLEANUP ==========

// Store handler references for cleanup
const eventHandlers = {
  playClick: null,
  sharedSound: null,
  sharedInstrument: null
};

window.addEventListener('beforeunload', () => {
  // Cleanup audio and grid
  if (audio) {
    audio.stop?.();
  }

  if (musicalGrid) {
    musicalGrid.destroy?.();
  }

  // Remove event listeners
  if (playBtn && eventHandlers.playClick) {
    playBtn.removeEventListener('click', eventHandlers.playClick);
  }

  if (eventHandlers.sharedSound) {
    document.removeEventListener('sharedui:sound', eventHandlers.sharedSound);
  }

  if (eventHandlers.sharedInstrument) {
    window.removeEventListener('sharedui:instrument', eventHandlers.sharedInstrument);
  }
});

// ========== START ==========

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
