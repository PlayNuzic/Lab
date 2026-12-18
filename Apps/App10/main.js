// App10: Línea Sonora - Visual melodic line with piano playback
import { createSoundline } from '../../libs/app-common/soundline.js';
import { createMelodicAudioInitializer } from '../../libs/app-common/audio-init.js';
import { createNoteHighlightController } from '../../libs/app-common/note-highlight.js';
import { createPianoKeyboard } from '../../libs/app-common/piano-keyboard.js';
import { registerFactoryReset, createPreferenceStorage } from '../../libs/app-common/preferences.js';
import { ensureToneLoaded } from '../../libs/sound/tone-loader.js';
import { setupPianoPreload, loadPiano, playNote } from '../../libs/sound/piano.js';
import { log } from '../../libs/app-common/logger.js';

// ========== ESTADO ==========
let isPlaying = false;
let audio = null;
let soundline = null;
let noteHighlightController = null;
let piano = null;
let randomNotes = [];
let currentBPM = 0;
// Els números i l'espai de les notes NO són clicables fins que s'ha reproduït
// l'escala cromàtica inicial (handleStartOverlay).
let notesReady = false;

// Referencias a elementos del DOM
let soundlineWrapper = null;
let playBtn = null;
let startOverlay = null;

// ========== CONFIGURACIÓN ==========
const TOTAL_NOTES = 6;  // 6 notas aleatorias (changed from 4)
const MIN_NOTE = 0;      // Nota 0 (MIDI 60 = C4)
const MAX_NOTE = 11;     // Nota 11 (MIDI 71 = B4)
const MIN_BPM = 50;
const MAX_BPM = 150;
const CHROMATIC_BPM = 160; // BPM fijo para escala cromática inicial

// Storage de preferencias
const preferenceStorage = createPreferenceStorage('app10');

// ========== FUNCIONES DE RANDOM ==========
function getRandomBPM() {
  return Math.floor(Math.random() * (MAX_BPM - MIN_BPM + 1)) + MIN_BPM;
}

function getRandomNoteIndex() {
  return Math.floor(Math.random() * (MAX_NOTE - MIN_NOTE + 1)) + MIN_NOTE;
}

function generateRandomNotes() {
  const notes = [];
  for (let i = 0; i < TOTAL_NOTES; i++) {
    notes.push(getRandomNoteIndex());
  }
  return notes;
}

// ========== FUNCIONES DE DIBUJO ==========
function drawSoundline() {
  if (!soundlineWrapper) return;

  // Limpiar contenido previo
  soundlineWrapper.innerHTML = '';

  // Crear soundline usando módulo compartido. `onNoteClick` fa clicables els
  // números (i, per teclat, amb Enter/Espai); les hitzones cobreixen l'espai
  // de la dreta fins als rectangles de nota.
  soundline = createSoundline({ container: soundlineWrapper, onNoteClick: (i) => handleNoteClick(i) });
  createNoteHitzones();

  // Teclat de piano a l'esquerra dels noms: cada tecla és un número (Fase 5 del SI).
  const low = soundline.getMidiForNote(0);
  piano = createPianoKeyboard({
    container: soundline.element,
    low,
    high: soundline.getMidiForNote(soundline.getCount() - 1),
    onKeyClick: (midi) => handleNoteClick(midi - low),
  });

  log('Soundline creada correctamente');
}

/**
 * Zona de clic transparent per nota, estirada cap a la dreta fins on apareixen
 * els rectangles (.note-highlight). Viuen a `.soundline` i queden DARRERE dels
 * números (z-index): dins la soundline els números són el target; a la dreta la
 * hitzone captura el clic. Només actives després de l'escala inicial (CSS
 * `.notes-ready`). Patró d'App18.
 */
function createNoteHitzones() {
  if (!soundline?.element) return;
  const total = soundline.getCount();
  for (let i = 0; i < total; i++) {
    const hz = document.createElement('div');
    hz.className = 'soundline-hitzone';
    hz.dataset.noteIndex = i;
    hz.style.top = `${soundline.getNotePosition(i)}%`;
    hz.style.height = `${100 / total}%`;
    hz.style.transform = 'translateY(-50%)';
    hz.addEventListener('click', () => handleNoteClick(i));
    soundline.element.appendChild(hz);
  }
}

