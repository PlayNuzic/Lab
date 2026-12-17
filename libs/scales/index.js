/**
 * Scales Module - Mother Scales and Rotations
 *
 * Sistema de escalas madre con sus rotaciones/modos.
 * Importado de Indexlab para Apps 21+
 */

// ============================================================================
// MOTHER SCALES DATA
// ============================================================================

export const motherScalesData = {
  CROM: { name: 'Cromática', ee: Array(12).fill(1), rotNames: ['Único'] },
  DIAT: { name: 'Diatónica', ee: [2,2,1,2,2,2,1], rotNames: ['Mayor','Dórica','Frigia','Lidia','Mixolidia','Eolia','Locria'] },
  ACUS: { name: 'Acústica', ee: [2,2,2,1,2,1,2], rotNames: ['Acústica','Mixol b6','Semidim','Alterada','Menor Mel.','Dórica b2','Lidia Aum'] },
  ARMme: { name: 'Armónica Menor', ee: [2,1,2,2,1,3,1], rotNames: ['Arm Menor','Locria Nat','Mayor Aum','Lidia Dim','Frigia Dom','Aeo Arm','Ultralocr'] },
  ARMma: { name: 'Armónica Mayor', ee: [2,2,1,2,1,3,1], rotNames: ['Arm Mayor','Dórica b5','Frigia b4','Lidia b3','Mixo b9','Lidia #2','Locria bb7'] },
  PENT: { name: 'Pentatónica', ee: [2,2,3,2,3], rotNames: ['Mayor','Menor'] },
  OCT: { name: 'Octatónica', ee: [1,2,1,2,1,2,1,2], rotNames: ['Modo 1','Modo 2'] },
  HEX: { name: 'Hexatónica', ee: [1,3,1,3,1,3], rotNames: ['Aumentada','Inversa'] },
  TON: { name: 'Tonos', ee: [2,2,2,2,2,2], rotNames: ['Único'] }
};

// ============================================================================
// ACCIDENTALS
// ============================================================================

export const SHARP = '#';
export const FLAT = 'b';
export const DOUBLE_SHARP = '\uD834\uDD2A';
export const DOUBLE_FLAT = '\uD834\uDD2B';
export const BECUADRO = '\u266E';
export const NATURAL = BECUADRO;

// ============================================================================
// SCALE SEMITONES
// ============================================================================

/**
 * Converts a mother scale's EE (interval structure) to semitone positions
 * @param {string} id - Scale ID (e.g., 'DIAT', 'ACUS')
 * @returns {number[]} Array of semitone positions from root
 */
export function scaleSemis(id) {
  if (!scaleSemis.cache) scaleSemis.cache = new Map();
  if (scaleSemis.cache.has(id)) return scaleSemis.cache.get(id);

  let acc = 0;
  const arr = [0];
  motherScalesData[id].ee.forEach(v => {
    acc += v;
    arr.push(acc % 12);
  });
  arr.pop();

  scaleSemis.cache.set(id, arr);
  return arr;
}

// ============================================================================
// KEY SIGNATURES
// ============================================================================

