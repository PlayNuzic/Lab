# App-Common — Context for Claude

## Role
Middleware layer between UI and TimelineAudio. 54 modules. Everything reusable across apps lives here.

## Modules by Function

**Initialization:**
- `audio-init.js` — Lazy TimelineAudio creation (suppresses warnings)
- `fraction-app-shell.js` — `createFractionAppShell` (App26-31): preferències + factory reset + sound events + toggles + mixer menu + theme/mute + initAudio (rhythm/melodic) en una crida declarativa
- `fraction-timeline.js` — `createFractionTimeline` (App26-31): esquelet de la línia de temps de fraccions (polsos + etiqueta n/d + ticks de subdivisió + layout %); deltes per app via decoradors
- `fraction-highlight.js` — `createFractionHighlighter` (App26-29): highlights de playback (pols enter + parella marcador/etiqueta) amb el reflow forçat load-bearing
- `fraction-editor-nuzic.css` — crom nuzic compartit del fraction-editor (spinner half-pill, endcaps, franja) amb vars `--fe-*`; les apps l'enllacen abans del seu styles.css
- `dom.js` — `bindAppRhythmElements(appId)` central DOM binding

**Audio & Control:**
- `audio.js` — Bridges for `sharedui:*` events
- `audio-schedule.js` — `computeResyncDelay`, downbeat zero-crossing with look-ahead
- `audio-toggles.js` — Declarative mute toggles (format: '1'=enabled, '0'=disabled)
- `loop-control.js` — 3 variants: `createLoopController`, `createRhythmLoopController`, `createPulseMemoryLoopController`
- `visual-sync.js` — Consolidated visual sync (simple + complete), uses RAF at 60fps