/**
 * Clic en un número o en l'espai d'una nota → sona la nota amb el seu highlight.
 * Es bloqueja fins que l'escala inicial s'ha reproduït i mentre sona la seqüència.
 */
function handleNoteClick(noteIndex) {
  if (!notesReady || isPlaying) return;
  const midi = soundline.getMidiForNote(noteIndex);
  playNote(midi, 0.5);
  showNote(noteIndex, 500);
}

/** La nota que sona: el rectangle a la línia sonora i la tecla del piano. */
function showNote(noteIndex, ms) {
  noteHighlightController.highlightNote(noteIndex, ms);
  piano?.press(soundline.getMidiForNote(noteIndex), ms);
}

// ========== AUDIO ==========
// Usar MelodicTimelineAudio para soporte de piano
const _baseInitAudio = createMelodicAudioInitializer({
  defaultInstrument: 'piano'
});

async function initAudio() {
  if (!audio) {
    audio = await _baseInitAudio();
    if (typeof window !== 'undefined') {
      window.__labAudio = audio;
      window.NuzicAudioEngine = audio;
    }
    log('Audio engine inicializado');
  }
  return audio;
}

if (typeof window !== 'undefined') {
  window.__labInitAudio = initAudio;
}

async function handlePlay() {
  if (isPlaying) return; // Bloquear si ya está reproduciendo

  // Show loading indicator
  const playIcon = playBtn?.querySelector('.icon-play');
  if (playIcon) {
    playIcon.style.opacity = '0.5';
  }

  // Ensure Tone.js is loaded
  await ensureToneLoaded();

  // Initialize audio engine if needed
  await initAudio();

  // Restore button opacity after loading
  if (playIcon) {
    playIcon.style.opacity = '1';
  }

  // Generar BPM
  currentBPM = getRandomBPM();

  // Generar SOLO 6 notas aleatorias (sin escala cromática)
  randomNotes = generateRandomNotes();

  // Log de información
  log(`BPM: ${currentBPM}`);
  log(`Total notas: ${randomNotes.length} (random)`);
  log(`Notas: ${randomNotes.join(', ')}`);

  // Calcular intervalo entre notas (en segundos)
  const intervalSec = 60 / currentBPM;

  // Marcar como reproduciendo
  isPlaying = true;
  if (playBtn) {
    playBtn.disabled = true;
    playBtn.classList.add('playing');
  }

  // Limpiar highlights previos
  noteHighlightController.clearHighlights();

  // A-16: l'àudio s'agenda TOT per avançat al rellotge d'àudio (playNote
  // accepta un offset en segons sobre Tone.now()) — els onsets ja no
  // hereten el jitter del main thread. Carreguem el piano UNA vegada abans
  // del bucle perquè la primera nota no desplaci les altres mentre espera.
  // Els setTimeout queden només per als highlights visuals.
  await loadPiano();
  let currentTime = 0; // Tiempo acumulado en segundos

  for (let idx = 0; idx < randomNotes.length; idx++) {
    const noteIndex = randomNotes[idx];
    const midi = soundline.getMidiForNote(noteIndex);

    // Todas las notas tienen la misma duración (1 pulso)
    const noteDurationSec = intervalSec;

    playNote(midi, noteDurationSec * 0.9, currentTime);

    const delayMs = currentTime * 1000;
    setTimeout(() => {
      log(`[RANDOM] Nota ${idx + 1}/6: ${noteIndex} (MIDI ${midi})`);
      showNote(noteIndex, noteDurationSec * 1000 * 0.9);
    }, delayMs);

    // Avanzar tiempo para la próxima nota
    currentTime += noteDurationSec;
  }

  // Callback al completar toda la secuencia
  setTimeout(() => {
    isPlaying = false;
    if (playBtn) {
      playBtn.disabled = false;
      playBtn.classList.remove('playing');
    }
    noteHighlightController.clearHighlights();
    log('Secuencia finalizada');
  }, currentTime * 1000);
}

/**
 * Plays chromatic scale with visual highlights
 * @param {number[]} notes - Array of note indices (0-11)
 * @param {number} intervalMs - Time between notes in milliseconds
 */