export const scaleKeySignatures = {
  // Pentatònica: subconjunt de diatònica, mateixos accidentals
  PENT: [
    [],                              // C: cap
    ['Bb','Eb'],                     // Db: 2 bemolls
    ['F#','C#'],                     // D: 2 sostinguts
    ['Bb','Eb','Ab'],                // Eb: 3 bemolls
    ['F#','C#','G#','D#'],           // E: 4 sostinguts
    ['Bb'],                          // F: 1 bemoll
    ['F#','C#','G#','D#','A#'],      // F#/Gb: 5 sostinguts
    ['F#'],                          // G: 1 sostingut
    ['Bb','Eb','Ab','Db'],           // Ab: 4 bemolls
    ['F#','C#','G#'],                // A: 3 sostinguts
    ['Bb','Eb'],                     // Bb: 2 bemolls
    ['F#','C#','G#','D#','A#']       // B: 5 sostinguts
  ],
  DIAT: [
    [],
    ['Bb','Eb','Ab','Db','Gb'],
    ['F#','C#'],
    ['Bb','Eb','Ab'],
    ['F#','C#','G#','D#'],
    ['Bb'],
    ['F#','C#','G#','D#','A#','E#'],
    ['F#'],
    ['Bb','Eb','Ab','Db'],
    ['F#','C#','G#'],
    ['Bb','Eb'],
    ['F#','C#','G#','D#','A#']
  ],
  ACUS: [
    ['F#','Bb'],
    ['Bb','Eb','Ab','Db','G' + BECUADRO,'Cb'],
    ['F#','C' + BECUADRO,'G#'],
    ['Bb','Eb','A' + BECUADRO,'Db'],
    ['F#','C#','G#','D' + BECUADRO,'A#'],
    ['B' + BECUADRO,'Eb'],
    ['Bb','Eb','Ab','Db','Gb','C' + BECUADRO,'Fb'],
    ['F' + BECUADRO,'C#'],
    ['Bb','Eb','Ab','D' + BECUADRO,'Gb'],
    ['F#','C#','G' + BECUADRO,'D#'],
    ['Bb','E' + BECUADRO,'Ab'],
    ['F#','C#','G#','D#','A' + BECUADRO,'E#']
  ],
  ARMme: [
    ['B'+BECUADRO,'Eb','Ab'],
    ['F#','C#','G#','D#','A'+BECUADRO,'E'+BECUADRO,'B#'],
    ['F'+BECUADRO,'C#','Bb'],
    ['Bb','Eb','Ab','D'+BECUADRO,'Gb','Cb'],
    ['F#','C'+BECUADRO,'G'+BECUADRO,'D#'],
    ['Bb','E'+BECUADRO,'Ab','Db'],
    ['F#','C#','G#','D'+BECUADRO,'A'+BECUADRO,'E#'],
    ['F#','Bb','Eb'],
    ['Bb','Eb','Ab','Db','G'+BECUADRO,'Cb','Fb'],
    ['F'+BECUADRO,'C'+BECUADRO,'G#'],
    ['Bb','Eb','A'+BECUADRO,'Db','Gb'],
    ['F#','C#','G'+BECUADRO,'D'+BECUADRO,'A#']
  ],
  ARMma: [
    ['B'+BECUADRO,'E'+BECUADRO,'Ab'],
    ['F#','C#','G#','D#','A'+BECUADRO,'E#','B#'],
    ['F#','C#','Bb'],
    ['Bb','Eb','Ab','D'+BECUADRO,'G'+BECUADRO,'Cb'],
    ['F#','C'+BECUADRO,'G#','D#'],
    ['Bb','E'+BECUADRO,'A'+BECUADRO,'Db'],
    ['F#','C#','G#','D'+BECUADRO,'A#','E#'],
    ['F#','B'+BECUADRO,'Eb'],
    ['Bb','Eb','Ab','Db','G'+BECUADRO,'C'+BECUADRO,'Fb'],
    ['F'+BECUADRO,'C#','G#'],
    ['Bb','Eb','A'+BECUADRO,'D'+BECUADRO,'Gb'],
    ['F#','C#','G'+BECUADRO,'D#','A#']
  ]
};

/**
 * Gets key signature accidentals for a scale and root
 * @param {string} scaleId - Scale ID
 * @param {number} root - Root note (0-11)
 * @returns {string[]} Array of accidentals
 */
export function getKeySignature(scaleId, root) {
  const table = scaleKeySignatures[scaleId];
  if (!table) return [];
  const idx = ((root % 12) + 12) % 12;
  return table[idx] || [];
}

// ============================================================================
// NOTE SPELLING
// ============================================================================

// Single reference array for diatonic letter cycle
const NOTE_CYCLE = ['c','d','e','f','g','a','b'];

export const letterToPc = { c:0, d:2, e:4, f:5, g:7, a:9, b:11 };