**UI:**
- `fraction-editor.js` — CRUD component with validation, modes: inline/block
- `timeline-layout.js` — DOM positioning of pulses/bars/markers, linear & circular modes (App2-5). NOT subdivision math; do not confuse with `timeline-renderer.js` (fractional timeline DOM creation, App4)
- `template.js` — Shared slots, supports `useIntervalMode` flag
- `tap-tempo-handler.js` — Tap tempo with visual feedback, requires 3 taps minimum
- `play-loading.js` — `withPlayButtonLoading(btn, task)` (U-27): estat de càrrega del Play amb llindar anti-parpelleig de 120ms; restaura sempre, també en error
- `aligned-editor.js` (+ `.css`) — editor alineat amb el plànol (reunió del SI 20/11/2026, punt 19; App12, App15, App20, App25, App25B, App34): cada casella comença a la columna del pols on comença el seu esdeveniment i n'ocupa la durada. musical-grid: `alignColumns` + `placeAlignedCell` (l'editor és dins del `.grid-container`, subgrid). plano-modular: `followPlanoColumns(track, plano-matrix-container)` copia les columnes de la matriu (fr: plantilla + ample exacte), segueix l'scroll horitzontal, es refà sol quan plano-modular redibuixa la matriu, fa fer scroll al plànol si una casella amb focus no es veu i dona `--aligned-label-w` (ample de la línia sonora) a la fila. Línies temporals sense plànol (App13, App28-31): `followTimeline(track, timeline, layout)` posa la tira sota el tram pols 0..final; els Pfr (punts) amb `placeAtPoint`/`placeAt` i `spreadPoints` (s'eixamplen fins a mig camí dels veïns); `pickPointOnTrack(track, free)` (App28/29): fantasma al lloc lliure sota el punter i clic per posar-hi el Pfr, sense casella oberta. Colors per fila (`data-row="temps"` = groc), `.is-silence`, `.is-held` (silenci que guarda una nota perduda en canviar d'escala, «(6)»; App25/25B), `.playing`
- `select-on-entry.js` — `selectOnEntry(doc)` (totes les apps, des de `renderApp` a template.js; 11/12/2026): el clic que entra a una casella (`<input>` de text o número editable) en selecciona tot el valor i el doble clic també; un segon clic dins de la casella activa hi posa el cursor. Arregla Safari (el clic hi deixava el cursor i el número nou s'afegia al que hi havia) i els camps numèrics (BPM, fracció, Lg…), que no seleccionaven a cap navegador. Delegat al document; el contenteditable de pulse-seq (App2/4B/5) no hi entra
- `inert-cell.js` — `makeInertCell(cell, {prefer})` (App13, App14): caselles separadores dels editors (les de color entre valors) que no agafen el focus — fora del Tab, cursor normal, i un clic passa el focus a la casella editable del costat (test P2-02). Els editors alineats (aligned-editor) ja no tenen separadors
- `note-names.js` — noms de les notes (do, do♯, re♭…) en una franja a l'esquerra dels números de la línia sonora (reunió del SI, Fase 4; totes les apps amb línia sonora). `renderNoteNames(host, rows)` el criden `soundline.js`, `musical-grid` i `plano-modular`: una app nova que els faci servir ja els té. Si l'app té escala o transposa, `setNoteNamesScale({ scaleId, root, semitones })` a l'inici i a cada canvi (App21, 23, 24, 25, 25B): `root` és la tònica de l'escala mare, i el ♯ o el ♭ surt de `getNoteSpelling` (`libs/scales/`), igual que al pentagrama. Sense escala, sostinguts. Estil i amplada (`--note-names-w`, 0 si estan amagats) a `nuzic-theme.css`. A la consola, `nuzicNoteNames(false)` els amaga (recordat a localStorage; des del SI, a totes les apps)
- `piano-keyboard.js` (+ `.css`) — `createPianoKeyboard({ container, low, high, orientation, onKeyClick })` (reunió del SI, Fase 5; App10, App18, App23, App24): teclat amb una tecla per semitò i geometria de piano roll (negres = la seva fila, blanques fins a mitja negra), en % com la línia sonora. Vertical penjat de `.soundline` (queda a l'esquerra dels noms); horitzontal on l'app li doni amplada. `setLit(midis)` (escala, rosa), `press(midi, ms)` (nota que sona, blau), `release`, `setRange`, `destroy`; `keyLayout(low, high)` pur per als tests
- `info-tooltip.js` — `createInfoTooltip` (App17, App25/25B, App28-34…): tooltip flotant sota un ancoratge; es clampa al viewport perquè no es talli a les vores (p.ex. primera casella d'un editor); auto-hide en scroll/resize, auto-remove opcional (un `show()` nou torna a comptar el temps)
- `transport-live-update.js` — `createLiveTransportPush({apply, isLive})` (A-13): push d'edicions en viu al transport amb debounce trailing de 250ms — cap transitòria de tecleig (bpm=2, totalPulses=1) arriba al worklet

**Utilities:**
- `subdivision.js` — `interval = 60 / bpm`, pulse count calculations
- `number-utils.js` — Consolidated: GCD, LCM, ranges, formatting, random int
- `preferences.js` — Persistent storage with namespace (`prefix::key`), theme sync, factory reset
- `logger.js` — `log` gated per `?dev` o localStorage `nuzic-debug` (H-13); console.warn/error mai hi passen
- `led-manager.js`, `utils.js`, `mixer-menu.js`

**Fórmula Lg/V=T/60 — tres implementacions DELIBERADES (H-04, no unificar):**
`subdivision.js` (`fromLgAndTempo`), `formula-solver.js` (`computeField`) i
`formula-renderer.js` reimplementen la mateixa aritmètica per separat perquè cadascuna
té una política de capa diferent: `formula-solver.js` ARRODONEIX expressament (s'escriu
de tornada als inputs d'App1, tests ho asserten literal); `formula-renderer.js` NO
arrodoneix a propòsit (delega als formatters, que són intercanviables); `subdivision.js`
cobreix només una direcció (Lg,tempo→interval) i valida diferent (retorna `null` en lloc
de fallar). Unificar-les exigiria tocar `subdivision.js` (Nivell 1) o crear una quarta
implementació — decisió presa: mantenir-les separades i documentades aquí.

**Rhythm & Notation:**
- `pulse-selectability.js` — Pulse 0 and Lg are NOT directly selectable. Epsilon: `1e-6`

**Polirítmia i geometria circular (redisseny App4/App1, 2026-06):**
- `circular-rings.js` (+ `.css`) — `createCircularRings`: anells concèntrics polirítmics (App4). Cercle base (pols) + un anell per fracció; radi ∝ velocitat. State-in/events-out (`render`/`highlightPosition`/`onDotClick`). Helpers purs exportats per als tests (`idealRadius`, `resolveRadii`, `RING_GEOMETRY`, `saturatedAccent`…).
- `circular-timeline-ring.js` — `renderCircularRingNumbers`: posiciona els números del donut circular per trigonometria (App1 en loop + App17). Comparteix el CSS `.timeline.circular` de `shared-ui/nuzic-theme.css`.
- `formula-solver.js` — `createFormulaSolver`: resol Lg/V = T/60 amb el model "els dos últims editats manen" (recència); `touch`/`resolve` (App1).
- `polyrhythm-info.js` — `computePolyrhythmInfo`: cicle gran (mcm dels numeradors reduïts), velocitats V·d/n, pulsos fracc/cicle i proporció polirítmica reduïda incloent el pols (panell ∑ d'App4). Mòdul pur, amb tests.

**Plano grid (App19/20, App32-35):**
- `plano-note-renderer.js` — `renderNoteBars` (barres de nota + silencis), `renderSilenceLines` (línia discontínua als forats entre notes, continuant la fila de l'última nota — estil App15/App25B; l'estil, amb la «s» del silenci, és a `plano-modular.css`), `wouldOverlap`/`removeOverlappingNotes` (mode monofònic). `renderNoteBars` accepta `totalColumns` per posicionar HORITZONTALMENT en **% EXACTE** (encaixa amb columnes 1fr sense la deriva de `índex × offsetWidth` arrodonit); el mode px legacy (`cellWidth`) es manté retrocompatible. Vertical sempre en px (cellHeight enter). Les línies/números d'interval estil App15 viuen a `libs/interval-overlay/`.

## MOVED to Sub-Packages (do NOT duplicate)
- pulse-seq → `libs/pulse-seq/`
- notation → `libs/notation/`
- random → `libs/random/`

## Key Constants
- BPM: lib default min 30, max 240, default 100 (les apps 9+ fixen 50-150 per política, 2026-06). DO NOT clamp during typing (allows multi-digit entry), auto-clamp after 1.5s or on blur.
- Circular timeline: hide numbers if Lg >= 100, number offset 44px
- Audio init order — MELODIC apps: (1) load Tone.js, (2) wait user interaction, (3) Tone.start(). RHYTHM apps (A-08): gest → TimelineAudio natiu directe (context propi a 44100; Tone NO es carrega — el playback rítmic és worklet+BufferSource+GainNode i el mixer és només estat)

## Tests
38 suites in `__tests__/`: audio, audio-schedule, audio-toggles, fraction-editor, loop-resize, subdivision, tap-resync, simple-visual-sync, circular-rings, formula-solver, polyrhythm-info, plus dedicated unit tests.