async function playChromaticScale(notes, intervalMs) {
  for (let i = 0; i < notes.length; i++) {
    const noteIndex = notes[i];
    const midi = soundline.getMidiForNote(noteIndex);

    log(`[INTRO] Nota ${i}: ${noteIndex} (MIDI ${midi})`);

    // Play note and highlight
    await playNote(midi, (intervalMs / 1000) * 0.9);
    showNote(noteIndex, intervalMs * 0.9);

    // Wait for next note
    if (i < notes.length - 1) {
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  }

  log('Chromatic scale completed');
}

/**
 * Handles the start overlay click
 * Plays chromatic scale (0-11) at BPM 160, then hides overlay
 */
async function handleStartOverlay() {
  log('Start overlay clicked - playing chromatic scale');

  // Hide overlay
  startOverlay.classList.add('hidden');

  // Ensure Tone.js is loaded first
  await ensureToneLoaded();

  // Initialize audio engine
  await initAudio();

  // Petit delay per assegurar que els samples estan preparats
  await new Promise(resolve => setTimeout(resolve, 250));

  // Play chromatic scale: notes 0-11 ascending at BPM 160
  const chromaticNotes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const intervalMs = (60 / CHROMATIC_BPM) * 1000;

  log(`Playing chromatic scale at ${CHROMATIC_BPM} BPM (interval: ${intervalMs.toFixed(0)}ms)`);

  // Play scale with visual feedback
  await playChromaticScale(chromaticNotes, intervalMs);

  // A partir d'ara els números i l'espai de les notes són clicables.
  notesReady = true;
  soundlineWrapper?.classList.add('notes-ready');
}

// ========== EVENT HANDLERS ==========
function setupEventHandlers() {
  // Obtener botón Play del template
  playBtn = document.getElementById('playBtn');

  if (playBtn) {
    playBtn.addEventListener('click', handlePlay);
  }

  // Manejo de cambios de tema (manejado por header compartido)
  document.addEventListener('sharedui:theme', () => {
    // El tema ya es manejado automáticamente
  });

  // Manejo de cambios de instrumento
  document.addEventListener('sharedui:instrument', (e) => {
    log('Instrumento cambiado:', e.detail.instrument);
    // Por ahora solo tenemos piano, en el futuro podríamos cargar otros instrumentos
  });
}

// ========== FACTORY RESET ==========
registerFactoryReset({ storage: preferenceStorage });

// ========== INICIALIZACIÓN ==========
function initApp() {
  log('Inicializando App10: Línea Sonora');

  // Get timeline element from template
  const timeline = document.getElementById('timeline');
  if (!timeline) {
    console.error('Cannot find #timeline element');
    return;
  }

  // Extract .controls before removing .middle (patrón exacto App14)
  const middle = document.querySelector('.middle');
  const controlsSection = middle?.querySelector('.controls');
  if (controlsSection && timeline.parentElement) {
    // Insert controls as sibling BEFORE timeline-wrapper (no wrapper needed)
    timeline.parentElement.parentElement.insertBefore(controlsSection, timeline.parentElement);
  }
  middle?.remove();

  // Create soundline container inside timeline (como App14)
  const soundlineContainer = document.createElement('div');
  soundlineContainer.className = 'soundline-container';
  timeline.appendChild(soundlineContainer);

  // Set soundlineWrapper reference for drawSoundline
  soundlineWrapper = soundlineContainer;

  log('Layout creado correctamente (patrón App14)');

  // Dibujar soundline vertical
  drawSoundline();

  // Crear controlador de highlights
  noteHighlightController = createNoteHighlightController({
    container: soundlineContainer,
    soundline,
    notes: 12
  });

  // Configurar event listeners
  setupEventHandlers();

  // Create start overlay (deferred piano initialization) - específico App10
  startOverlay = document.createElement('div');
  startOverlay.className = 'start-overlay';
  startOverlay.textContent = '';
  document.body.appendChild(startOverlay);

  // Start overlay click handler
  startOverlay.addEventListener('click', handleStartOverlay);

  // Precargar samples de piano para evitar latencia en el primer play
  setupPianoPreload({ delay: 300 });

  log('App10 inicializada correctamente - esperando interacción del usuario');
}

// Ejecutar cuando el DOM esté listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