export function midiToLetterPart(midi, letter){
  const pc = ((midi % 12) + 12) % 12;
  let base = letterToPc[letter];
  let diff = (pc - base + 12) % 12;
  if(diff > 6) diff -= 12;
  if(diff === 2){
    letter = NOTE_CYCLE[(NOTE_CYCLE.indexOf(letter)+1)%7];
    base = letterToPc[letter];
    diff = (pc - base + 12) % 12;
    if(diff > 6) diff -= 12;
  }else if(diff === -2){
    letter = NOTE_CYCLE[(NOTE_CYCLE.indexOf(letter)+6)%7];
    base = letterToPc[letter];
    diff = (pc - base + 12) % 12;
    if(diff > 6) diff -= 12;
  }
  let acc = '';
  if(diff === -1) acc = 'b';
  else if(diff === 1) acc = '#';
  const octave = Math.floor((midi - diff) / 12) - 1;
  return { key:`${letter}/${octave}`, accidental: acc, pc, letter };
}

export function midiToChromaticPart(midi, prev, prefer, forced){
  const sharpLetters = ['c','c','d','d','e','f','f','g','g','a','a','b'];
  const flatLetters  = ['c','d','d','e','e','f','g','g','a','a','b','b'];
  const sharps = ['', '#', '', '#', '', '', '#', '', '#', '', '#', ''];
  const flats  = ['', 'b', '', 'b', '', '', 'b', '', 'b', '', 'b', ''];
  const pc = ((midi % 12) + 12) % 12;

  let cand = prefer === '#'
    ? { letter: sharpLetters[pc], accidental: sharps[pc] }
    : { letter: flatLetters[pc], accidental: flats[pc] };

  if(forced === '#') cand = { letter: sharpLetters[pc], accidental: sharps[pc] };
  else if(forced === 'b') cand = { letter: flatLetters[pc], accidental: flats[pc] };
  else if(forced === 'n') cand = midiToLetterPart(midi, cand.letter);

  if(prev){
    const delta = (pc - prev.pc + 12) % 12;
    const diff = delta <= 6 ? delta : 12 - delta;
    const stepDir = delta <= 6 ? 1 : -1;
    const prevIdx = NOTE_CYCLE.indexOf(prev.letter);
    if(!prefer && diff === 1){
      const target = stepDir === 1 ? prev.letter : NOTE_CYCLE[(prevIdx + 6) % 7];
      cand = midiToLetterPart(midi, target);
    }else if(diff === 1 || diff === 2){
      const candIdx = NOTE_CYCLE.indexOf(cand.letter);
      let ldiff = candIdx - prevIdx;
      if(ldiff > 3) ldiff -= 7;
      if(ldiff < -3) ldiff += 7;
      if(ldiff !== 0 && ldiff !== stepDir){
        const target = NOTE_CYCLE[(prevIdx + stepDir + 7) % 7];
        cand = midiToLetterPart(midi, target);
      }
    }
  }

  let acc = cand.accidental;
  if(prev && prev.letter === cand.letter && prev.accidental && acc === ''){
    acc = '\u266E';
  }
  if(forced === 'n') acc = '\u266E';

  const base = letterToPc[cand.letter];
  let diff = (pc - base + 12) % 12;
  if(diff > 6) diff -= 12;
  const octave = Math.floor((midi - diff) / 12) - 1;

  return { key: `${cand.letter}/${octave}`, accidental: acc, pc, letter: cand.letter };
}

