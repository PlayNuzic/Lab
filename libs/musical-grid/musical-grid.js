// libs/musical-grid/musical-grid.js
// Self-contained 2D musical grid system (App12/15/25/25B)
// (P-28: el seu avantpassat libs/app-common/grid-layout.js — fork mort amb
// reflow per cel·la — es va esborrar el 2026-06-11; aquesta és la implementació viva)

import { renderNoteNames } from '../app-common/note-names.js';

/**
 * Creates a complete 2D musical grid with soundline, timeline, and interactive cells
 * Everything is handled internally - no need to manage soundline/timeline/plane separately
 *
 * @param {Object} config - Grid configuration
 * @param {HTMLElement} config.parent - Parent container to append grid
 * @param {number} [config.notes=12] - Number of vertical note divisions (0 to notes-1)
 * @param {number} [config.pulses=9] - Number of horizontal pulse markers (0 to pulses-1)
 * @param {number} [config.startMidi=60] - Starting MIDI note (C4 by default)
 * @param {boolean} [config.fillSpaces=true] - If true, cells fill spaces BETWEEN pulses (n-1 cells horizontally)
 * @param {boolean} [config.scrollEnabled=false] - Enable scroll for larger grids
 * @param {Object} [config.containerSize] - Fixed container size when scrollEnabled {width, height}
 * @param {Object} [config.visibleCells] - Visible cell counts when scrollEnabled {notes, pulses}
 * @param {Object} [config.cellSize] - Minimum cell size when scrollEnabled {minWidth, minHeight}
 * @param {Function} [config.onCellClick] - (noteIndex, pulseIndex, cellElement) => void
 * @param {Function} [config.onNoteClick] - (noteIndex, midi, noteElement) => void
 * @param {Function} [config.onPulseClick] - (pulseIndex, pulseElement) => void
 * @param {Function} [config.onDotClick] - (noteIndex, pulseIndex, dotElement) => void - Handler for N-P dot clicks
 * @param {Function} [config.cellRenderer] - (noteIndex, pulseIndex, cellElement) => void - Custom cell rendering
 * @param {Function} [config.noteFormatter] - (noteIndex, midi) => string - Custom note label
 * @param {Function} [config.pulseFormatter] - (pulseIndex) => string - Custom pulse label
 * @param {string} [config.soundlineHeader] - Text opcional de capçalera sobre la línia sonora
 * @param {string} [config.cellClassName='musical-cell'] - CSS class for cells
 * @param {string} [config.activeClassName='active'] - CSS class for active cells
 * @param {string} [config.highlightClassName='highlight'] - CSS class for highlighted cells
 * @param {HTMLElement} [config.insertBefore] - Insert grid before this element
 * @param {boolean|Object} [config.showIntervals=false] - Show interval bars and numbers (true/false or {horizontal: bool, vertical: bool, cellLines: bool})
 * @param {string} [config.intervalColor='#4A9EFF'] - Color for interval bars and numbers
 * @returns {Object} Grid controller API
 */