export function midiSequenceToChromaticParts(midis, prefMap = null){
  function build(pref){
    const out = [];
    midis.forEach((m,i)=>{
      const forced = prefMap ? prefMap[((m % 12)+12)%12] : null;
      const prev = out[i-1];
      out.push(midiToChromaticPart(m, prev, pref, forced));
    });
    return out;
  }

  const diffs = [];
  for(let i=1;i<midis.length;i++){
    const d = midis[i] - midis[i-1];
    if(d !== 0) diffs.push(d);
  }
  const allUpChrom = midis.length > 2 && diffs.length === midis.length -1 && diffs.every(d => d === 1);
  const allDownChrom = midis.length > 2 && diffs.length === midis.length -1 && diffs.every(d => d === -1);
  let prefer = null;
  let directPref = false;
  if(allUpChrom){ prefer = '#'; directPref = true; }
  else if(allDownChrom){ prefer = 'b'; directPref = true; }

  const initial = build(prefer);
  if(!prefer){
    for(const p of initial){
      if(p.accidental && p.accidental !== '\u266E'){
        if(p.accidental.includes('b')) prefer = 'b';
        else if(p.accidental.includes('#')) prefer = '#';
        if(prefer) break;
      }
    }
  }

  let full = initial;
  if(prefer && !directPref){
    const prefSeq = build(prefer);
    const altSeq = build(prefer === '#' ? 'b' : '#');
    const leaps = seq => seq.slice(1).reduce((acc,curr,i)=>{
      const prev = seq[i];
      const ldiff = Math.abs(NOTE_CYCLE.indexOf(curr.letter) - NOTE_CYCLE.indexOf(prev.letter));
      const sdiff = Math.abs(curr.pc - prev.pc) % 12;
      if(ldiff > 1 && (sdiff === 1 || sdiff === 2)) return acc+1;
      return acc;
    },0);
    const prefLeaps = leaps(prefSeq);
    const altLeaps = leaps(altSeq);
    full = prefLeaps <= altLeaps ? prefSeq : altSeq;
    prefer = prefLeaps <= altLeaps ? prefer : (prefer === '#' ? 'b' : '#');
  }

  for(let i=0;i<full.length-1;i++){
    const curr = full[i];
    const next = full[i+1];
    const forcedNext = prefMap ? prefMap[((midis[i+1] % 12)+12)%12] : null;
    if(!directPref && curr.letter === next.letter && !forcedNext){
      const alt = midiToChromaticPart(midis[i+1], curr, prefer === 'b' ? '#' : 'b', null);
      if(alt.letter !== curr.letter){
        full[i+1] = alt;
      }else if(curr.accidental && next.accidental === ''){
        full[i+1] = { ...next, accidental: '\u266E' };
      }
    }
  }

  if(midis.length === 2 && Math.abs(midis[1] - midis[0]) === 12){
    const acc1 = full[0].accidental || '';
    const acc2 = full[1].accidental || '';
    const mixSharpFlat = (acc1.includes('#') && acc2.includes('b')) ||
                         (acc1.includes('b') && acc2.includes('#'));
    if(mixSharpFlat){
      const orient = acc1.includes('#') || acc2.includes('#') ? '#' : 'b';
      full = build(orient);
    }
  }

  // Consistència del tònic en escales cícliques: si la primera i l'última
  // nota són el mateix pitch class (la seqüència torna al grau 0 a
  // l'octava), el final ha de tenir la mateixa grafia que el principi.
  // Sense això, una whole-tone com C D E F# G# A# C5 acaba sortint com
  // ...A# B# perquè el caminant de lletres avança +1 a cada pas sense
  // veure mai el tònic. Només s'aplica quan no hi ha forced-spelling per
  // armadura (prefMap buit): si l'usuari ha imposat una grafia concreta
  // al pc del tònic, ja és consistent per construcció.
  const hasForced = prefMap && Object.keys(prefMap).length > 0;
  if(full.length >= 3 && !hasForced){
    const first = full[0];
    const last = full[full.length - 1];
    if(first.pc === last.pc && first.letter !== last.letter){
      const m = midis[midis.length - 1];
      const base = letterToPc[first.letter];
      let diff = (first.pc - base + 12) % 12;
      if(diff > 6) diff -= 12;
      const octave = Math.floor((m - diff) / 12) - 1;
      full[full.length - 1] = {
        key: `${first.letter}/${octave}`,
        accidental: first.accidental,
        pc: first.pc,
        letter: first.letter
      };
    }
  }

  return full.map(({key, accidental}) => ({key, accidental}));
}

// Tòniques que porten sostinguts quan l'armadura no ho decideix: Re, Mi, Fa♯, Sol, La, Si.
const SHARP_TONICS = [2, 4, 6, 7, 9, 11];

/**
 * Com s'escriu cada nota amb una escala: la regla de la Nova App
 * (ARQUITECTURA §12, D-0105, D-0110 i D-0111), la mateixa que segueix el pentagrama.
 * - Les notes de l'escala, com diu l'armadura. Les escales sense armadura (CROM,
 *   OCT, HEX, TON), nota a nota, pujant.
 * - Les notes de fora: amb Do, bemolls; si no, el signe que més surt a l'escala i,
 *   en cas d'empat, el de la tònica.
 * @param {string} scaleId - Escala mare
 * @param {number} root - Tònica de l'escala mare (0-11), no la del mode
 * @returns {Array<{letter: string, sign: string}>} Per nota (0-11): 'c'…'b', i '#', 'b' o ''
 */
export function getNoteSpelling(scaleId, root) {
  const tonic = ((root % 12) + 12) % 12;
  const spelling = [];
  const write = (pc, letter, sign) => { spelling[pc % 12] ??= { letter, sign }; };

  if (isSymmetricScale(scaleId)) {
    const midis = [...scaleSemis(scaleId), 12].map((semi) => 60 + tonic + semi);
    midiSequenceToChromaticParts(midis).forEach(({ key, accidental }, i) => {
      write(midis[i], key[0], accidental.replace(BECUADRO, ''));
    });
  } else {
    const signature = getKeySignature(scaleId, tonic);
    NOTE_CYCLE.forEach((letter) => {
      const entry = signature.find((item) => item[0].toLowerCase() === letter) || letter;
      const sign = entry.slice(1).replace(BECUADRO, '');
      write(letterToPc[letter] + { '': 0, '#': 1, b: 11 }[sign], letter, sign);
    });
  }

  const count = (wanted) => spelling.filter(({ sign }) => sign === wanted).length;
  const sharps = count('#');
  const flats = count('b');
  const sharpOutside = tonic !== 0
    && (sharps === flats ? SHARP_TONICS.includes(tonic) : sharps > flats);
  for (let pc = 0; pc < 12; pc++) {
    const { letter, accidental } = midiToChromaticPart(pc, null, sharpOutside ? '#' : 'b');
    write(pc, letter, accidental);
  }
  return spelling;
}

// ============================================================================
// INTERVAL COLORS - Nuzic Palette
// ============================================================================

export const intervalCategory = {
  resonant: { color: '#7CD6B3', label: 'Resonante' },   // Verde (V)
  consonant: { color: '#7BB4CD', label: 'Consonante' }, // Azul (Lg)
  dissonant: { color: '#F28AAD', label: 'Disonante' },  // Rosa/Rojo (T)
  neutral: { color: '#FFBB33', label: 'Neutro' }        // Amarillo (selection)
};

export const intervalColorBySemitone = {
  0: intervalCategory.resonant.color,   // Unísono - Verde
  1: intervalCategory.dissonant.color,  // 2m - Rosa
  2: '#E8A090',                          // 2M - Rosa claro
  3: '#9AC8D8',                          // 3m - Azul claro
  4: intervalCategory.consonant.color,  // 3M - Azul
  5: '#8DDBC5',                          // 4J - Verde claro
  6: intervalCategory.neutral.color,    // Tritono - Amarillo
  7: '#8DDBC5',                          // 5J - Verde claro
  8: intervalCategory.consonant.color,  // 6m - Azul
  9: '#9AC8D8',                          // 6M - Azul claro
  10: '#E8A090',                         // 7m - Rosa claro
  11: intervalCategory.dissonant.color  // 7M - Rosa
};

export const intervalTypeBySemitone = {
  0: 'resonant', 1: 'dissonant', 2: 'dissonant',
  3: 'consonant', 4: 'consonant',
  5: 'resonant', 6: 'neutral',
  7: 'resonant', 8: 'consonant', 9: 'consonant',
  10: 'dissonant', 11: 'dissonant'
};

/**
 * Gets interval category for a given interval
 * @param {number} interval - Interval in semitones
 * @param {number} len - Scale length (default 12)
 * @returns {string} Category: 'resonant', 'consonant', 'dissonant', or 'neutral'
 */
export function intervalCategoryFor(interval, len = 12) {
  interval = ((interval % len) + len) % len;
  if (len === 12) return intervalTypeBySemitone[interval];
  if (interval === 0) return 'resonant';
  if (len % 2 === 0 && interval === len / 2) return 'neutral';
  if (interval === 1 || interval === len - 1) return 'dissonant';
  if (interval === 2 || interval === len - 2) return 'consonant';
  return 'resonant';
}

/**
 * Gets color for an interval
 * @param {number} interval - Interval in semitones
 * @param {number} len - Scale length (default 12)
 * @returns {string} Hex color string
 */