export function createMusicalGrid(config) {
  // Validate required config
  if (!config || !config.parent) {
    throw new Error('createMusicalGrid requires config.parent');
  }

  // Extract config with defaults
  const {
    parent,
    notes = 12,
    pulses = 9,
    startMidi = 60,
    fillSpaces = true,
    scrollEnabled = false,
    containerSize = null,
    visibleCells = null,
    cellSize = null,
    onCellClick = null,
    onNoteClick = null,
    onPulseClick = null,
    onDotClick = null,
    cellRenderer = null,
    noteFormatter = null,
    pulseFormatter = null,
    soundlineHeader = '',
    cellClassName = 'musical-cell',
    activeClassName = 'active',
    highlightClassName = 'highlight',
    insertBefore = null,
    showIntervals = false,
    intervalColor = '#4A9EFF',
    // When true, the last pulse marker (index `pulses - 1`) is rendered
    // as a `·` cycle-end glyph instead of its numeric label. The shared
    // nuzic-theme rule `.pulse-marker.cycle-end` supplies the double-dash
    // tick pattern. The marker is NOT clickable (skipped in onPulseClick).
    showCycleEnd = false
  } = config;

  // Normalize showIntervals to object {horizontal, vertical, cellLines}
  const intervalsConfig = typeof showIntervals === 'object' && showIntervals !== null
    ? {
        horizontal: showIntervals.horizontal ?? true,
        vertical: showIntervals.vertical ?? true,
        cellLines: showIntervals.cellLines ?? false
      }
    : {
        horizontal: showIntervals,
        vertical: showIntervals,
        cellLines: false
      };

  // Validate dimensions
  if (notes <= 0 || pulses <= 0) {
    throw new Error('createMusicalGrid requires notes > 0 and pulses > 0');
  }

  // Internal state
  const containers = {};
  const cells = [];
  // LP-03: índex O(1) per a getCellElement — abans cells.find() lineal,
  // cridat per parella a cada edició i per pols durant el playback.
  const cellIndex = new Map();
  const noteElements = [];
  const pulseElements = [];
  let isRendered = false;
  let resizeObserver = null;
  let resizeTimeout = null;

  // Playhead state (vegeu el bloc PLAYHEAD més avall).
  let playheadElement = null;
  let playheadPulse = -1;
  let playheadVisible = false;

  // Store current interval path data for redrawing on resize
  let currentIntervalPairs = null;
  let currentIntervalPolyphonic = false;
  let currentIntervalBasePair = null;

  // Calculate horizontal cell count based on fillSpaces
  const hCellCount = fillSpaces ? pulses - 1 : pulses;

  /**
   * Create the complete grid structure
   */
  function createGridStructure() {
    // Main grid container (CSS Grid 2x2)
    const gridContainer = document.createElement('div');
    gridContainer.className = 'grid-container';
    if (soundlineHeader) {
      gridContainer.classList.add('grid-container--soundline-header');
    }

    // Apply scroll container size if provided
    if (scrollEnabled && containerSize) {
      if (containerSize.width) gridContainer.style.width = containerSize.width;
      if (containerSize.height) gridContainer.style.height = containerSize.height;
      if (containerSize.maxWidth) gridContainer.style.maxWidth = containerSize.maxWidth;
      if (containerSize.maxHeight) gridContainer.style.maxHeight = containerSize.maxHeight;
    }

    // Soundline wrapper (top-left)
    const soundlineWrapper = document.createElement('div');
    soundlineWrapper.className = 'soundline-wrapper';

    // Capçalera optativa, enganxada a la part superior de la columna sonora.
    // El padding reservat per CSS manté la soundline i la matriu alineades.
    if (soundlineHeader) {
      const header = document.createElement('div');
      header.className = 'musical-grid-soundline-header';
      header.textContent = soundlineHeader;
      soundlineWrapper.appendChild(header);
      containers.soundlineHeader = header;
    }

    // Enable vertical scroll if needed
    if (scrollEnabled) {
      soundlineWrapper.style.overflowY = 'auto';
      soundlineWrapper.style.overflowX = 'hidden';
      soundlineWrapper.style.scrollbarWidth = 'none'; // Firefox
      soundlineWrapper.style.msOverflowStyle = 'none'; // IE/Edge
    }

    // Matrix container (top-right) - where cells are rendered
    const matrixContainer = document.createElement('div');
    matrixContainer.className = 'matrix-container';

    // Enable scroll if needed
    if (scrollEnabled) {
      matrixContainer.style.overflow = 'auto';
      matrixContainer.style.scrollBehavior = 'smooth';
    }

    // Spacer (bottom-left) - empty cell in grid
    const spacer = document.createElement('div');
    spacer.style.gridColumn = '1';
    spacer.style.gridRow = '2';

    // Timeline wrapper (bottom-right)
    const timelineWrapper = document.createElement('div');
    timelineWrapper.className = 'timeline-wrapper';

    // Enable horizontal scroll if needed
    if (scrollEnabled) {
      timelineWrapper.style.overflowX = 'auto';
      timelineWrapper.style.overflowY = 'hidden';
      timelineWrapper.style.scrollbarWidth = 'none'; // Firefox
      timelineWrapper.style.msOverflowStyle = 'none'; // IE/Edge
    }

    // Assemble structure
    gridContainer.appendChild(soundlineWrapper);
    gridContainer.appendChild(matrixContainer);
    gridContainer.appendChild(spacer);
    gridContainer.appendChild(timelineWrapper);

    // Insert into parent
    if (insertBefore && insertBefore.parentNode === parent) {
      parent.insertBefore(gridContainer, insertBefore);
    } else {
      parent.appendChild(gridContainer);
    }


    // Store references
    containers.grid = gridContainer;
    containers.soundline = soundlineWrapper;
    containers.matrix = matrixContainer;
    containers.timeline = timelineWrapper;

    return containers;
  }

  /**
   * Render vertical soundline with note labels
   */
  function renderSoundline() {
    const container = containers.soundline;

    // Create inner expandible container for scroll support
    let innerContainer = container;
    if (scrollEnabled) {
      innerContainer = document.createElement('div');
      innerContainer.className = 'soundline-inner';
      innerContainer.style.position = 'relative';

      // Calculate expanded height based on cellSize
      if (cellSize && cellSize.minHeight) {
        const expandedHeight = notes * cellSize.minHeight;
        innerContainer.style.minHeight = `${expandedHeight}px`;
        innerContainer.style.height = `${expandedHeight}px`;
      }

      container.appendChild(innerContainer);
      containers.soundlineInner = innerContainer;
    }

    // Create vertical line
    const line = document.createElement('div');
    line.className = 'soundline';
    innerContainer.appendChild(line);

    // Note: Top label removed - all notes are handled by noteFormatter in the loop below

    // Create note elements (0 to notes-1, from bottom to top visually)
    for (let i = 0; i < notes; i++) {
      const noteIndex = notes - 1 - i; // Reverse for visual top-to-bottom = high-to-low
      const midi = startMidi + noteIndex;

      // Division marker (horizontal line) — skip top and bottom edges
      const yPct = ((i + 0.5) / (notes + 1)) * 100;
      if (i > 0) {
        const division = document.createElement('div');
        division.className = 'soundline-division';
        division.style.top = `${yPct}%`;
        innerContainer.appendChild(division);
      }

      // Note label (clickable number) - CENTERED between divisions
      const noteLabel = document.createElement('div');
      noteLabel.className = 'soundline-number';
      noteLabel.dataset.noteIndex = noteIndex;
      noteLabel.dataset.midi = midi;
      noteLabel.textContent = noteFormatter ? noteFormatter(noteIndex, midi) : noteIndex;

      // Align label with the bottom division line of the cell (i + 1)
      const yPos = ((i + 1.5) / (notes + 1)) * 100;
      noteLabel.style.top = `${yPos}%`;
      noteLabel.style.transform = 'translateY(-50%)';  // Center on the division line

      // Click handler
      if (onNoteClick) {
        noteLabel.style.cursor = 'pointer';
        noteLabel.addEventListener('click', () => {
          onNoteClick(noteIndex, midi, noteLabel);
        });
      }

      innerContainer.appendChild(noteLabel);
      noteElements.push({ index: noteIndex, element: noteLabel, midi });
    }

    drawNoteNames();

    // Bottom edge division removed — grid left open at top and bottom

    // Render interval bars and numbers if enabled
    if (intervalsConfig.vertical) {
      renderSoundlineIntervals(innerContainer);
    }
  }

  /**
   * Franja amb els noms de les notes, a l'esquerra dels números.
   * @param {Function} [hasName] - (noteIndex) => boolean; per defecte, totes
   */
  function drawNoteNames(hasName = () => true) {
    renderNoteNames(containers.soundlineInner || containers.soundline, noteElements
      .filter(({ index }) => hasName(index))
      .map(({ element, midi }) => ({ midi, top: element.style.top })));
  }

  /**
   * Render interval bars and numbers in soundline (vertical)
   */
  function renderSoundlineIntervals(container) {
    // Total number of intervals (spaces between notes)
    // Create interval numbers (1 to notes-1) - positioned between notes
    for (let i = 1; i < notes; i++) {
      const intervalNum = document.createElement('div');
      intervalNum.className = 'interval-number vertical';
      intervalNum.dataset.intervalIndex = i;
      intervalNum.textContent = i;

      // Position centered between note (i-1) and note (i)
      // Uses same spacing as note divisions to maintain alignment with cell rows
      const yPct = ((i) / (notes + 1)) * 100;
      intervalNum.style.top = `${yPct}%`;
      intervalNum.style.transform = 'translateY(-50%)';

      container.appendChild(intervalNum);
    }

    // Create interval bars (1 to notes-1) - vertical bars between notes
    for (let i = 1; i < notes; i++) {
      const bar = document.createElement('div');
      bar.className = 'interval-bar vertical';
      bar.dataset.intervalIndex = i;

      // Calculate position and height to match cell rows exactly
      // Bar starts at note (i-1) and ends at note (i)
      const startPct = ((i - 1 + 0.5) / (notes + 1)) * 100;
      const heightPct = 100 / (notes + 1);

      bar.style.top = `${startPct}%`;
      bar.style.height = `${heightPct}%`;

      container.appendChild(bar);
    }

    // Apply interval color CSS variable to container
    container.style.setProperty('--interval-color', intervalColor);
  }

  /**
   * Render horizontal timeline with pulse markers
   */
  function renderTimeline() {
    const container = containers.timeline;


    // Create inner expandible container for scroll support
    let innerContainer = container;
    if (scrollEnabled) {
      innerContainer = document.createElement('div');
      innerContainer.className = 'timeline-inner';
      innerContainer.style.position = 'relative';

      // Calculate expanded width based on cellSize
      if (cellSize && cellSize.minWidth) {
        const expandedWidth = hCellCount * cellSize.minWidth;
        innerContainer.style.minWidth = `${expandedWidth}px`;
        innerContainer.style.width = `${expandedWidth}px`;
      }

      container.appendChild(innerContainer);
      containers.timelineInner = innerContainer;
    }

    // Create horizontal line
    const line = document.createElement('div');
    line.className = 'timeline-line';
    innerContainer.appendChild(line);

    // Make timeline-line dynamic to match interval-bars width
    const totalIntervals = pulses - 1;
    let timelineWidth;

    if (scrollEnabled && cellSize && cellSize.minWidth) {
      // Scroll mode: use fixed cellSize from config
      timelineWidth = totalIntervals * cellSize.minWidth;
    } else {
      // Responsive mode: calculate from matrix container width
      const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
      timelineWidth = matrixWidth;
    }

    line.style.width = `${timelineWidth}px`;
    line.style.right = 'auto'; // Cancel the default right: 0

    // Create pulse markers (0 to pulses-1) in PIXELS
    const endpointIndex = pulses - 1;
    for (let i = 0; i < pulses; i++) {
      // Pulse marker (short vertical line)
      const marker = document.createElement('div');
      marker.className = 'pulse-marker';
      marker.dataset.pulseIndex = i;

      // Calculate position in PIXELS to match cell columns exactly
      let markerLeft;

      if (scrollEnabled && cellSize && cellSize.minWidth) {
        // Scroll mode: use fixed cellSize from config
        markerLeft = i * cellSize.minWidth;
      } else {
        // Responsive mode: calculate from matrix container width
        const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
        const cellWidth = matrixWidth / totalIntervals;
        markerLeft = i * cellWidth;
      }

      marker.style.left = `${markerLeft}px`;

      const isCycleEnd = showCycleEnd && i === endpointIndex;
      if (isCycleEnd) {
        marker.classList.add('cycle-end');
        marker.textContent = '·';
      } else {
        marker.textContent = pulseFormatter ? pulseFormatter(i) : i;
      }

      // Click handler for pulse markers. Cycle-end markers are visual
      // only — skip the handler so they can't be toggled.
      if (onPulseClick && !isCycleEnd) {
        marker.style.cursor = 'pointer';
        marker.style.pointerEvents = 'auto';
        marker.style.zIndex = '30';
        marker.addEventListener('click', () => {
          onPulseClick(i, marker);
        });
      }

      innerContainer.appendChild(marker);

      pulseElements.push({ index: i, element: marker });
    }

    // Render interval bars and numbers if enabled
    if (intervalsConfig.horizontal) {
      renderTimelineIntervals(innerContainer);
    }
  }

  /**
   * Render interval bars and numbers in timeline (horizontal)
   */
  function renderTimelineIntervals(container) {
    // Total number of intervals (spaces between pulses)
    const totalIntervals = pulses - 1;

    // Create interval numbers (1 to pulses-1)
    for (let i = 1; i < pulses; i++) {
      const intervalNum = document.createElement('div');
      intervalNum.className = 'interval-number';
      intervalNum.dataset.intervalIndex = i;
      intervalNum.textContent = i;

      // Position centered between pulse (i-1) and pulse (i) in PIXELS
      let numLeft;

      if (scrollEnabled && cellSize && cellSize.minWidth) {
        // Scroll mode: use fixed cellSize from config
        numLeft = (i - 0.5) * cellSize.minWidth;
      } else {
        // Responsive mode: calculate from matrix container width
        const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
        const cellWidth = matrixWidth / totalIntervals;
        numLeft = (i - 0.5) * cellWidth;
      }

      intervalNum.style.left = `${numLeft}px`;

      container.appendChild(intervalNum);
    }

    // Create interval bars (1 to pulses-1)
    for (let i = 1; i < pulses; i++) {
      const bar = document.createElement('div');
      bar.className = 'interval-bar horizontal';
      bar.dataset.intervalIndex = i;

      // Calculate position and width in PIXELS to match cell columns exactly
      // Bar starts at pulse (i-1) and ends at pulse (i)
      let barLeft, barWidth;

      if (scrollEnabled && cellSize && cellSize.minWidth) {
        // Scroll mode: use fixed cellSize from config
        barWidth = cellSize.minWidth;
        barLeft = (i - 1) * barWidth;
      } else {
        // Responsive mode: calculate from matrix container width
        const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
        barWidth = matrixWidth / totalIntervals;
        barLeft = (i - 1) * barWidth;
      }

      bar.style.left = `${barLeft}px`;
      bar.style.width = `${barWidth}px`;

      container.appendChild(bar);
    }

    // Apply interval color CSS variable to container
    container.style.setProperty('--interval-color', intervalColor);
  }

  // P-06: el rect de la matriu es llegeix UNA vegada per passada síncrona —
  // abans cada cel·la/marcador/segment el rellegia just després d'un
  // appendChild o style write (reflow forçat per element: ~200 a un grid
  // 12×17 en crear, i el mateix a cada resize/edició). Les escriptures del
  // grid són sobre fills absolutament posicionats, així que el rect del
  // contenidor no canvia dins de la passada; la cache mor al següent frame.
  let rectCache = new Map();
  let rectCacheFlushScheduled = false;

  function getContainerRect(el) {
    let rect = rectCache.get(el);
    if (!rect) {
      rect = el.getBoundingClientRect();
      rectCache.set(el, rect);
      if (!rectCacheFlushScheduled && typeof requestAnimationFrame === 'function') {
        rectCacheFlushScheduled = true;
        requestAnimationFrame(() => {
          rectCache.clear();
          rectCacheFlushScheduled = false;
        });
      }
    }
    return rect;
  }

  /**
   * Calculate cell bounds based on note and pulse indices
   */
  function computeCellBounds(noteIndex, hIndex) {
    // Note: noteIndex is the actual note (0-11)
    // hIndex is the horizontal cell index (0 to hCellCount-1)

    // Use inner container for scroll mode, outer container otherwise
    const targetContainer = scrollEnabled && containers.matrixInner
      ? containers.matrixInner
      : containers.matrix;

    const matrixRect = getContainerRect(targetContainer);
    if (matrixRect.width === 0 || matrixRect.height === 0) {
      return { left: 0, top: 0, width: 0, height: 0 };
    }

    // Vertical: note position (top-to-bottom = high-to-low note)
    const visualNoteIndex = notes - 1 - noteIndex; // Convert to visual index

    // Use fixed cell size if scrollEnabled, otherwise responsive
    // Cell shifted down by 1.0 (instead of 0.5) so its center aligns
    // with the division line where notes visually render
    let noteHeight, top;
    if (scrollEnabled && cellSize && cellSize.minHeight) {
      noteHeight = cellSize.minHeight;
      top = noteHeight * 1.0 + visualNoteIndex * noteHeight;
    } else {
      noteHeight = matrixRect.height / (notes + 1);
      top = noteHeight * 1.0 + visualNoteIndex * noteHeight;
    }

    // Horizontal: pulse space position
    let left, width;

    if (scrollEnabled && cellSize && cellSize.minWidth) {
      // Fixed cell size for scroll mode
      if (fillSpaces) {
        width = cellSize.minWidth;
        left = hIndex * width;
      } else {
        width = cellSize.minWidth;
        left = hIndex * width;
      }
    } else {
      // Responsive cell size for non-scroll mode
      if (fillSpaces) {
        // Cells fill spaces BETWEEN pulse markers
        // Space 0 is between pulse 0 and pulse 1
        const spaceWidth = matrixRect.width / hCellCount;
        left = hIndex * spaceWidth;
        width = spaceWidth;
      } else {
        // Cells align WITH pulse markers
        const cellWidth = matrixRect.width / hCellCount;
        left = hIndex * cellWidth;
        width = cellWidth;
      }
    }

    return { left, top, width, height: noteHeight };
  }

  /**
   * Create and position all cells in the matrix
   */
  function createCells() {
    cellIndex.clear();
    const container = containers.matrix;

    // Create inner expandible container for scroll support
    let innerContainer = container;
    if (scrollEnabled) {
      innerContainer = document.createElement('div');
      innerContainer.className = 'matrix-inner';
      innerContainer.style.position = 'relative';

      // Calculate expanded size based on cellSize
      if (cellSize) {
        if (cellSize.minWidth) {
          const expandedWidth = hCellCount * cellSize.minWidth;
          innerContainer.style.minWidth = `${expandedWidth}px`;
          innerContainer.style.width = `${expandedWidth}px`;
        }
        if (cellSize.minHeight) {
          const expandedHeight = (notes + 1) * cellSize.minHeight;
          innerContainer.style.minHeight = `${expandedHeight}px`;
          innerContainer.style.height = `${expandedHeight}px`;
        }
      }

      container.appendChild(innerContainer);
      containers.matrixInner = innerContainer;
    }

    // Create cells for all note x pulse combinations
    for (let noteIndex = 0; noteIndex < notes; noteIndex++) {
      for (let hIndex = 0; hIndex < hCellCount; hIndex++) {
        // Compute bounds
        const bounds = computeCellBounds(noteIndex, hIndex);

        // Create cell element
        const cell = document.createElement('div');
        cell.className = cellClassName;
        cell.dataset.note = noteIndex;
        cell.dataset.pulse = hIndex;
        cell.dataset.vIndex = noteIndex;
        cell.dataset.hIndex = hIndex;

        // Position cell using absolute positioning
        cell.style.position = 'absolute';
        cell.style.left = `${bounds.left}px`;
        cell.style.top = `${bounds.top}px`;
        cell.style.width = `${bounds.width}px`;
        cell.style.height = `${bounds.height}px`;

        // Custom rendering
        if (cellRenderer) {
          cellRenderer(noteIndex, hIndex, cell);
        }

        // Click handler
        if (onCellClick) {
          cell.style.cursor = 'pointer';
          cell.addEventListener('click', () => {
            onCellClick(noteIndex, hIndex, cell);
          });
        }

        // Create N-P dot (real DOM element)
        const dot = document.createElement('div');
        dot.className = 'np-dot';
        dot.dataset.note = noteIndex;
        dot.dataset.pulse = hIndex;

        // Make dots clickable when interval lines are enabled
        // Check if showIntervals is enabled and cellLines is true
        const intervalLinesEnabled = intervalsConfig && intervalsConfig.cellLines;

        if (intervalLinesEnabled && onDotClick) {
          dot.classList.add('np-dot-clickable');
          dot.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent cell click from firing
            onDotClick(noteIndex, hIndex, dot);
          });
        }

        // Add dot to cell
        cell.appendChild(dot);

        // Append and track
        innerContainer.appendChild(cell);
        cells.push({
          element: cell,
          noteIndex,
          pulseIndex: hIndex,
          bounds
        });
        cellIndex.set(`${noteIndex}|${hIndex}`, cell);
      }
    }
  }

  /**
   * Update cell positions after resize
   */
  function updateCellPositions() {
    cells.forEach(({ element, noteIndex, pulseIndex }) => {
      const bounds = computeCellBounds(noteIndex, pulseIndex);
      element.style.left = `${bounds.left}px`;
      element.style.top = `${bounds.top}px`;
      element.style.width = `${bounds.width}px`;
      element.style.height = `${bounds.height}px`;
    });

    // Force reflow to ensure offsetLeft/offsetTop are updated
    // This is necessary before reading geometric properties in redrawIntervalPaths
    const firstCell = cells[0]?.element;
    if (firstCell) {
      void firstCell.offsetHeight;  // Reading without assignment = forced reflow
    }

    // Also update interval bars positions to stay synchronized
    updateIntervalBarsPositions();

    // Redraw interval path lines after cell positions are updated
    redrawIntervalPaths();

    // Reposiciona el playhead si està visible (les cel·les acaben de
    // canviar de mida amb el resize; sense això la línia es desalinea).
    repositionPlayhead();
  }

  /**
   * Update interval bars positions after resize
   * Keeps bars synchronized with cell columns/rows
   * Also updates timeline-line and pulse markers (always needed)
   */
  function updateIntervalBarsPositions() {
    const totalIntervals = pulses - 1;
    const timelineContainer = containers.timelineInner || containers.timeline;

    // ALWAYS update timeline-line and pulse markers (independent of interval config)
    if (timelineContainer) {
      // Update timeline-line width
      const timelineLine = timelineContainer.querySelector('.timeline-line');
      if (timelineLine) {
        let timelineWidth;

        if (scrollEnabled && cellSize && cellSize.minWidth) {
          timelineWidth = totalIntervals * cellSize.minWidth;
        } else {
          const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
          timelineWidth = matrixWidth;
        }

        timelineLine.style.width = `${timelineWidth}px`;
        timelineLine.style.right = 'auto';
      }

      // Update pulse markers (ALWAYS - independent of intervalsConfig)
      const pulseMarkers = timelineContainer.querySelectorAll('.pulse-marker');
      pulseMarkers.forEach(marker => {
        const i = parseInt(marker.dataset.pulseIndex);
        let markerLeft;

        if (scrollEnabled && cellSize && cellSize.minWidth) {
          markerLeft = i * cellSize.minWidth;
        } else {
          const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
          const cellWidth = matrixWidth / totalIntervals;
          markerLeft = i * cellWidth;
        }

        marker.style.left = `${markerLeft}px`;
      });
    }

    // Update horizontal interval bars and numbers (only if enabled)
    if (intervalsConfig.horizontal && timelineContainer) {
      // Update interval numbers
      const intervalNumbers = timelineContainer.querySelectorAll('.interval-number');
      intervalNumbers.forEach(num => {
        const i = parseInt(num.dataset.intervalIndex);
        let numLeft;

        if (scrollEnabled && cellSize && cellSize.minWidth) {
          numLeft = (i - 0.5) * cellSize.minWidth;
        } else {
          const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
          const cellWidth = matrixWidth / totalIntervals;
          numLeft = (i - 0.5) * cellWidth;
        }

        num.style.left = `${numLeft}px`;
      });

      // Update interval bars
      const horizontalBars = timelineContainer.querySelectorAll('.interval-bar.horizontal');

      horizontalBars.forEach(bar => {
        const i = parseInt(bar.dataset.intervalIndex);
        let barLeft, barWidth;

        if (scrollEnabled && cellSize && cellSize.minWidth) {
          // Scroll mode: use fixed cellSize from config
          barWidth = cellSize.minWidth;
          barLeft = (i - 1) * barWidth;
        } else {
          // Responsive mode: calculate from matrix container width
          const matrixWidth = containers.matrix ? getContainerRect(containers.matrix).width : 0;
          barWidth = matrixWidth / totalIntervals;
          barLeft = (i - 1) * barWidth;
        }

        bar.style.left = `${barLeft}px`;
        bar.style.width = `${barWidth}px`;
      });
    }

    // Update vertical bars (soundline) - only if enabled
    if (intervalsConfig.vertical) {
      const soundlineContainer = containers.soundlineInner || containers.soundline;
      if (soundlineContainer) {
        const verticalBars = soundlineContainer.querySelectorAll('.interval-bar.vertical');
        verticalBars.forEach(bar => {
          const i = parseInt(bar.dataset.intervalIndex);

          // Vertical bars already use percentage system which works correctly
          // No need to recalculate unless we switch to pixel system
          const startPct = ((i - 1 + 0.5) / (notes + 1)) * 100;
          const heightPct = 100 / (notes + 1);

          bar.style.top = `${startPct}%`;
          bar.style.height = `${heightPct}%`;
        });
      }
    }
  }

  /**
   * Setup scroll synchronization between matrix and axes
   * Uses inner containers when scrollEnabled (they have the scrollable content)
   */
  function setupScrollSync() {
    if (!scrollEnabled) return;

    // Use inner containers (scrollable) when they exist, fallback to wrappers
    const soundlineScroll = containers.soundline;  // Wrapper has overflow:auto when scrollEnabled
    const timelineScroll = containers.timeline;
    const matrixScroll = containers.matrix;

    if (!soundlineScroll || !matrixScroll) return;

    let isScrolling = false;

    // Sync scroll from matrix to axes
    matrixScroll.addEventListener('scroll', () => {
      if (isScrolling) return;
      isScrolling = true;

      // Sync vertical scroll to soundline
      soundlineScroll.scrollTop = matrixScroll.scrollTop;

      // Sync horizontal scroll to timeline
      if (timelineScroll) {
        timelineScroll.scrollLeft = matrixScroll.scrollLeft;
      }

      requestAnimationFrame(() => {
        isScrolling = false;
      });
    });

    // Sync scroll from soundline to matrix (vertical only)
    soundlineScroll.addEventListener('scroll', () => {
      if (isScrolling) return;
      isScrolling = true;

      matrixScroll.scrollTop = soundlineScroll.scrollTop;

      requestAnimationFrame(() => {
        isScrolling = false;
      });
    });

    // Sync scroll from timeline to matrix (horizontal only)
    if (timelineScroll) {
      timelineScroll.addEventListener('scroll', () => {
        if (isScrolling) return;
        isScrolling = true;

        matrixScroll.scrollLeft = timelineScroll.scrollLeft;

        requestAnimationFrame(() => {
          isScrolling = false;
        });
      });
    }
  }

  /**
   * Setup automatic resize handling
   */
  function setupResizeHandling() {
    if (!window.ResizeObserver) {
      // Fallback for browsers without ResizeObserver
      window.addEventListener('resize', updateCellPositions);
      return;
    }

    // Observe the correct container based on scroll mode
    const targetContainer = scrollEnabled && containers.matrixInner
      ? containers.matrixInner
      : containers.matrix;

    resizeObserver = new ResizeObserver(() => {
      // Debounce updates
      if (resizeTimeout) {
        clearTimeout(resizeTimeout);
      }

      resizeTimeout = setTimeout(() => {
        updateCellPositions();
      }, 100);
    });

    resizeObserver.observe(targetContainer);
  }

  /**
   * Render the complete grid
   */
  function render() {
    if (isRendered) {
      console.warn('Grid already rendered');
      return;
    }

    // Create DOM structure
    createGridStructure();

    // Render components
    renderSoundline();
    renderTimeline();
    createCells();

    // Setup scroll synchronization
    setupScrollSync();

    // Setup resize handling
    setupResizeHandling();

    isRendered = true;

    const scrollStatus = scrollEnabled ? ' (scroll enabled)' : '';
    console.log(`Musical grid rendered: ${notes} notes × ${hCellCount} cells = ${cells.length} cells${scrollStatus}`);
  }

  /**
   * Clear all active/highlight states
   */
  function clear() {
    cells.forEach(({ element }) => {
      element.classList.remove(activeClassName, highlightClassName);
    });
  }

  /**
   * Update grid (reposition cells)
   */
  function update() {
    if (!isRendered) return;
    updateCellPositions();
  }

  /**
   * Destroy grid and clean up
   */
  function destroy() {
    // Clean up resize observer
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    // Remove window resize listener if used as fallback
    window.removeEventListener('resize', updateCellPositions);

    // Remove grid container
    if (containers.grid && containers.grid.parentNode) {
      containers.grid.remove();
    }

    // Clear arrays
    cells.length = 0;
    cellIndex.clear();
    noteElements.length = 0;
    pulseElements.length = 0;

    isRendered = false;
  }

  /**
   * Get cell element at grid position
   */
  function getCellElement(noteIndex, pulseIndex) {
    return cellIndex.get(`${noteIndex}|${pulseIndex}`) || null;
  }

  /**
   * Highlight a cell temporarily
   */
  function highlight(noteIndex, pulseIndex, duration = 500) {
    const cell = getCellElement(noteIndex, pulseIndex);
    if (!cell) return;

    cell.classList.add(highlightClassName);

    if (duration > 0) {
      setTimeout(() => {
        cell.classList.remove(highlightClassName);
      }, duration);
    }
  }

  /**
   * Get MIDI note for a note index
   */
  function getMidiForNote(noteIndex) {
    return startMidi + noteIndex;
  }

  /**
   * Get note element (soundline label)
   */
  function getNoteElement(noteIndex) {
    const note = noteElements.find(n => n.index === noteIndex);
    return note ? note.element : null;
  }

  /**
   * Get pulse element (timeline marker)
   */
  function getPulseElement(pulseIndex) {
    const pulse = pulseElements.find(p => p.index === pulseIndex);
    return pulse ? pulse.element : null;
  }

  /**
   * Highlight an interval bar
   * @param {string} axis - 'horizontal' or 'vertical'
   * @param {number} index - Interval index (1-based: pulse 0 -> interval 1)
   * @param {number} durationMs - Duration in milliseconds (0 = permanent)
   */
  function highlightInterval(axis, index, durationMs = 0) {
    if (axis === 'horizontal' && intervalsConfig.horizontal) {
      const container = containers.timelineInner || containers.timeline;
      if (!container) return;

      const bar = container.querySelector(`.interval-bar.horizontal[data-interval-index="${index}"]`);
      if (bar) {
        bar.classList.add('active');
        if (durationMs > 0) {
          setTimeout(() => bar.classList.remove('active'), durationMs);
        }
      }
    } else if (axis === 'vertical' && intervalsConfig.vertical) {
      const container = containers.soundlineInner || containers.soundline;
      if (!container) return;

      const bar = container.querySelector(`.interval-bar.vertical[data-interval-index="${index}"]`);
      if (bar) {
        bar.classList.add('active');
        if (durationMs > 0) {
          setTimeout(() => bar.classList.remove('active'), durationMs);
        }
      }
    }
  }

  /**
   * Clear all interval highlights
   * @param {string} axis - 'horizontal', 'vertical', or 'both' (default: 'horizontal')
   */
  function clearIntervalHighlights(axis = 'horizontal') {
    if (axis === 'horizontal' || axis === 'both') {
      const container = containers.timelineInner || containers.timeline;
      if (container) {
        container.querySelectorAll('.interval-bar.horizontal.active').forEach(bar => {
          bar.classList.remove('active');
        });
        container.querySelectorAll('.pulse-marker.highlighted').forEach(el => {
          el.classList.remove('highlighted');
        });
      }
    }

    if (axis === 'vertical' || axis === 'both') {
      const container = containers.soundlineInner || containers.soundline;
      if (container) {
        container.querySelectorAll('.interval-bar.vertical.active').forEach(bar => {
          bar.classList.remove('active');
        });
      }
    }
  }

  /**
   * Helper for playback - automatically highlights the correct interval
   * @param {number} pulseIndex - Current pulse being played (0-based)
   * @param {number} durationMs - Duration of the pulse in milliseconds
   */
  function onPulseStep(pulseIndex, durationMs = 0) {
    // Clear previous highlights
    clearIntervalHighlights('horizontal');

    // Highlight pulse-marker in timeline
    const timelineContainer = containers.timeline || containers.timelineInner;
    if (timelineContainer) {
      timelineContainer.querySelectorAll('.pulse-marker.highlighted').forEach(el => el.classList.remove('highlighted'));
      const marker = timelineContainer.querySelector(`.pulse-marker[data-pulse-index="${pulseIndex}"]`);
      if (marker) marker.classList.add('highlighted');
    }

    // Highlight the interval after this pulse (pulse 0 -> interval 1)
    if (intervalsConfig.horizontal && pulseIndex < pulses - 1) {
      const intervalIndex = pulseIndex + 1;
      highlightInterval('horizontal', intervalIndex, durationMs);
    }
  }

  /**
   * Separates pairs into independent voices (no two notes in same pulse within a voice)
   * @param {Array} pairs - Array of {note, pulse} pairs
   * @returns {Array<Array>} - Array of voices, each voice is an array of pairs
   */
  function separateIntoVoices(pairs) {
    const voices = [];
    const sortedPairs = [...pairs].sort((a, b) => a.pulse - b.pulse);

    for (const pair of sortedPairs) {
      // Find a voice that doesn't have a note at this pulse
      let assignedVoice = voices.find(voice =>
        !voice.some(p => p.pulse === pair.pulse)
      );

      if (!assignedVoice) {
        // Create new voice
        assignedVoice = [];
        voices.push(assignedVoice);
      }

      assignedVoice.push(pair);
    }

    return voices;
  }

  /**
   * Draws interval path for a single voice (sequence of non-overlapping notes)
   * @param {Array} voicePairs - Array of {note, pulse} pairs in this voice
   * @param {Object} basePair - Base pair {note, pulse} for drawing first iS line (optional)
   */
  function drawVoicePath(voicePairs, basePair = null) {
    if (voicePairs.length < 1) return;

    // Sort by pulse
    const sorted = [...voicePairs].sort((a, b) => a.pulse - b.pulse);

    // Get or create the interval lines container (outside cell stacking context)
    const targetContainer = containers.matrixInner || containers.matrix;
    let linesContainer = targetContainer.querySelector('.interval-lines-container');
    if (!linesContainer) {
      linesContainer = document.createElement('div');
      linesContainer.className = 'interval-lines-container';
      targetContainer.appendChild(linesContainer);
      // Force reflow AFTER adding to DOM and BEFORE reading getBoundingClientRect()
      void linesContainer.offsetHeight;
    }

    // Draw FIRST iS line from base pair (0,0) to first note at left edge of grid
    const firstPair = sorted[0];
    // Only draw if first pair has valid temporal interval (pulse > basePair.pulse)
    const hasValidTemporalInterval = firstPair.pulse > (basePair?.pulse ?? 0);
    if (basePair && !firstPair.isRest && hasValidTemporalInterval) {
      const soundInterval = firstPair.note - basePair.note;

      if (soundInterval === 0) {
        // iS=0: Same note as base - draw short separator bar with label below
        const bounds = computeCellBounds(firstPair.note, 0);
        const divisionLine = bounds.top + bounds.height; // Division line = bottom edge of cell

        // Create short vertical separator line (centered on division line)
        const line = document.createElement('div');
        line.className = 'interval-line-vertical interval-line-first interval-line-zero';
        line.style.left = '0px';
        line.style.top = `${divisionLine - bounds.height / 2}px`;
        line.style.height = `${bounds.height}px`;
        linesContainer.appendChild(line);

        // Add "0" label centered BELOW the line
        const label = document.createElement('div');
        label.className = 'interval-label interval-label-first interval-label-zero';
        label.style.left = '0px';
        label.style.top = `${divisionLine + bounds.height / 2 + 5}px`; // Below the visual note
        label.style.transform = 'translateX(-50%)';
        label.textContent = '0';
        linesContainer.appendChild(label);
      } else {
        // Different note - draw full vertical line
        const minNote = Math.min(basePair.note, firstPair.note);
        const maxNote = Math.max(basePair.note, firstPair.note);

        // Position at left edge (space 0, but use left: 0 to align with grid border)
        const topBounds = computeCellBounds(maxNote, 0);
        const bottomBounds = computeCellBounds(minNote, 0);
        // Division lines are at bottom edge of each cell
        const topDivision = topBounds.top + topBounds.height;
        const bottomDivision = bottomBounds.top + bottomBounds.height;

        // Create first vertical line at left edge (between division lines)
        const firstLine = document.createElement('div');
        firstLine.className = 'interval-line-vertical interval-line-first';
        firstLine.style.left = '0px'; // Align with left edge of grid
        firstLine.style.top = `${topDivision}px`;
        firstLine.style.height = `${bottomDivision - topDivision}px`;
        linesContainer.appendChild(firstLine);

        // Add first iS label (positioned to the RIGHT to avoid overlapping soundline)
        const middleNote = Math.floor((minNote + maxNote) / 2);
        const middleBounds = computeCellBounds(middleNote, 0);
        const firstLabel = document.createElement('div');
        firstLabel.className = 'interval-label interval-label-first';
        firstLabel.style.left = '10px'; // Position to the RIGHT of the first line
        firstLabel.style.top = `${middleBounds.top + middleBounds.height}px`; // At division line
        firstLabel.style.transform = 'translateY(-50%)';
        firstLabel.textContent = soundInterval > 0 ? `+${soundInterval}` : `${soundInterval}`;
        linesContainer.appendChild(firstLabel);
      }
    }

    // Track the last playable (non-silence) note for connecting after silences
    // Initialize with basePair note so first note connects properly
    let lastPlayableNote = basePair ? basePair.note : null;
    let lastPlayableIndex = -1;

    // Draw vertical paths between consecutive notes in this voice
    // Horizontal paths removed - iT bars in timeline show duration instead
    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];

      // Track playable notes
      if (!current.isRest) {
        // If we have a previous playable note, draw vertical line
        // Only draw if current has valid temporal interval (>0)
        const hasValidTemporalInterval = current.temporalInterval && current.temporalInterval > 0;
        if (lastPlayableNote !== null && hasValidTemporalInterval) {
          // Calculate the space where the vertical line should be drawn
          // The vertical line connects at the START of current note
          // With new semantics: pulse = START position, so line is drawn AT pulse
          const currentStartSpace = current.pulse;

          // Calculate the sound interval for the label
          const soundInterval = current.note - lastPlayableNote;

          if (soundInterval === 0) {
            // iS=0: Same note - draw short separator bar with label below
            const bounds = computeCellBounds(current.note, currentStartSpace);
            const divisionLine = bounds.top + bounds.height; // Division line = bottom edge of cell

            // Create short vertical separator line (centered on division line)
            const line = document.createElement('div');
            line.className = 'interval-line-vertical interval-line-zero';
            line.style.left = `${bounds.left}px`;
            line.style.top = `${divisionLine - bounds.height / 2}px`;
            line.style.height = `${bounds.height}px`;
            linesContainer.appendChild(line);

            // Add "0" label centered BELOW the visual note
            const label = document.createElement('div');
            label.className = 'interval-label interval-label-zero';
            label.style.left = `${bounds.left}px`;
            label.style.top = `${divisionLine + bounds.height / 2 + 5}px`;
            label.style.transform = 'translateX(-50%)';
            label.textContent = '0';
            linesContainer.appendChild(label);
          } else {
            // Draw vertical path from last playable note to current note
            const minNote = Math.min(lastPlayableNote, current.note);
            const maxNote = Math.max(lastPlayableNote, current.note);

            // Use computeCellBounds() for positioning
            const topBounds = computeCellBounds(maxNote, currentStartSpace);
            const bottomBounds = computeCellBounds(minNote, currentStartSpace);
            // Division lines are at bottom edge of each cell
            const topDivision = topBounds.top + topBounds.height;
            const bottomDivision = bottomBounds.top + bottomBounds.height;

            // Create vertical line element (between division lines)
            const line = document.createElement('div');
            line.className = 'interval-line-vertical';
            line.style.left = `${topBounds.left}px`;
            line.style.top = `${topDivision}px`;
            line.style.height = `${bottomDivision - topDivision}px`;
            linesContainer.appendChild(line);

            // Add interval label (iS value) to the middle of the vertical line
            const middleNote = Math.floor((minNote + maxNote) / 2);
            const middleBounds = computeCellBounds(middleNote, currentStartSpace);
            const label = document.createElement('div');
            label.className = 'interval-label';
            // Position label based on sign: positive = right (+10px), negative = left (-45px)
            if (soundInterval > 0) {
              label.style.left = `${middleBounds.left + 10}px`;
            } else {
              label.style.left = `${middleBounds.left - 45}px`;
            }
            label.style.top = `${middleBounds.top + middleBounds.height}px`; // At division line
            label.style.transform = 'translateY(-50%)';
            // Format with sign
            label.textContent = soundInterval > 0 ? `+${soundInterval}` : `${soundInterval}`;
            linesContainer.appendChild(label);
          }
        }

        lastPlayableNote = current.note;
        lastPlayableIndex = i;
      }
      // If current is a silence, we don't update lastPlayableNote
      // so the next playable note will connect to the last non-silence note
    }
  }

  /**
   * Highlights cell borders to show the path between consecutive N-P pairs
   * Illuminates bottom borders horizontally and left borders vertically
   * @param {Array} pairs - Array of {note, pulse} pairs
   * @param {boolean} polyphonic - If true, separate into independent voices
   * @param {Object} basePair - Base pair {note, pulse} for drawing first iS line (optional)
   */
  function highlightIntervalPath(pairs, polyphonic = false, basePair = null) {
    if (!intervalsConfig.cellLines || !pairs || pairs.length < 1) {
      // Clear stored data if no valid pairs
      currentIntervalPairs = null;
      currentIntervalPolyphonic = false;
      currentIntervalBasePair = null;
      return;
    }

    // Store pairs for redrawing on resize
    currentIntervalPairs = pairs;
    currentIntervalPolyphonic = polyphonic;
    currentIntervalBasePair = basePair;

    // Clear any existing paths
    clearIntervalPaths();

    if (polyphonic) {
      // Separate into independent voices and draw each voice separately
      const voices = separateIntoVoices(pairs);
      // Only first voice gets the basePair for first iS line
      voices.forEach((voice, index) => drawVoicePath(voice, index === 0 ? basePair : null));
    } else {
      // Monophonic: draw single path through all notes
      const sortedPairs = [...pairs].sort((a, b) => a.pulse - b.pulse);
      drawVoicePath(sortedPairs, basePair);
    }
  }

  /**
   * Redraw interval paths after resize (uses stored pairs)
   */
  function redrawIntervalPaths() {
    if (!currentIntervalPairs || currentIntervalPairs.length < 1) {
      return;
    }

    // Remove existing container completely to force fresh getBoundingClientRect()
    // Just clearing innerHTML keeps the same DOM node with stale coordinates
    const targetContainer = containers.matrixInner || containers.matrix;
    const oldLinesContainer = targetContainer?.querySelector('.interval-lines-container');
    if (oldLinesContainer) {
      oldLinesContainer.remove();
    }

    // Redraw paths (drawVoicePath will create a new container with fresh coordinates)
    if (currentIntervalPolyphonic) {
      const voices = separateIntoVoices(currentIntervalPairs);
      // Only first voice gets the basePair for first iS line
      voices.forEach((voice, index) => drawVoicePath(voice, index === 0 ? currentIntervalBasePair : null));
    } else {
      const sortedPairs = [...currentIntervalPairs].sort((a, b) => a.pulse - b.pulse);
      drawVoicePath(sortedPairs, currentIntervalBasePair);
    }
  }

  /**
   * Clears all interval path highlights from cells
   */
  function clearIntervalPaths() {
    cells.forEach(({ element }) => {
      if (element && element.classList) {
        element.classList.remove('interval-path-horizontal', 'interval-path-vertical', 'interval-path-corner');
      }
    });

    // Clear interval lines and labels from the external container
    const targetContainer = containers.matrixInner || containers.matrix;
    const linesContainer = targetContainer?.querySelector('.interval-lines-container');
    if (linesContainer) {
      linesContainer.innerHTML = '';
    }
  }

  /**
   * Update N-P dot clickability based on interval lines state
   * @param {boolean} enabled - Whether interval lines are enabled
   */
  function updateDotClickability(enabled) {
    cells.forEach(({ element, noteIndex, pulseIndex }) => {
      const dot = element.querySelector('.np-dot');
      if (!dot) return;

      // Remove existing listeners to avoid duplicates
      const newDot = dot.cloneNode(true);
      dot.parentNode.replaceChild(newDot, dot);

      if (enabled && onDotClick) {
        newDot.classList.add('np-dot-clickable');
        newDot.addEventListener('click', (e) => {
          e.stopPropagation();
          onDotClick(noteIndex, pulseIndex, newDot);
        });
      } else {
        newDot.classList.remove('np-dot-clickable');
      }
    });
  }

  // ============================================
  // PLAYHEAD (vertical line that follows playback)
  // ============================================
  //
  // Patró equivalent al `plano-playhead` de plano-modular: línia vertical
  // dins el matrix container que es posiciona via DOM (`cell.offsetLeft`).
  // No depèn de cap càlcul intern de cellWidth — les cel·les ja viuen
  // amb posicions absolutes en px que s'actualitzen via
  // `updateCellPositions` quan canvia el viewport, així que llegir
  // `cell.offsetLeft` sempre reflecteix la posició real i el playhead
  // queda alineat automàticament després d'un resize.

  /** Crea (si cal) i retorna l'element del playhead, dins matrixInner o matrix. */
  function ensurePlayheadElement() {
    if (playheadElement) return playheadElement;
    const container = containers.matrixInner || containers.matrix;
    if (!container) return null;
    const existing = container.querySelector('.musical-playhead');
    if (existing) {
      playheadElement = existing;
      return playheadElement;
    }
    playheadElement = document.createElement('div');
    playheadElement.className = 'musical-playhead musical-playhead--hidden';
    container.appendChild(playheadElement);
    return playheadElement;
  }

  /** Aplica el `left` corresponent a `pulseIndex`. La línia s'enganxa
   *  a l'esquerra de la cel·la (alineada amb el pulse-marker). */
  function applyPlayheadPosition(pulseIndex) {
    if (pulseIndex < 0 || pulseIndex >= hCellCount) return;
    const cell = getCellElement(0, pulseIndex);
    if (!cell) return;
    const playhead = ensurePlayheadElement();
    if (!playhead) return;
    playhead.style.left = `${cell.offsetLeft}px`;
  }

  /**
   * Posiciona el playhead a `pulseIndex` i el fa visible.
   * @param {number} pulseIndex
   */
  function updatePlayhead(pulseIndex) {
    playheadPulse = pulseIndex;
    playheadVisible = true;
    const playhead = ensurePlayheadElement();
    if (!playhead) return;
    applyPlayheadPosition(pulseIndex);
    playhead.classList.remove('musical-playhead--hidden');
  }

  /** Amaga el playhead (manté l'última posició cachejada per a reuse). */
  function hidePlayhead() {
    playheadVisible = false;
    if (playheadElement) {
      playheadElement.classList.add('musical-playhead--hidden');
    }
  }

  /** Reaplicar la posició actual (per usar dins `updateCellPositions` al resize). */
  function repositionPlayhead() {
    if (!playheadVisible || playheadPulse < 0) return;
    applyPlayheadPosition(playheadPulse);
  }

  function isPlayheadVisible() { return playheadVisible; }
  function getPlayheadPulse() { return playheadPulse; }

  // Auto-render on creation
  render();

  // Public API
  return {
    // Core methods
    render,
    clear,
    update,
    destroy,

    // Cell access
    getCellElement,
    highlight,

    // Playhead API (vertical line during playback)
    updatePlayhead,
    hidePlayhead,
    isPlayheadVisible,
    getPlayheadPulse,

    // Axis access
    getNoteElement,
    getPulseElement,
    getMidiForNote,

    // Interval highlighting (native support)
    highlightInterval,
    clearIntervalHighlights,
    onPulseStep,

    // Interval path borders (for N-P pairs)
    highlightIntervalPath,
    clearIntervalPaths,

    // N-P dot management
    updateDotClickability,

    // Container access (for composing with interval bars)
    getContainer(selector) {
      if (!containers.grid) return null;
      return containers.grid.querySelector(selector);
    },
    getTimelineContainer() {
      return containers.timelineInner || containers.timeline;
    },
    getSoundlineContainer() {
      return containers.soundlineInner || containers.soundline;
    },
    getMatrixContainer() {
      return containers.matrixInner || containers.matrix;
    },

    // Container access (if needed for advanced use)
    containers,

    /**
     * Enable/disable cells based on note indices (for scale-based apps)
     * @param {number[]} enabledNotes - Array of note indices (0-11) that should be enabled
     */
    setEnabledNotes(enabledNotes) {
      const enabledSet = new Set(enabledNotes);
      cells.forEach(({ element, noteIndex }) => {
        const isEnabled = enabledSet.has(noteIndex);
        element.classList.toggle('disabled', !isEnabled);
        element.style.pointerEvents = isEnabled ? 'auto' : 'none';
      });
    },

    /**
     * Update soundline labels with custom formatter
     * @param {number[]} visibleNotes - Array of note indices that are visible (scale notes)
     * @param {Function} labelFormatter - (noteIndex) => string - Custom label formatter
     */
    updateSoundlineLabels(visibleNotes, labelFormatter) {
      const visibleSet = new Set(visibleNotes);
      const soundlineContainer = containers.soundlineInner || containers.soundline;
      if (!soundlineContainer) return;

      // Update note labels
      noteElements.forEach(({ index, element }) => {
        const isVisible = visibleSet.has(index);
        if (labelFormatter) {
          element.textContent = labelFormatter(index);
        }
        // Add/remove class for styling (line vs dot)
        element.classList.toggle('scale-note', isVisible);
        element.classList.toggle('chromatic-note', !isVisible);
      });

      // Les files fora de l'escala («·») no porten nom
      drawNoteNames((index) => visibleSet.has(index));
    },

    // Getters
    get isRendered() { return isRendered; },
    get cellCount() { return cells.length; },
    get noteCount() { return notes; },
    get pulseCount() { return pulses; },
    get cells() { return [...cells]; }, // Return copy
    get intervalsConfig() { return intervalsConfig; } // Expose for runtime updates
  };
}