export function intervalColor(interval, len = 12) {
  interval = ((interval % len) + len) % len;
  if (len === 12) {
    return intervalColorBySemitone[interval];
  }
  // For non-12 scales, return category color
  const cat = intervalCategoryFor(interval, len);
  return intervalCategory[cat].color;
}

// ============================================================================
// SCALE CALCULATIONS
// ============================================================================

/**
 * Converts a degree to semitone value
 * @param {Object} scale - Scale state { id, rot, root }
 * @param {number} d - Degree
 * @returns {number} Semitone value (0-11)
 */
export function degToSemi(scale, d) {
  const sems = scaleSemis(scale.id);
  const len = sems.length;
  const idx = ((d + scale.rot) % len + len) % len;
  return (sems[idx] + scale.root) % 12;
}

/**
 * Gets semitone difference between two degrees
 * @param {Object} scale - Scale state { id, rot, root }
 * @param {number} start - Start degree
 * @param {number} diff - Degree difference
 * @returns {number} Semitone difference (0-11)
 */
export function degDiffToSemi(scale, start, diff) {
  const sems = scaleSemis(scale.id);
  const len = sems.length;
  const startIdx = ((start + scale.rot) % len + len) % len;
  const targetIdx = ((start + diff + scale.rot) % len + len) % len;
  const sem1 = (sems[startIdx] + scale.root) % 12;
  const sem2 = (sems[targetIdx] + scale.root) % 12;
  let out = sem2 - sem1;
  if (out < 0) out += 12;
  return out;
}

/**
 * Gets semitone span between two degrees (can exceed octave)
 * @param {Object} scale - Scale state { id, rot, root }
 * @param {number} start - Start degree
 * @param {number} diff - Degree difference
 * @returns {number} Semitone span
 */
export function degDiffToSemiSpan(scale, start, diff) {
  const len = scaleSemis(scale.id).length;
  const base = degDiffToSemi(scale, start, diff);
  const octs = Math.floor((start + diff + scale.rot) / len) - Math.floor((start + scale.rot) / len);
  return base + 12 * octs;
}

/**
 * Gets semitone values for given degrees
 * @param {Object} scale - Scale state { id, rot, root }
 * @param {number[]} degrees - Array of degrees
 * @param {number[]} shifts - Optional octave shifts per degree
 * @returns {number[]} Array of semitone values
 */
export function currentSemis(scale, degrees, shifts = []) {
  const semsArr = scaleSemis(scale.id);
  const len = semsArr.length;
  return degrees.map((d, i) => {
    const idx = ((d + scale.rot) % len + len) % len;
    const base = (semsArr[idx] + scale.root) % 12;
    return base + 12 * (shifts[i] || 0);
  });
}

// ============================================================================
// SCALE UTILITIES
// ============================================================================

/**
 * Checks if a scale is symmetric (has only 1-2 unique rotations)
 * @param {string} id - Scale ID
 * @returns {boolean}
 */
export function isSymmetricScale(id) {
  return id === 'CROM' || id === 'OCT' || id === 'HEX' || id === 'TON';
}

/**
 * Changes mode/rotation of a scale
 * @param {Object} scale - Scale state { id, rot, root } - mutated in place
 * @param {number} newRot - New rotation index
 * @param {boolean} lockRoot - If true, adjusts root to maintain same pitch set (parallel mode)
 */
export function changeMode(scale, newRot, lockRoot = false) {
  const sems = scaleSemis(scale.id);
  const len = sems.length;
  newRot = ((newRot % len) + len) % len;

  if (lockRoot) {
    const curr = sems[((scale.rot % len) + len) % len];
    const next = sems[newRot];
    scale.root = ((scale.root + curr - next) % 12 + 12) % 12;
  }
  scale.rot = newRot;
}

/**
 * Gets all scale IDs
 * @returns {string[]}
 */
export function getScaleIds() {
  return Object.keys(motherScalesData);
}

/**
 * Gets scale info by ID
 * @param {string} id - Scale ID
 * @returns {Object|null} Scale data or null if not found
 */
export function getScaleInfo(id) {
  return motherScalesData[id] || null;
}
