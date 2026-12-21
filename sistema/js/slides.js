// Slides renderer + navigation
//
// Reads the named layout (A-intro / B-text-left / E-app-text-left) from slide-data,
// applies its grid-template-areas/rows inline, and renders only the slots the
// slide declares (image, title, text, app, tips).

import { sections, slideMatrix, slideContent, fillerContent, layouts } from './slide-data.js';
import { initResume } from './tester.js';

const STAGE = document.getElementById('slide-stage');
const PROG  = document.getElementById('progress-track');
const NAV_SECTION = document.getElementById('nav-section');
const NAV_STEP    = document.getElementById('nav-step');
const NAV_TITLE_BTN     = document.getElementById('nav-title');
const NAV_SECTIONS_MENU = document.getElementById('nav-sections-menu');
const BTN_PREV = document.getElementById('btn-prev');
const BTN_NEXT = document.getElementById('btn-next');

const STORAGE_KEY = 'sistema.paso';
// On es reprèn: una clau per codi de tester (tester.js); sense codi, STORAGE_KEY.
// STORAGE_KEY guarda sempre el pas actual (el llegeixen analytics.js i diario.js).
const RESUME_KEY = initResume();
const DENSITY_KEY = 'sistema.densityByPaso';  // { [paso]: 'compact'|'cozy'|'loose' }
const DEFAULT_DENSITY = 'cozy';  // 'Normal' — cas base sense regla CSS especial
const OVERRIDES_KEY = 'sistema.overrides';
const OVERRIDES_VERSION_KEY = 'sistema.overrides.version';
const OVERRIDES_VERSION = 9;  // v9: intro (paso 1) reescrita amb imatges — es descarta només el que hi hagi desat del paso 1

// Easter eggs: passos/capítols amagats, cadascun amb el seu flag
// individual. Un pas amagat porta `hidden: true` + `flag: '<nom>'` al
// slideMatrix. Es desbloqueja amb 5 clicks al badge d'un pas de la
// secció associada al flag. Flag de sessionStorage: tancar pestanya =
// es torna a amagar.
//   complex → pasos 18.5/19.5/20.5/21.5 (Fraccions Complexes)
//   intro1b → paso 1.5 (l'antic paso 1 amb vídeo, ara 1·B)
const HIDDEN_FLAGS = {
  complex: {
    storageKey: 'sistema.complexUnlocked',
    closeLabel: 'Cerrar fracciones complejas',
    section: 'fraccionando',
  },
  intro1b: {
    storageKey: 'sistema.introBUnlocked',
    closeLabel: 'Cerrar paso 1·B',
    section: 'intro',
  },
  //   lab → pasos 28.5/28.7 (Parallax Lab, banc de proves del constructor
  //   de tècniques parallax; vegeu parallax-lab.js)
  lab: {
    storageKey: 'sistema.labUnlocked',
    closeLabel: 'Cerrar Parallax Lab',
    section: 'escalas',
  },
};
const HIDDEN_CLICK_THRESHOLD = 5;
const HIDDEN_CLICK_WINDOW_MS = 1500;

// One-time migration of saved overrides after the renumbering that
// merged the old paso 21 (Fracciones Complejas) into paso 20.
// Mapping: old → new
//   20 → discarded (App32 left the system)
//   21 → 20  (Fracciones Complejas, App34/App35)
//   22 → 21  (Escalas Escogiendo Notas, App21)
//   23 → 22  (Estructura Escalar, App22)
//   24 → 23  (Transposición, App23)
//   25 → 24  (Probando diferentes Escalas, App24)
//   26 → 25  (Melodías con Escalas, App25)
//   27 → 26  (Intervalos con Escalas, App25B)
function migrateOverridesV2(stored) {
  const remap = { 21: 20, 22: 21, 23: 22, 24: 23, 25: 24, 26: 25, 27: 26 };
  const out = {};
  for (const [k, v] of Object.entries(stored)) {
    const n = Number(k);
    if (n === 20) continue;  // App32 disappeared; nothing to map to.
    const target = remap[n] ?? n;
    out[target] = v;
  }
  return out;
}

// v3: paso 7 (A-intro "Midiendo el movimiento") va ser eliminat. Pasos
// 8-26 baixen una posició → 7-25. Pasos ocults 17.5/18.5/19.5/20.5 →
// 16.5/17.5/18.5/19.5. Mateixa transformació també aplicada a
// `densityByPaso` (sessionStorage-independent: viu a localStorage propi).
function migrateOverridesV3(stored) {
  const out = {};
  for (const [k, v] of Object.entries(stored)) {
    const n = Number(k);
    if (n === 7) continue;  // El pas 7 va desaparèixer; res a mapejar.
    let target = n;
    if (Number.isInteger(n) && n >= 8) target = n - 1;
    else if (n === 17.5) target = 16.5;
    else if (n === 18.5) target = 17.5;
    else if (n === 19.5) target = 18.5;
    else if (n === 20.5) target = 19.5;
    out[target] = v;
  }
  return out;
}

// v4 (2026-06-09): el paso 1 entra a "Descubriendo" (mateix número) i
// s'afegeixen passos intro parallax als capítols intervalos (7),
// fraccionando (17) i escalas (22). L'antic paso 10 ("Ampliando el
// Mapa") es converteix en l'intro parallax d'Ampliando (11) amb text
// nou — els seus overrides es descarten perquè no tapin el redisseny.
// Desplaçaments: 1-6 igual, 7-15 → +1, 16-19.5 → +2, 20-25 → +3.
function migrateOverridesV4(stored) {
  const out = {};
  for (const [k, v] of Object.entries(stored)) {
    const n = Number(k);
    if (n === 10) continue;  // Pas redissenyat (intro parallax): override antic descartat.
    let target = n;
    if (n >= 20) target = n + 3;
    else if (n >= 16) target = n + 2;
    else if (n >= 7) target = n + 1;
    out[target] = v;
  }
  return out;
}

// v5 (2026-06-09): l'antic paso 1 (vídeo, A-intro) passa a ser el pas
// ocult 1·B (paso 1.5, flag intro1b) i el nou paso 1 és un intro
// parallax amb text nou. Els overrides/densitats del paso 1 segueixen
// el seu contingut cap a 1.5.
function migrateOverridesV5(stored) {
  const out = {};
  for (const [k, v] of Object.entries(stored)) {
    const n = Number(k);
    out[n === 1 ? 1.5 : n] = v;
  }
  return out;
}

// v7 (2026-08-31): la intro global passa de paso 0 a paso 1 i l'antic
// paso 1 ("Las posiciones") a paso 2. L'antic paso 2 desapareix: el seu
// text ja vivia sencer dins del nou paso 2, així que la seva config
// s'esborra en comptes de reassignar-se. La resta (3..29) no es mou.
function migrateOverridesV7(stored) {
  const out = {};
  for (const [k, v] of Object.entries(stored)) {
    const n = Number(k);
    if (n === 2) continue;          // pas eliminat: config descartada
    out[n === 0 ? 1 : n === 1 ? 2 : n] = v;
  }
  return out;
}

// Text overrides (edit-mode persistence). Structure:
//   { [paso]: { title?: string, text?: string, tipsTitle?: string, tips?: string } }
// Each field stores the edited HTML (innerHTML for rich text, textContent for
// plain fields like titles). Loaded once and kept in sync via `saveOverrides`.
//
// On load AND on every save, HTML fields (text, tips) pass through
// `sanitizeHtml()` so pasted content from Google Docs / Word / etc. is
// stripped of inline styles, foreign fonts and class attributes — leaving
// only semantic tags (p, strong, em, h2/h3/h4, code, br, ul/ol/li). The
// sistema's own typography (Ubuntu via --font-body) then applies uniformly.
// Aplica les migracions de renumeració acumulades a un store paso-keyed
// (overrides o densityByPaso, indistintament — totes dues són
// { [paso]: ... }).
function applyPasoMigrations(stored, ver) {
  let out = stored;
  if (ver < 2) out = migrateOverridesV2(out);
  if (ver < 3) out = migrateOverridesV3(out);
  if (ver < 4) out = migrateOverridesV4(out);
  if (ver < 5) out = migrateOverridesV5(out);
  if (ver < 7) out = migrateOverridesV7(out);
  return out;
}

function loadOverrides(){
  try {
    let stored = JSON.parse(localStorage.getItem(OVERRIDES_KEY)) || {};
    let dirty = false;

    // One-time renumbering migrations (vegeu migrateOverridesVN amunt).
    const ver = Number(localStorage.getItem(OVERRIDES_VERSION_KEY)) || 1;
    if (ver < OVERRIDES_VERSION) {
      stored = applyPasoMigrations(stored, ver);
      // v6 (2026-08-31): tots els textos del Sistema s'han reescrit des del
      // document "NUZIC Textos SI". Qualsevol override d'edit-mode anterior
      // és d'un text que ja no existeix i taparia el nou, així que es
      // descarta. Les densitats (DENSITY_KEY) no s'hi toquen: són layout.
      if (ver < 6) stored = {};
      // v8 (2026-09-21): la intro (paso 1) i la coda (paso 29) s'han
      // reescrit, i la coda porta els enllaços dels CTA. Un override
      // d'edit-mode anterior taparia el text nou i l'usuari no té per què
      // saber que ha de prémer "Restaurar paso": es descarta igual que a v6.
      if (ver < 8) stored = {};
      // v9 (2026-09-23): la intro (paso 1) s'ha reescrit —títol nou i imatges
      // lligades a les frases—. Un text o títol desat d'abans la taparia; la
      // resta d'edicions del panell es conserven.
      if (ver < 9) delete stored['1'];
      // El bump de la versió el fa loadOverrides per últim (després de
      // loadDensityByPaso, que també llegeix el ver per saber si migrar).
      localStorage.setItem(OVERRIDES_VERSION_KEY, String(OVERRIDES_VERSION));
      dirty = true;
    }

    Object.values(stored).forEach(slide => {
      if (typeof slide?.text === 'string') {
        const clean = sanitizeHtml(slide.text);
        if (clean !== slide.text) { slide.text = clean; dirty = true; }
      }
      if (typeof slide?.tips === 'string') {
        const clean = sanitizeHtml(slide.tips);
        if (clean !== slide.tips) { slide.tips = clean; dirty = true; }
      }
    });
    if (dirty) localStorage.setItem(OVERRIDES_KEY, JSON.stringify(stored));
    return stored;
  } catch { return {}; }
}
function saveOverrides(o){
  localStorage.setItem(OVERRIDES_KEY, JSON.stringify(o));
}

// Allowed HTML tags inside rich-text fields. Anything else is unwrapped
// (children kept, wrapper removed) or, in the case of <span> with bold/italic
// inline styles, converted to <strong>/<em>.
const ALLOWED_RICH_TAGS = new Set([
  'p','h2','h3','h4','strong','b','em','i','code','br','ul','ol','li','blockquote','sup','sub','mark','a','img'
]);

/** Href acceptat per sanitizeHtml: http(s), mailto o ruta relativa del propi
 *  lloc. Tot el que porti un altre esquema (javascript:, data:…) o sigui
 *  relatiu al protocol (//host) es rebutja i l'enllaç es desempaqueta. */
function isSafeHref(href){
  if (!href) return false;
  if (href.startsWith('//')) return false;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href);
  return scheme ? /^(https?|mailto)$/i.test(scheme[1]) : true;
}

// Classes de ressaltat permeses sobre `<mark>` (marca de fons rosa/groc
// afegida des del mode edició del panell tweaks). La resta d'atributs/
// classes s'eliminen com sempre.
const ALLOWED_MARK_CLASSES = new Set(['hl-pink', 'hl-yellow', 'hl-box']);

// Marcadors de text que l'editor de tweaks no pot generar fàcilment des
// del contenteditable (no hi ha botó dedicat). Es processen tant en
// guardar (via sanitizeHtml) com en mostrar (via expandSlideMarkers
// abans d'innerHTML), perquè els autors poden escriure'ls a la mà.
//
//   N^M           → N<sup>M</sup>   (superíndex per a P(3^1), 2^16, etc.)
//   /h3/X/h3/     → <h3>X</h3>      (heading que el contenteditable
//                                    converteix en text gros en bold)
//   /textnormal/X/textnormal/ → X    (escape per a text enganxat amb
//                                    estils inline que es transformen en
//                                    bold/gros — strippejant els marcadors
//                                    s'aprofita la sanitització que elimina
//                                    els <span style="...">)
function expandSlideMarkers(html){
  if (!html || typeof html !== 'string') return html;
  // Superíndex: dígit ^ dígits → <sup>
  html = html.replace(/(\d)\^(\d+)/g, '$1<sup>$2</sup>');
  // /h3/.../h3/ → <h3>...</h3> (DOTALL — pot incloure salts de línia
  // si el contingut és multi-paràgraf, però normalment una sola línia).
  html = html.replace(/\/h3\/([\s\S]*?)\/h3\//g, '<h3>$1</h3>');
  // /textnormal/ marcador: només se strippeja (deixa el contingut a la
  // mercè dels tags pare/CSS, que s'esperen normals després de
  // sanititzar inline styles).
  html = html.replace(/\/textnormal\//g, '');
  return html;
}

function sanitizeHtml(html){
  if (!html || typeof html !== 'string') return html;
  // Pre-process slide markers (superscript, /h3/, /textnormal/) before tokenizing.
  html = expandSlideMarkers(html);
  const tmp = document.createElement('div');
  tmp.innerHTML = html;

  function processNode(node){
    if (node.nodeType === Node.COMMENT_NODE) { node.remove(); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    // Process children first (depth-first) so unwrapping doesn't lose them.
    [...node.childNodes].forEach(processNode);

    const tag = node.tagName.toLowerCase();
    const style = node.getAttribute('style') || '';
    const isBold   = /font-weight:\s*(bold|[6-9]\d{2})/i.test(style);
    const isItalic = /font-style:\s*italic/i.test(style);

    if (!ALLOWED_RICH_TAGS.has(tag)) {
      // <span> (or other) carrying bold/italic styles → convert to semantic.
      let replacement = null;
      if (isBold) {
        replacement = document.createElement('strong');
        if (isItalic) {
          const em = document.createElement('em');
          while (node.firstChild) em.appendChild(node.firstChild);
          replacement.appendChild(em);
        } else {
          while (node.firstChild) replacement.appendChild(node.firstChild);
        }
      } else if (isItalic) {
        replacement = document.createElement('em');
        while (node.firstChild) replacement.appendChild(node.firstChild);
      }
      if (replacement) {
        node.parentNode.replaceChild(replacement, node);
      } else {
        // Unwrap: move children into parent, remove the wrapper.
        while (node.firstChild) node.parentNode.insertBefore(node.firstChild, node);
        node.remove();
      }
      return;
    }

    // Un `<a>` conserva l'href si és segur (i surt amb target/rel quan és
    // extern): els CTA de la coda viuen dins del text i el mode d'edició del
    // panell no els ha de desactivar. Href no segur → queda només el text.
    if (tag === 'a') {
      const href = (node.getAttribute('href') || '').trim();
      [...node.attributes].forEach(a => node.removeAttribute(a.name));
      if (isSafeHref(href)) {
        node.setAttribute('href', href);
        if (/^https?:/i.test(href)) {
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener');
        }
      } else {
        while (node.firstChild) node.parentNode.insertBefore(node.firstChild, node);
        node.remove();
      }
      return;
    }

    // Una frase pot ser una IMATGE en lloc de text: <p><img …></p>, inserida
    // des del panell (Tweaks → "Imagen como frase"). Es conserven src (si és
    // segur) i alt. No té res a veure amb la imatge de FONS del paso
    // (slide-data → content.image → .parallax-img): són capes diferents i
    // els fitxers viuen separats (images/frases/ vs images/).
    // Només es conserven les classes de col·locació del parallax (vegeu
    // parallax.css): `ample` (a tot l'ample), `lateral` (dreta, a la dreta
    // del text) i `eix` (eix horitzontal amb el gruix comú dels eixos).
    if (tag === 'img') {
      const src = (node.getAttribute('src') || '').trim();
      const alt = node.getAttribute('alt') || '';
      const classes = (node.getAttribute('class') || '').split(/\s+/)
        .filter(c => c === 'ample' || c === 'lateral' || c === 'eix');
      [...node.attributes].forEach(a => node.removeAttribute(a.name));
      if (isSafeHref(src)) {
        node.setAttribute('src', src);
        node.setAttribute('alt', alt);
        if (classes.length) node.setAttribute('class', classes.join(' '));
      } else {
        node.remove();
      }
      return;
    }

    // Allowed tag: strip every attribute (including class, style, dir, id, ...).
    // Excepció: un `<mark>` pot conservar una classe de ressaltat permesa
    // (hl-pink / hl-yellow). Si el `<mark>` no en té cap de vàlida,
    // el desempaquetem (no té sentit un mark sense color).
    if (tag === 'mark') {
      const cls = (node.getAttribute('class') || '').trim();
      const keep = cls.split(/\s+/).find(c => ALLOWED_MARK_CLASSES.has(c));
      [...node.attributes].forEach(a => node.removeAttribute(a.name));
      if (keep) {
        node.setAttribute('class', keep);
      } else {
        while (node.firstChild) node.parentNode.insertBefore(node.firstChild, node);
        node.remove();
      }
      return;
    }
    [...node.attributes].forEach(a => node.removeAttribute(a.name));
  }

  [...tmp.childNodes].forEach(processNode);

  let result = tmp.innerHTML
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/<p>\s*(?:<br\s*\/?>)?\s*<\/p>/gi, '')
    .replace(/\n{3,}/g, '\n\n');
  return result.trim();
}

// Apps que demanen landscape (paso 15 i 16, plano-modular d'App19/App20)
// són impossibles d'usar en pantalles ≤599px d'amplada perquè el plànol
// 2D necessita una amplada mínima per editar patrons rítmics. En aquests
// casos, en lloc de carregar l'iframe, mostrem un prompt amb un ícon
// SVG de gir i un missatge "Gira el dispositivo …". Així estalviem
// recursos (no carreguem l'app + samples + fonts) i comuniquem clarament
// què cal fer per veure-la. El listener avall re-renderitza quan canvia
// el viewport.
const NARROW_VIEWPORT_QUERY = '(max-width: 599px)';

function loadDensityByPaso(){
  try {
    let stored = JSON.parse(localStorage.getItem(DENSITY_KEY)) || {};
    const ver = Number(localStorage.getItem(OVERRIDES_VERSION_KEY)) || 1;
    if (ver < OVERRIDES_VERSION) {
      stored = applyPasoMigrations(stored, ver);
      // El bump del version key el fa loadOverrides, que s'executa
      // després; aquí només persistim el nou objecte migrat.
      try { localStorage.setItem(DENSITY_KEY, JSON.stringify(stored)); } catch {}
    }
    return stored;
  } catch { return {}; }
}

const state = {
  paso: Number(localStorage.getItem(RESUME_KEY)) || 1,
  variant: 'a',
  // Densitat per pas: cada slide recorda la seva. Persistit a localStorage.
  densityByPaso: loadDensityByPaso(),
  showIframe: true,
  editable: false,
  overrides: loadOverrides(),
  narrowViewport: window.matchMedia(NARROW_VIEWPORT_QUERY).matches,
  // Desbloqueig per flag dels passos amagats (vegeu HIDDEN_FLAGS).
  unlocked: Object.fromEntries(
    Object.entries(HIDDEN_FLAGS).map(([f, d]) => [f, sessionStorage.getItem(d.storageKey) === '1'])
  ),
};

// Un pas amagat és visible només si el seu flag està desbloquejat.
function isSlideVisible(s){
  return !s.hidden || state.unlocked[s.flag];
}

// Densitat del pas actual (o un de concret). Prioritat:
//   1. Override local del tweaks (localStorage `densityByPaso`) — només
//      per previsualitzar mentre s'edita; no es desplega.
//   2. Densitat editorial declarada al `slideMatrix` (camp `density`),
//      que és la font de veritat de producció.
//   3. DEFAULT_DENSITY ('compact').
// Helpers exposats a tweaks.js.
function getPasoDensity(paso = state.paso){
  if (state.densityByPaso[paso]) return state.densityByPaso[paso];
  const slide = slideMatrix.find(s => s.paso === paso);
  return slide?.density || DEFAULT_DENSITY;
}
function setPasoDensity(value){
  state.densityByPaso[state.paso] = value;
  try { localStorage.setItem(DENSITY_KEY, JSON.stringify(state.densityByPaso)); } catch {}
  // P-26: la densitat és només un hook CSS (dataset.density) — mutem la
  // slide viva en lloc de render() complet, que recreava l'<iframe> i
  // recarregava l'app embedada (Tone.js, samples...) perdent-ne l'estat.
  const liveSlide = STAGE.querySelector('.slide');
  if (liveSlide) liveSlide.dataset.density = value;
  else render();
}
window.__sistemaGetDensity = () => getPasoDensity();
window.__sistemaSetDensity = setPasoDensity;
// P-26: el toggle d'edició només necessita re-aplicar contenteditable
// sobre el DOM viu — exposem el hook perquè tweaks.js no hagi de fer
// render() (que destruïa l'iframe i el progrés de l'alumne).
window.__sistemaApplyEdit = () => {
  const liveSlide = STAGE.querySelector('.slide');
  if (liveSlide) applyEditableState(liveSlide, state.paso);
};

// Llista dinàmica de pasos visibles segons l'estat del easter egg.
// Quan el capítol amagat no està actiu, els pasos *.5 marcats amb
// `hidden:true` queden fora de la navegació, de la barra de progrés
// i del clamping de "següent/anterior".
function getVisibleSlides(){
  return slideMatrix.filter(isSlideVisible);
}
function getVisiblePasos(){
  return getVisibleSlides().map(s => s.paso);
}
function pasoExists(paso){ return getVisiblePasos().includes(paso); }
function firstPaso(){ return getVisiblePasos()[0]; }
function lastPaso(){
  const list = getVisiblePasos();
  return list[list.length - 1];
}

// Deep-link: `?paso=N` a l'URL salta directament a un pas (p.ex.
// sistema/index.html?paso=23). Si apunta a un pas del capítol amagat
// (x.5), desbloqueja el capítol per a aquesta sessió.
const urlPaso = Number(new URLSearchParams(location.search).get('paso'));
if (Number.isFinite(urlPaso) && urlPaso > 0) {
  const target = slideMatrix.find(s => s.paso === urlPaso);
  if (target) {
    state.paso = urlPaso;
    if (target.hidden && target.flag && !state.unlocked[target.flag]) {
      state.unlocked[target.flag] = true;
      sessionStorage.setItem(HIDDEN_FLAGS[target.flag].storageKey, '1');
    }
  }
}

// Si el paso desat a localStorage ja no és vàlid (p.ex. un *.5 desat amb
// el flag actiu, ara reobrim la pestanya i el flag s'ha perdut), tornem
// al pas enter més proper o al primer disponible.
if (!pasoExists(state.paso)) {
  const fallback = Math.max(1, Math.min(28, Math.floor(state.paso) || 1));
  state.paso = pasoExists(fallback) ? fallback : firstPaso();
}

// Expose for tweaks.js
window.__sistemaState = state;
window.__sistemaRender = render;
window.__sistemaSaveOverrides = () => saveOverrides(state.overrides);

function getSlide(paso){ return slideMatrix.find(s=>s.paso===paso); }
function getSection(id){ return sections.find(s=>s.id===id); }

// Format del número de pas per mostrar a l'usuari: els pasos enters
// queden com "17"; els *.5 del capítol amagat es mostren com "17·B"
// (B = la segona variant del mateix concepte).
function formatPaso(paso){
  if (Number.isInteger(paso)) return String(paso);
  // *.5 → ·B (variant amagada); *.7 → ·C (segona variant: Parallax Lab B).
  const dec = Math.round((paso % 1) * 10);
  return `${Math.floor(paso)}·${dec === 7 ? 'C' : 'B'}`;
}

function escapeAttr(s){
  return String(s).replace(/"/g, '&quot;');
}

function getOverride(paso, field){
  return state.overrides[paso]?.[field];
}

function renderTitle(slide, section){
  const title = getOverride(slide.paso, 'title') ?? slide.title;
  // Pill "Cerrar X" només a les slides amagades quan el seu flag està
  // actiu. Així l'usuari ha d'estar veient la slide amagada per tancar
  // el seu capítol (no apareix als pasos enters ni a la resta del
  // Sistema).
  let closeBtn = '';
  if (slide.hidden && state.unlocked[slide.flag]) {
    const label = HIDDEN_FLAGS[slide.flag].closeLabel;
    closeBtn = `<button class="paso-badge__close" type="button" data-close-chapter="${slide.flag}" aria-label="${escapeAttr(label)}" title="${escapeAttr(label)}">${label}</button>`;
  }
  return `
    <div class="slot-title">
      <div class="paso-badge-row">
        <button class="paso-badge" type="button" aria-label="Paso ${formatPaso(slide.paso)} · ${section.title}">Paso ${formatPaso(slide.paso)} · ${section.title}</button>
        ${closeBtn}
      </div>
      <h1 class="slide__title" data-field="title">${title}</h1>
    </div>`;
}

function renderText(content, paso){
  const raw = getOverride(paso, 'text') ?? (content.text || fillerContent.text);
  const text = expandSlideMarkers(raw);
  return `
    <div class="slot-text">
      <div class="prose" data-field="text">${text}</div>
    </div>`;
}

function renderTips(content, paso){
  const tipsOverride = getOverride(paso, 'tips');
  const hasTips = tipsOverride != null || (content && content.tips);
  if (!hasTips) return '';
  const label = getOverride(paso, 'tipsTitle') ?? (content.tipsTitle || 'Tips');
  const body = expandSlideMarkers(tipsOverride ?? content.tips);
  return `
    <aside class="slot-tips tips" role="note">
      <div class="tips__label" data-field="tipsTitle">${label}</div>
      <div class="tips__body" data-field="tips">${body}</div>
    </aside>`;
}

function renderImage(content){
  // Si la slide té un `video` declarat (p.ex. pas 1·B amagat), el
  // renderitzem amb autoplay+muted (els navegadors només permeten
  // autoplay quan està en silenci) + `controls` perquè l'usuari pugui
  // activar el so amb un clic. `playsinline` evita full-screen forçat
  // a iOS.
  if (content.video?.src) {
    const vSrc = content.video.src;
    const vAlt = content.video.alt || 'Vídeo ilustrativo';
    return `<div class="slot-image"><video src="${vSrc}" autoplay muted loop playsinline controls preload="metadata" aria-label="${escapeAttr(vAlt)}"></video></div>`;
  }
  const alt = content.image?.alt || 'Imagen ilustrativa';
  const src = content.image?.src;
  if (src) {
    return `<div class="slot-image"><img src="${src}" alt="${escapeAttr(alt)}"></div>`;
  }
  return `<div class="slot-image" aria-label="${escapeAttr(alt)}">Imagen ilustrativa</div>`;
}

function renderPlaceholder(appNames, aspect, variant){
  const label = appNames.length > 1 ? `[${appNames[variant === 'b' ? 1 : 0]}]` : `[${appNames[0]}]`;
  return `
    <div class="iframe-frame" style="--iframe-aspect:${aspect||'4/3'}">
      <div class="iframe-placeholder">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="1.5"/><path d="M8 21h8M12 17v4"/></svg>
        <span>App interactiva</span>
        <small>${label}</small>
      </div>
    </div>`;
}

function renderIframe(appName, aspect){
  // sistema/ lives next to Apps/, so one level up from this module.
  const src = `../Apps/${appName}/index.html?embed=true`;
  return `
    <div class="iframe-frame" style="--iframe-aspect:${aspect||'4/3'}">
      <iframe src="${src}" title="${appName}" loading="lazy"></iframe>
    </div>`;
}

/**
 * Prompt mostrat en lloc de l'iframe quan el viewport és estret i el paso
 * està marcat amb `requiresLandscape: true` a slide-data. SVG inline d'un
 * mòbil amb fletxes circulars (pictograma estàndard de "gira el dispositiu").
 * No carreguem l'iframe en aquest mode — així estalviem la càrrega de
 * l'app sencera (samples d'àudio, fonts, JS) en pantalles on no és usable.
 */
function renderRotatePrompt(aspect){
  return `
    <div class="iframe-frame iframe-frame--rotate" style="--iframe-aspect:${aspect||'4/3'}">
      <div class="rotate-prompt" role="status" aria-live="polite">
        <svg class="rotate-prompt__icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="22" y="10" width="20" height="34" rx="3"/>
          <line x1="32" y1="40" x2="32" y2="40.01"/>
          <path d="M14 50 Q14 56 20 56 L44 56 Q50 56 50 50"/>
          <polyline points="10,46 14,50 18,46"/>
          <polyline points="46,54 50,50 54,54"/>
        </svg>
        <p class="rotate-prompt__text">Gira el dispositivo<br>para ver esta app</p>
      </div>
    </div>`;
}

function renderVariantToggle(slide){
  if (!slide.apps || slide.apps.length < 2) return '';
  const [la, lb] = slide.variantLabels || slide.apps;
  return `
    <div class="variant-toggle" role="tablist" aria-label="Variante de app">
      <button role="tab" aria-pressed="${state.variant==='a'}" data-variant="a">${la}</button>
      <button role="tab" aria-pressed="${state.variant==='b'}" data-variant="b">${lb}</button>
    </div>`;
}

function renderApp(slide){
  if (!slide.apps || !slide.apps.length) return '';
  const appName = slide.apps[state.variant === 'b' ? 1 : 0];
  // Pasos com el 15/16 (plànol modular) demanen un mínim d'amplada per
  // ser usables. A viewports ≤599px substituïm l'iframe pel prompt de
  // rotació en lloc de carregar l'app inutilitzablement.
  const needsRotate = slide.requiresLandscape && state.narrowViewport;
  let body;
  if (needsRotate) {
    body = renderRotatePrompt(slide.aspect);
  } else if (state.showIframe) {
    body = renderIframe(appName, slide.aspect);
  } else {
    body = renderPlaceholder(slide.apps, slide.aspect, state.variant);
  }
  return `
    <div class="slot-app">
      ${renderVariantToggle(slide)}
      ${body}
    </div>`;
}

// ---- Pas intro parallax (layout 'P-parallax') ----
// Slide full-bleed sense grid, en mode seqüencial: una frase activa en
// gran al primer pla i la resta atenuades al darrere; l'scroll (roda,
// swipe, fletxes ↑/↓ o clic a una frase atenuada) avança/retrocedeix
// per les frases mentre les capes de fons es desplacen exageradament
// segons el progrés (vegeu parallax.css). El text reutilitza el camp `text`
// estàndard (un <p> per frase) i el mateix data-field, així el mode
// edició, el sanitizer i els overrides funcionen sense cap codi de
// persistència addicional.
function renderParallax(slide, section, content){
  const symbols = slide.parallax?.symbols || [];
  const layers = symbols.map((s, i) =>
    `<span class="parallax-layer" data-depth="${(0.25 + (i % 3) * 0.2).toFixed(2)}">${s}</span>`
  ).join('');
  // Si el pas declara una imatge (p.ex. Ampliando), va com a capa suau
  // de fons darrere dels símbols, no com a bloc del grid.
  const bgImage = content.image?.src
    ? `<div class="parallax-img" data-depth="0.12" style="background-image:url('${content.image.src}')"></div>`
    : '';
  const raw = getOverride(slide.paso, 'text') ?? (content.text || fillerContent.text);
  const text = expandSlideMarkers(raw);
  return `
    <div class="parallax-bg" aria-hidden="true">${bgImage}${layers}</div>
    <div class="parallax-content">
      ${renderTitle(slide, section)}
      <div class="parallax-frases prose" data-field="text">${text}</div>
    </div>
    <div class="parallax-scroll-hint" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      <span>Haz scroll</span>
    </div>`;
}

// Controlador del slide parallax actiu (o null si el pas actual no és
// parallax). Exposa `step(±1)` perquè el keydown global pugui moure les
// frases amb ↑/↓. Es recrea a cada render del pas; els listeners vells
// moren amb el seu slideEl.
let parallaxCtrl = null;

function wireParallax(slideEl){
  const frases = [...slideEl.querySelectorAll('.parallax-frases > p')];
  if (!frases.length) { parallaxCtrl = null; return; }
  const layers = slideEl.querySelectorAll('.parallax-bg [data-depth]');
  const hint = slideEl.querySelector('.parallax-scroll-hint');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let active = 0;

  function hideHint(){
    if (hint) hint.classList.add('is-hidden');
  }

  // Col·loca cada frase segons la distància (d) a l'activa: l'activa en
  // gran al centre, les altres apilades amunt/avall, encongides,
  // atenuades i desenfocades. El fons es mou amb el progrés (t: 0..1)
  // multiplicat pel depth de cada capa — exagerat a propòsit.
  function setActive(i){
    active = Math.max(0, Math.min(frases.length - 1, i));
    frases.forEach((p, j) => {
      const d = j - active;
      const abs = Math.abs(d);
      p.classList.toggle('is-active', d === 0);
      p.style.opacity = d === 0 ? '1' : String(Math.max(0.07, 0.26 - abs * 0.07));
      p.style.transform = `translateY(calc(-50% + ${d * 19}vh)) scale(${d === 0 ? 1 : 0.68})`;
      p.style.filter = d === 0 ? 'none' : `blur(${Math.min(abs * 1.6, 4)}px)`;
      p.style.zIndex = String(10 - abs);
    });
    if (!reduced) {
      const t = frases.length > 1 ? active / (frases.length - 1) : 0;
      layers.forEach((l, k) => {
        const depth = parseFloat(l.dataset.depth) || 0.2;
        const dir = k % 2 === 0 ? 1 : -1;
        l.style.transform =
          `translate(${(dir * (t - 0.5) * depth * 60).toFixed(1)}vw, ${((0.5 - t) * depth * 90).toFixed(1)}vh)`
          + ` rotate(${(dir * (t - 0.5) * depth * 24).toFixed(1)}deg)`
          + ` scale(${(1 + t * depth * 0.8).toFixed(3)})`;
      });
    }
  }

  function step(delta){
    if (state.editable) return false;
    const next = active + delta;
    // A les fronteres no fa res: l'scroll no canvia mai de paso, com al
    // motor del Lab (el paso es canvia amb la nav o amb ← →).
    if (next >= frases.length || next < 0) return false;
    hideHint();
    setActive(next);
    return true;
  }

  // Roda: un pas per GEST, no per temps. El trackpad continua emetent
  // events decreixents (inèrcia) durant centenars de ms després de
  // l'empenta; amb un cooldown fix, la cua del mateix gest disparava
  // una segona frase. Ara el pas DESARMA la roda i només es rearma
  // quan es detecta un gest nou: una pausa real entre events
  // (REARM_GAP) o un canvi de direcció. Una empenta llarga = una frase.
  // preventDefault perquè la pàgina no es mogui — excepte en mode
  // edició, on cal poder fer scroll lliurement sobre el text.
  const WHEEL_REARM_GAP_MS = 100;     // pausa que delimita un gest nou
  const WHEEL_STEP_THRESHOLD = 50;    // delta acumulat per disparar un pas
  // Temps mínim entre passos en la MATEIXA direcció: per molta inèrcia
  // (o rampa d'acceleració) que porti el gest, mai pot encadenar
  // frases més ràpid que això — s'atura a cada frase. Alineat amb la
  // durada de la transició visual (~550ms a parallax.css).
  const WHEEL_STEP_COOLDOWN_MS = 450;
  let wheelArmed = true;
  let wheelAcc = 0;
  let lastWheelTime = 0;
  let lastWheelSign = 0;
  let lastWheelAbs = 0;
  let lastStepTime = 0;
  slideEl.addEventListener('wheel', (e) => {
    if (state.editable) return;
    e.preventDefault();
    const abs = Math.abs(e.deltaY);
    // Events sense component vertical real (deriva horitzontal del
    // trackpad, deltaY≈0 residual) no compten com a activitat: si
    // actualitzessin el rellotge del gap, la pausa que delimita un
    // gest nou no es detectaria mai i la roda quedaria bloquejada.
    if (abs < 1) return;
    const now = performance.now();
    const gap = now - lastWheelTime;
    lastWheelTime = now;
    const sign = Math.sign(e.deltaY);

    if (!wheelArmed) {
      // Gest nou si: pausa clara des de l'últim event, direcció
      // invertida, o un pic d'energia clarament per sobre de la cua
      // d'inèrcia (que sempre decau) — una empenta nova en la mateixa
      // direcció enmig de la cua es detecta per aquest salt.
      // El cooldown des de l'ÚLTIM PAS limita el ritme en la mateixa
      // direcció: la rampa d'un cop fort (deltes creixents) ja no pot
      // encadenar frases en cascada. Invertir la direcció no espera.
      const cooled = now - lastStepTime > WHEEL_STEP_COOLDOWN_MS;
      const fresh = (sign !== 0 && sign !== lastWheelSign)
        || (cooled && (
          gap > WHEEL_REARM_GAP_MS
          || (abs > 20 && abs > lastWheelAbs * 1.5 + 8)
        ));
      if (!fresh) { lastWheelAbs = abs; return; }
      wheelArmed = true;
      wheelAcc = 0;
    } else if (gap > 300) {
      // Residu d'acumulació d'un gest antic que no va arribar al llindar.
      wheelAcc = 0;
    }
    lastWheelAbs = abs;
    if (sign !== 0) lastWheelSign = sign;

    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) < WHEEL_STEP_THRESHOLD) return;
    const delta = wheelAcc > 0 ? 1 : -1;
    wheelAcc = 0;
    if (step(delta)) { wheelArmed = false; lastStepTime = now; }
  }, { passive: false });

  // Clic sobre una frase atenuada: l'activa directament (alternativa
  // ràpida a l'scroll). Sobre l'activa no fa res.
  frases.forEach((p, i) => {
    p.addEventListener('click', () => {
      if (state.editable || i === active) return;
      hideHint();
      setActive(i);
    });
  });

  // Swipe vertical en tàctil.
  let touchY = null;
  slideEl.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  slideEl.addEventListener('touchend', (e) => {
    if (touchY == null) return;
    const dy = touchY - e.changedTouches[0].clientY;
    if (Math.abs(dy) > 40) step(dy > 0 ? 1 : -1);
    touchY = null;
  }, { passive: true });

  setActive(0);
  parallaxCtrl = { step };
}

// ── Avisos «… sigue abajo» (reunió del SI, 20/11/2026) ────────────────────
// Als tests, quan només es veia un tros de l'app, la persona passava de
// llarg. Una píndola sobre la nav avisa del que queda per sota i, amb un
// clic, ho porta a la vista. Hi ha dos avisos, en l'ordre de la pàgina:
//  · «La app sigue abajo»: l'app queda tallada per sota. Marxa quan la
//    persona fa scroll cap avall (ja sap que la pàgina continua).
//  · «El texto sigue abajo»: en mode vertical (≤900px) el text va sota
//    l'app. Surt quan l'app ja es veu sencera i el text encara no; marxa
//    quan se'n veu el començament.
// Cada avís, un cop complert, ja no torna en aquell paso. Els parallax no
// en porten: allà l'app és una cel·la més del carrusel.
const HINT_SCROLLED_PX = 40;   // scroll avall que compta com «ja hi ha anat» (app)
const HINT_MARGIN = 16;        // aire entre el que es porta a la vista i la vora
const HINT_GAP = 14;           // distància entre la píndola i les barres de baix
const HINT_TEXT_PEEK_PX = 24;  // text a la vista (~1 línia) que compta com a vist
const HINT_MEASURE_MS = 800;   // cada quan es torna a mesurar el contingut de l'app
const HINT_LABELS = { app: 'La app sigue abajo', text: 'El texto sigue abajo' };
const belowHint = {
  el: null, label: null, frame: null, text: null, showing: null,
  appReached: false, textReached: false, startY: 0,
  resizeObs: null, raf: null, contentBottom: null, measuredAt: 0
};

// On acaba el contingut visible de l'app, en px des del cap del frame. Les
// apps són same-origin: es mira dins l'iframe, perquè sovint el frame té
// espai buit a sota (l'aspect ratio és més alt que l'app) i això no és
// «app tallada». Mentre l'app no s'ha carregat torna null (no se sap encara):
// així l'avís no parpelleja en entrar al paso.
function measureAppContentBottom(frame){
  const frameRect = frame.getBoundingClientRect();
  const iframe = frame.querySelector('iframe');
  let doc = null;
  try { doc = iframe?.contentDocument; } catch {}
  if (!doc?.body || doc.readyState !== 'complete' || doc.URL === 'about:blank') return null;
  const win = doc.defaultView;
  const h = iframe.clientHeight;
  let max = 0;
  for (const el of doc.body.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    // Els contenidors que omplen tot l'iframe no diuen on acaba el contingut.
    if (b.width < 2 || b.height < 2 || b.height > h * 0.9 || b.bottom <= max) continue;
    const cs = win.getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    max = Math.min(b.bottom, h);
  }
  if (max <= 0) return frameRect.height;
  return (iframe.getBoundingClientRect().top - frameRect.top) + max;
}

function appContentBottom(frame, force = false){
  const now = performance.now();
  if (force || belowHint.contentBottom == null || now - belowHint.measuredAt > HINT_MEASURE_MS) {
    belowHint.contentBottom = measureAppContentBottom(frame);
    belowHint.measuredAt = now;
  }
  return belowHint.contentBottom;
}

// Fins on es veu la pàgina. El body reserva a baix l'alçada de les barres
// fixes: la nav i, a ≤900px, també la franja opaca d'enllaços (tokens.css,
// grid.css). Llegir-ho d'aquí serveix per als dos modes.
function visibleBottom(){
  return window.innerHeight - (parseFloat(getComputedStyle(document.body).paddingBottom) || 0);
}

// Cap del text del paso quan va sota l'app (mode vertical). Quan va al
// costat o a sobre (escriptori), null: no hi ha res a avisar.
function textTopBelowApp(){
  const { text, frame } = belowHint;
  if (!text?.isConnected || !frame) return null;
  const top = text.getBoundingClientRect().top;
  return top >= frame.getBoundingClientRect().bottom - 1 ? top : null;
}

function getBelowHintEl(){
  if (belowHint.el) return belowHint.el;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'below-hint';
  el.setAttribute('aria-hidden', 'true');
  el.tabIndex = -1;
  el.innerHTML = `
    <span>${HINT_LABELS.app}</span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;
  el.addEventListener('click', () => {
    if (belowHint.showing === 'app') scrollAppIntoView(belowHint.frame);
    else if (belowHint.showing === 'text') scrollByHint(belowHint.text.getBoundingClientRect().top - HINT_MARGIN);
  });
  document.body.appendChild(el);
  belowHint.el = el;
  belowHint.label = el.querySelector('span');
  return el;
}

function scrollByHint(top){
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top, behavior: reduced ? 'auto' : 'smooth' });
}

// Porta a la vista la part de l'app que quedava tallada: el final del seu
// contingut, just sobre les barres de baix. Si l'app és més alta que la
// pantalla, el cap queda a dalt fora de la vista (la persona ja l'ha vist i
// hi pot tornar). Si sota l'app hi ha text per llegir, en sortirà la
// píndola: es deixa lloc perquè no tapi el final de l'app.
function scrollAppIntoView(frame){
  const r = frame.getBoundingClientRect();
  const height = appContentBottom(frame, true) ?? r.height;
  const textPending = !belowHint.textReached && textTopBelowApp() != null;
  const clearance = textPending
    ? HINT_GAP + belowHint.el.offsetHeight + HINT_MARGIN / 2
    : HINT_MARGIN;
  scrollByHint((r.top + height) - (visibleBottom() - clearance));
}

function updateBelowHint(){
  belowHint.raf = null;
  const el = belowHint.el;
  const frame = belowHint.frame;
  if (!el) return;
  let show = null;
  const limit = visibleBottom();
  const bottom = frame?.isConnected ? appContentBottom(frame) : null;
  if (bottom != null) {
    const scrolled = window.scrollY - belowHint.startY;
    if (scrolled > HINT_SCROLLED_PX) belowHint.appReached = true;
    const appCut = frame.getBoundingClientRect().top + bottom > limit + 2;
    const textTop = textTopBelowApp();
    const textSeen = textTop != null && textTop <= limit - HINT_TEXT_PEEK_PX;
    // Només queda «vist» si s'hi ha arribat fent scroll: en entrar, les apps
    // que creixen amb el contingut (app:resize) mostren el text un instant
    // abans d'empènyer-lo avall.
    if (textSeen && scrolled > 0) belowHint.textReached = true;
    if (appCut) {
      if (!belowHint.appReached) show = 'app';
    } else if (textTop != null && !textSeen && !belowHint.textReached) {
      show = 'text';
    }
    // Tot el paso a la vista (o ja vist): l'app sencera i, si va a sota,
    // el començament del text. Ho fa servir l'avís «Siguiente paso».
    belowHint.allSeen = !appCut && (textTop == null || textSeen || belowHint.textReached);
  } else {
    // Sense app (o encara no carregada): només compta si no n'hi ha.
    belowHint.allSeen = !frame;
  }
  if (show) {
    const r = (show === 'app' ? frame : belowHint.text).getBoundingClientRect();
    // Centrada sota allò de què parla, no sota la pàgina.
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.bottom = `${window.innerHeight - limit + HINT_GAP}px`;
    belowHint.label.textContent = HINT_LABELS[show];
  }
  belowHint.showing = show;
  el.classList.toggle('is-visible', show != null);
  el.setAttribute('aria-hidden', show ? 'false' : 'true');
  el.tabIndex = show ? 0 : -1;
  updateNextHint();
}

function scheduleBelowHint(){
  if (belowHint.raf == null) belowHint.raf = requestAnimationFrame(updateBelowHint);
}

function armBelowHint(slideEl, slide){
  const el = getBelowHintEl();
  belowHint.resizeObs?.disconnect();
  Object.assign(belowHint, {
    appReached: false, textReached: false, showing: null, allSeen: false,
    startY: window.scrollY, contentBottom: null
  });
  belowHint.frame = slide.layout === 'P-parallax-lab'
    ? null
    : slideEl.querySelector('.iframe-frame:not(.iframe-frame--rotate)');
  belowHint.text = slideEl.querySelector('.slot-text .prose');
  el.classList.remove('is-visible');
  // Sense app no hi ha res a baix per avisar: el paso ja es dona per vist
  // (per a l'avís «Siguiente paso»).
  if (!belowHint.frame) { belowHint.allSeen = true; return; }
  const remeasure = () => { belowHint.contentBottom = null; scheduleBelowHint(); };
  // La mida de l'app canvia en carregar-se i en mode vertical (app:resize);
  // la del paso, quan el text es recol·loca.
  belowHint.resizeObs = new ResizeObserver(remeasure);
  belowHint.resizeObs.observe(belowHint.frame);
  belowHint.resizeObs.observe(slideEl);
  belowHint.frame.querySelector('iframe')?.addEventListener('load', () => setTimeout(remeasure, 300));
  // Després de l'animació d'entrada del paso (slides.css).
  setTimeout(scheduleBelowHint, 700);
}

window.addEventListener('scroll', scheduleBelowHint, { passive: true });
window.addEventListener('resize', scheduleBelowHint);

// La barra de la pàgina només es veu mentre es desplaça (tokens.css): fina i en
// menta, igual a Mac i a Windows (decisió de l'Albert, 21/12/2026).
const SCROLLBAR_HIDE_MS = 900;
let scrollbarTimer = null;
window.addEventListener('scroll', () => {
  document.documentElement.classList.add('is-scrolling');
  clearTimeout(scrollbarTimer);
  scrollbarTimer = setTimeout(() => document.documentElement.classList.remove('is-scrolling'), SCROLLBAR_HIDE_MS);
}, { passive: true });

// ── Avís «Siguiente paso» (SI, 14/12/2026) ───────────────────────────────
// L'scroll no canvia mai de paso: s'hi passa amb la fletxa › de la nav, amb
// → o amb l'índex. Una píndola sobre la fletxa ho recorda i la fletxa
// s'il·lumina; el clic a la píndola també hi porta. Quan surt:
//  · Als parallax, quan la persona continua baixant després de l'última frase
//    o de l'app: és qui espera que l'scroll avanci. Al paso 2, que acaba en
//    una app, també quan s'hi prem el Play, mentre l'app es veu. Surt sempre,
//    encara que ja hagi fet servir la nav, i marxa si torna enrere (encàrrecs
//    de l'Albert, 17 i 18/12/2026; abans sortia en arribar al final).
//  · A la resta, quan ja s'ha vist tot el paso (cap avís «… sigue abajo»
//    pendent) i fa NEXT_HINT_DELAY_MS que s'hi és. Quan la persona ja fa
//    servir la nav per moure's (fletxa, →, barra de progrés o índex), no surt
//    més: ja ho sap.
const NEXT_HINT_DELAY_MS = 8000;
const nextHint = {
  el: null, timer: null, enteredAt: 0,
  parallax: false, atEnd: false, pastEnd: false, appShown: false, played: false,
  learned: false
};

function getNextHintEl(){
  if (nextHint.el) return nextHint.el;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'next-hint';
  el.setAttribute('aria-hidden', 'true');
  el.tabIndex = -1;
  el.innerHTML = `
    <span>Siguiente paso</span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg>`;
  el.addEventListener('click', () => go(+1));
  document.body.appendChild(el);
  nextHint.el = el;
  return el;
}

function updateNextHint(){
  const el = nextHint.el;
  if (!el) return;
  const due = nextHint.parallax
    ? (nextHint.atEnd && nextHint.pastEnd) || (nextHint.appShown && nextHint.played)
    : !nextHint.learned
      && performance.now() - nextHint.enteredAt >= NEXT_HINT_DELAY_MS
      && belowHint.allSeen && belowHint.showing == null;
  const show = due && !state.editable && !BTN_NEXT.disabled;
  if (show) {
    // Alineada a la dreta amb la fletxa, just a sobre de tot el que hi ha
    // a baix: la nav, la franja d'enllaços («Privacidad») i, als testers, el
    // botó «Diario», que hi va a sobre.
    const r = BTN_NEXT.getBoundingClientRect();
    const tops = [r.top, visibleBottom()];
    document.querySelectorAll('.sistema-footlinks, .sistema-diario-link:not([hidden])').forEach(x => {
      const b = x.getBoundingClientRect();
      if (b.height) tops.push(b.top);
    });
    el.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    el.style.bottom = `${window.innerHeight - Math.min(...tops) + HINT_GAP / 2}px`;
  }
  el.classList.toggle('is-visible', show);
  el.setAttribute('aria-hidden', show ? 'false' : 'true');
  el.tabIndex = show ? 0 : -1;
  BTN_NEXT.classList.toggle('is-hinted', show);
}

function armNextHint(slideEl, slide){
  getNextHintEl();
  clearTimeout(nextHint.timer);
  Object.assign(nextHint, {
    enteredAt: performance.now(),
    parallax: slide.layout === 'P-parallax-lab',
    atEnd: false, pastEnd: false, appShown: false, played: false
  });
  updateNextHint();
  if (nextHint.parallax) {
    slideEl.addEventListener('sistema:parallax-past-end', () => {
      nextHint.pastEnd = true;
      updateNextHint();
    });
    // L'app pot aparèixer abans de l'última cel·la (la frase d'aparició
    // d'app-reveal es tria al panell): el Play compta mentre es veu. La
    // tècnica ja l'ha mostrada o amagada amb aquest mateix progrés.
    slideEl.addEventListener('sistema:parallax-progress', (e) => {
      const { active, total } = e.detail || {};
      const atEnd = active >= total - 1;
      const appShown = !!slideEl.querySelector('.parallax-app-slot.px-ar-on');
      if (atEnd === nextHint.atEnd && appShown === nextHint.appShown) return;
      nextHint.atEnd = atEnd;
      nextHint.appShown = appShown;
      if (!atEnd) nextHint.pastEnd = false;   // el Play es queda comptat
      updateNextHint();
    });
  } else if (!nextHint.learned) {
    nextHint.timer = setTimeout(updateNextHint, NEXT_HINT_DELAY_MS + 50);
  }
}

// El Play de l'app d'un parallax (paso 2): `embed-mode.js` avisa amb
// 'app:play', el mateix missatge que fa servir l'analítica.
window.addEventListener('message', (e) => {
  if (e?.data?.type !== 'app:play' || !nextHint.parallax) return;
  const fromStage = [...STAGE.querySelectorAll('iframe')].some((f) => f.contentWindow === e.source);
  if (!fromStage) return;
  nextHint.played = true;
  updateNextHint();
});

// La persona ja fa servir la nav: fora dels parallax, l'avís no torna.
function markNavLearned(){
  if (nextHint.learned) return;
  nextHint.learned = true;
  clearTimeout(nextHint.timer);
  updateNextHint();
}

function render(){
  const slide = getSlide(state.paso);
  if (!slide) return;
  const section = getSection(slide.section);
  const content = slideContent[slide.paso] || fillerContent;
  const layout = layouts[slide.layout] || layouts['B-text-left'];

  // Nav
  NAV_SECTION.textContent = section.title;
  NAV_STEP.textContent = `Paso ${formatPaso(slide.paso)} — ${slide.title}`;
  BTN_PREV.disabled = state.paso <= firstPaso();
  BTN_NEXT.disabled = state.paso >= lastPaso();

  // Progress bar (current section only). Segments are <button>s so they're
  // keyboard-focusable and announce the target paso to assistive tech;
  // navigation is wired via delegation on PROG (see end of file).
  PROG.innerHTML = '';
  // Els pasos *.5 (capítols amagats) només apareixen a la barra de
  // progrés quan el seu flag està actiu — fora d'aquest mode, la
  // secció no mostra els pasos amagats.
  const visibleInSection = section.slides.filter(p => {
    const s = slideMatrix.find(x => x.paso === p);
    return s && isSlideVisible(s);
  });
  visibleInSection.forEach(p => {
    const s = slideMatrix.find(x => x.paso === p);
    const seg = document.createElement('button');
    seg.type = 'button';
    seg.className = 'progress-seg';
    if (s?.hidden) seg.classList.add('progress-seg--complex');
    seg.dataset.paso = p;
    seg.setAttribute('aria-label', `Anar al Paso ${formatPaso(p)}`);
    if (p < state.paso) seg.classList.add('is-done');
    if (p === state.paso) {
      seg.classList.add('is-current');
      seg.setAttribute('aria-current', 'step');
    }
    PROG.appendChild(seg);
  });

  // Cap slide actual té dues apps; mantenim `variant` a 'a' per
  // compatibilitat amb la lògica de `renderApp`/`renderVariantToggle`.
  if (!(slide.apps && slide.apps.length > 1)) state.variant = 'a';

  // Build slide
  const slideEl = document.createElement('article');
  slideEl.className = 'slide';
  // Entrada animada (slides.css): des de baix en avançar, des de dalt en
  // retrocedir — el paso següent "continua" l'scroll. Cap classe en un
  // salt directe (menú, URL, càrrega).
  if (state.navDir > 0) slideEl.classList.add('slide--entra-avall');
  else if (state.navDir < 0) slideEl.classList.add('slide--entra-amunt');
  slideEl.dataset.layout = slide.layout;
  slideEl.dataset.density = getPasoDensity(state.paso);
  slideEl.dataset.paso = slide.paso;
  // `data-app` + `slide--no-expand`: claus ESTABLES per a les regles
  // d'iframe de slides.css (max-height/aspect per app i excepcions del
  // mode vertical). Keyed per nom d'app i no per número de pas perquè
  // les renumeracions no les desfasin (va passar a la v3 i a la v4).
  if (slide.apps?.length) slideEl.dataset.app = slide.apps[0];
  if (!pasoExpandsOnVertical(slide.paso)) slideEl.classList.add('slide--no-expand');

  if (slide.layout === 'P-parallax-lab') {
    // Parallax amb constructor (passos intro 1/7/11/17/22 + labs ocults
    // 28.5/28.7): mateix markup que un P-parallax (renderParallax és una
    // funció pura), però el cablatge va al motor del lab (parallax-lab.js)
    // i el moviment de fons el fan les tècniques del constructor via
    // variables CSS (parallax-lab.css). Per defecte (scroll-depth amb els
    // valors de sempre) el moviment és idèntic al de wireParallax.
    slideEl.classList.add('slide--parallax', 'slide--parallax-lab');
    slideEl.dataset.section = slide.section;
    slideEl.innerHTML = renderParallax(slide, section, content);
  } else {
    slideEl.style.gridTemplateAreas = layout.areas;
    slideEl.style.gridTemplateRows  = layout.rows;
    if (layout.cols) slideEl.style.gridTemplateColumns = layout.cols;

    // Render only the slots that the layout references. Unused slots are
    // skipped automatically by checking which area names appear in `areas`.
    const areasStr = layout.areas;
    const parts = [];
    if (areasStr.includes('title')) parts.push(renderTitle(slide, section));
    if (areasStr.includes('text'))  parts.push(renderText(content, slide.paso));
    if (areasStr.includes('image')) parts.push(renderImage(content));
    if (areasStr.includes('app'))   parts.push(renderApp(slide));
    if (areasStr.includes('tips'))  parts.push(renderTips(content, slide.paso));
    slideEl.innerHTML = parts.join('\n');
  }

  STAGE.innerHTML = '';
  STAGE.appendChild(slideEl);
  if (slide.layout === 'P-parallax-lab') {
    const lab = window.__parallaxLab;
    if (lab) {
      parallaxCtrl = lab.wire(slideEl, slide) ?? null;
    } else {
      // Fallback si el motor del Lab no s'ha carregat: reutilitzem el
      // cablatge clàssic de wireParallax (mateix markup produït per
      // renderParallax, mateix comportament per defecte). wireParallax
      // assigna `parallaxCtrl` ella mateixa — no reassignar aquí.
      console.warn('[slides] window.__parallaxLab no disponible; fent fallback a wireParallax per al pas', slide.paso);
      wireParallax(slideEl);
    }
  } else {
    parallaxCtrl = null;
  }

  armBelowHint(slideEl, slide);
  armNextHint(slideEl, slide);

  // Variant toggle wiring
  slideEl.querySelectorAll('.variant-toggle button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.variant = btn.dataset.variant;
      render();
    });
  });

  // Edit-mode wiring: toggle contenteditable on fields and persist on blur.
  applyEditableState(slideEl, slide.paso);

  localStorage.setItem(STORAGE_KEY, state.paso);
  if (RESUME_KEY !== STORAGE_KEY) localStorage.setItem(RESUME_KEY, state.paso);

  // U-20: mirall de la posició a l'URL (sense embrutar l'historial).
  // Sense això, un ?paso=7 ranci guanyava al progrés guardat en recarregar
  // i la posició actual no es podia compartir ni desar com a marcador.
  // Preservem la resta de query params (?tweaks=1...).
  try {
    const q = new URLSearchParams(location.search);
    q.set('paso', state.paso);
    history.replaceState(null, '', `${location.pathname}?${q}`);
  } catch {}

  // LU-09: senyal per a observadors (panell tweaks) — la navegació interna
  // (fletxes, botons, segments) crida aquest render() local i MAI el
  // wrapper de window.__sistemaRender, així que els selects 'Ir a paso' i
  // 'Densidad' quedaven rancis fins que editaves des del mateix panell.
  document.dispatchEvent(new CustomEvent('sistema:render'));
}

// Apply/clear contenteditable on the editable fields of the current slide and
// hook blur handlers that persist edits into state.overrides + localStorage.
function applyEditableState(slideEl, paso){
  // U-17: marcador a nivell de body perquè el CSS pugui restaurar els
  // gestos natius (touch-action) als parallax quan s'edita contenteditable.
  document.body.dataset.editable = state.editable ? 'true' : 'false';
  const fields = slideEl.querySelectorAll('[data-field]');
  fields.forEach(el => {
    if (state.editable) {
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'true');
      if (!el.__editWired) {
        el.addEventListener('blur', () => persistField(paso, el));
        el.addEventListener('paste', handlePaste);
        el.__editWired = true;
      }
    } else {
      el.removeAttribute('contenteditable');
    }
  });
}

// Paste handler — intercepts the browser's "paste with formatting" behavior
// and inserts a sanitized version instead. For plain-text fields (title,
// tipsTitle) we strip all HTML; for rich fields (text, tips) we keep
// semantic tags only and force the sistema's typography (Ubuntu, sized
// via `.slot-text .prose` rules in slides.css). Without this, pasting from
// Google Docs / Word brought along Arial fonts, point sizes, line-heights,
// etc. that fought the sistema's design.
function handlePaste(e){
  const el = e.currentTarget;
  const field = el.dataset.field;
  const isPlain = field === 'title' || field === 'tipsTitle';
  const clip = e.clipboardData;
  if (!clip) return;
  e.preventDefault();

  if (isPlain) {
    const text = clip.getData('text/plain') || '';
    document.execCommand('insertText', false, text);
    return;
  }

  let html = clip.getData('text/html');
  if (html) {
    html = sanitizeHtml(html);
  } else {
    const text = clip.getData('text/plain') || '';
    html = text.split(/\n{2,}/)
      .map(p => `<p>${escapeHtml(p.trim())}</p>`)
      .filter(p => p !== '<p></p>')
      .join('');
  }
  document.execCommand('insertHTML', false, html);
}

function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, m => (
    { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]
  ));
}

function persistField(paso, el){
  const field = el.dataset.field;
  // Titles are plain text; text/tips preserve HTML so bold/italic survive.
  // Rich fields pass through sanitizeHtml on save (defense in depth, in
  // case content arrived via a non-paste path).
  const isPlain = field === 'title' || field === 'tipsTitle';
  let value = isPlain ? el.textContent.trim() : el.innerHTML.trim();
  if (!isPlain) value = sanitizeHtml(value);
  state.overrides[paso] ??= {};
  state.overrides[paso][field] = value;
  saveOverrides(state.overrides);
}

// Aplica (o treu) un ressaltat de fons a la selecció de text actual dins
// d'un camp editable. `colorClass` és 'hl-pink' o 'hl-yellow'. Si la
// selecció ja està íntegrament dins d'un `<mark>` del mateix color,
// fa toggle off (treu el mark). Cridat des del panell tweaks via
// `window.__sistemaApplyHighlight`.
function applyHighlight(colorClass) {
  if (!ALLOWED_MARK_CLASSES.has(colorClass)) return;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

  const range = sel.getRangeAt(0);
  // La selecció ha d'estar dins d'un camp de text editable rich (text/tips).
  const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer
    : range.startContainer.parentElement;
  const field = startEl?.closest('[data-field]');
  if (!field || field.getAttribute('contenteditable') !== 'true') return;
  const fieldName = field.dataset.field;
  if (fieldName !== 'text' && fieldName !== 'tips') return;  // només rich fields

  // Toggle off: si la selecció està continguda dins d'un mark del mateix
  // color, el desempaquetem.
  const existingMark = startEl.closest(`mark.${colorClass}`);
  if (existingMark && existingMark.contains(range.endContainer)) {
    const parent = existingMark.parentNode;
    while (existingMark.firstChild) parent.insertBefore(existingMark.firstChild, existingMark);
    existingMark.remove();
    parent.normalize();
  } else {
    const mark = document.createElement('mark');
    mark.className = colorClass;
    try {
      range.surroundContents(mark);
    } catch {
      // La selecció creua límits d'elements: extreure i reinserir.
      const contents = range.extractContents();
      mark.appendChild(contents);
      range.insertNode(mark);
    }
  }

  sel.removeAllRanges();
  persistField(state.paso, field);
}
window.__sistemaApplyHighlight = applyHighlight;

// Treu qualsevol ressaltat (rosa o groc) que intersequi amb la selecció
// actual. Cridat des del botó "Sin marca" del panell tweaks.
function clearHighlight() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer
    : range.startContainer.parentElement;
  const field = startEl?.closest('[data-field]');
  if (!field || field.getAttribute('contenteditable') !== 'true') return;
  const fieldName = field.dataset.field;
  if (fieldName !== 'text' && fieldName !== 'tips') return;

  // Desempaqueta tots els marks del camp que toquen la selecció. (Treu la
  // marca sencera encara que la selecció en cobreixi només una part —
  // comportament simple i previsible per a l'editor.)
  const marks = [...field.querySelectorAll('mark.hl-pink, mark.hl-yellow, mark.hl-box')];
  let changed = false;
  marks.forEach(m => {
    if (!range.intersectsNode(m)) return;
    const parent = m.parentNode;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    m.remove();
    parent.normalize();
    changed = true;
  });

  sel.removeAllRanges();
  if (changed) persistField(state.paso, field);
}
window.__sistemaClearHighlight = clearHighlight;

// Tags que considerem "format" i que el botó "Sin formato" desempaqueta
// (deixa el contingut, treu el wrapper). La estructura (`p`, `br`, llistes,
// `blockquote`) i els ressaltats (`mark`) es conserven.
const FORMATTING_TAGS = new Set(['strong','b','em','i','u','s','sup','sub','code','h2','h3','h4','span','font']);

// Treu format de la selecció: desempaqueta `<strong>/<b>/<em>/<i>/<h2-4>/
// <code>/<sup>/<sub>/<span>/<font>` i strippeja estils inline. Preserva
// `<mark hl-*>` i l'estructura (`<p>`, `<br>`, llistes, `<blockquote>`).
// Cridat des del botó "Sin formato" del panell tweaks.
function clearFormatting() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer
    : range.startContainer.parentElement;
  const field = startEl?.closest('[data-field]');
  if (!field || field.getAttribute('contenteditable') !== 'true') return;
  const fieldName = field.dataset.field;
  if (fieldName !== 'text' && fieldName !== 'tips') return;

  const tmp = document.createElement('div');
  tmp.appendChild(range.extractContents());

  // Walk depth-first: unwrap formatting tags, strip inline attrs de la resta
  // (excepte `<mark>` que conserva la classe hl-*).
  function process(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    [...node.childNodes].forEach(process);
    const tag = node.tagName.toLowerCase();
    if (FORMATTING_TAGS.has(tag)) {
      const parent = node.parentNode;
      while (node.firstChild) parent.insertBefore(node.firstChild, node);
      node.remove();
      return;
    }
    if (tag === 'mark') {
      const cls = (node.getAttribute('class') || '').split(/\s+/)
        .find(c => ALLOWED_MARK_CLASSES.has(c));
      [...node.attributes].forEach(a => node.removeAttribute(a.name));
      if (cls) node.setAttribute('class', cls);
      return;
    }
    [...node.attributes].forEach(a => node.removeAttribute(a.name));
  }
  [...tmp.childNodes].forEach(process);

  const frag = document.createDocumentFragment();
  while (tmp.firstChild) frag.appendChild(tmp.firstChild);
  range.insertNode(frag);

  sel.removeAllRanges();
  persistField(state.paso, field);
}
window.__sistemaClearFormatting = clearFormatting;

function goTo(paso){
  if (paso === state.paso) return;
  if (!pasoExists(paso)) return;
  state.paso = paso;
  state.variant = 'a';
  render();
}
function go(delta){
  // Avancem per la llista de pasos visibles, ignorant els amagats si
  // el flag no està actiu. Així els pasos *.5 apareixen a la
  // seqüència de fletxes automàticament en activar el capítol.
  const list = getVisiblePasos();
  const idx = list.indexOf(state.paso);
  if (idx === -1) return;
  const next = list[idx + delta];
  // Direcció del canvi: el render fa entrar el paso nou des de baix
  // (endavant) o des de dalt (enrere). Un salt des del menú no en té.
  state.navDir = Math.sign(delta);
  if (next != null) goTo(next);
  state.navDir = 0;
}

// Easter egg: 5 clicks consecutius sobre el `.paso-badge` d'un pas d'una
// secció amb flag amagat associat (vegeu HIDDEN_FLAGS) desbloquegen el
// seu pas/capítol amagat: "fraccionando" → complex (18.5...21.5),
// "descubriendo" → intro1b (1·B). El comptador es reseteja si passa més
// de HIDDEN_CLICK_WINDOW_MS entre clicks.
let hiddenClickCount = 0;
let hiddenClickTimer = null;
function resetHiddenClicks() {
  hiddenClickCount = 0;
}
function handleBadgeClick(){
  const slide = getSlide(state.paso);
  const flag = slide && Object.keys(HIDDEN_FLAGS)
    .find(f => HIDDEN_FLAGS[f].section === slide.section);
  if (flag) {
    hiddenClickCount += 1;
    if (hiddenClickTimer) clearTimeout(hiddenClickTimer);
    hiddenClickTimer = setTimeout(resetHiddenClicks, HIDDEN_CLICK_WINDOW_MS);
    if (hiddenClickCount >= HIDDEN_CLICK_THRESHOLD) {
      // 5è click dins finestra: dispara el toggle del pas amagat
      // i tanca el menú (no el deixem obert després del salt).
      resetHiddenClicks();
      closeSectionsMenu();
      toggleHiddenChapter(flag);
      return;
    }
  } else {
    resetHiddenClicks();
  }
  // En qualsevol secció, el click al badge serveix també com a drecera
  // per obrir/tancar el desplegable de capítols de la nav inferior.
  toggleSectionsMenu();
}

function toggleHiddenChapter(flag){
  const def = HIDDEN_FLAGS[flag];
  if (!def) return;
  state.unlocked[flag] = !state.unlocked[flag];
  if (state.unlocked[flag]) {
    sessionStorage.setItem(def.storageKey, '1');
    // En activar, saltem automàticament a la slide *.5 corresponent a
    // la slide entera on l'usuari era (p.ex. clicar 5 cops al pas 18
    // obre el pas 18.5; al pas 1, el pas 1·B).
    if (Number.isInteger(state.paso)) {
      const variantB = state.paso + 0.5;
      const variantSlide = slideMatrix.find(s => s.paso === variantB);
      if (variantSlide && variantSlide.flag === flag) {
        state.paso = variantB;
        state.variant = 'a';
      }
    }
  } else {
    sessionStorage.removeItem(def.storageKey);
    // Si l'usuari era en una slide *.5 que acabem d'amagar, retrocedeix
    // a la versió entera corresponent (Math.floor).
    if (!pasoExists(state.paso)) {
      const fallback = Math.floor(state.paso);
      state.paso = pasoExists(fallback) ? fallback : firstPaso();
    }
  }
  populatePasoSelect();
  render();
}

// Delegació al stage: el badge i el botó "Cerrar capítulo" es re-creen
// a cada render(), així que escoltem un nivell més amunt en comptes
// d'enganxar listeners cada cop.
STAGE.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('.paso-badge__close');
  if (closeBtn) {
    const flag = closeBtn.dataset.closeChapter;
    if (HIDDEN_FLAGS[flag] && state.unlocked[flag]) toggleHiddenChapter(flag);
    return;
  }
  if (e.target.closest('.paso-badge')) {
    handleBadgeClick();
  }
});

BTN_PREV.addEventListener('click', () => go(-1));
BTN_NEXT.addEventListener('click', () => { markNavLearned(); go(+1); });
PROG.addEventListener('click', e => {
  const seg = e.target.closest('.progress-seg');
  if (!seg) return;
  markNavLearned();
  const paso = Number(seg.dataset.paso);
  if (Number.isFinite(paso)) goTo(paso);
});
document.addEventListener('keydown', e => {
  // No capturar fletxes mentre s'està editant un camp o element contenteditable.
  if (e.target.closest('input,select,textarea,[contenteditable="true"],[contenteditable=""]')) return;
  // Amb el menú de capítols obert, les fletxes naveguen el menú (U-22),
  // no els pasos — sense aquest guard els pasos canviarien per darrere.
  if (!NAV_SECTIONS_MENU.hidden) return;
  if (e.key === 'ArrowLeft')  go(-1);
  if (e.key === 'ArrowRight') { markNavLearned(); go(+1); }
  // En un pas intro parallax, ↑/↓ mouen les frases (com l'scroll).
  if (e.key === 'ArrowDown' && parallaxCtrl) { if (parallaxCtrl.step(1))  e.preventDefault(); }
  if (e.key === 'ArrowUp'   && parallaxCtrl) { if (parallaxCtrl.step(-1)) e.preventDefault(); }
});

// Populate tweaks "Go to paso" select — només pasos visibles (els
// amagats del capítol Fracciones Complejas no apareixen aquí fins que
// l'usuari els desbloqueja).
const sel = document.getElementById('tw-paso');
function populatePasoSelect(){
  sel.innerHTML = '';
  getVisibleSlides().forEach(s => {
    const o = document.createElement('option');
    o.value = s.paso;
    o.textContent = `${formatPaso(s.paso)}. ${s.title}`;
    sel.appendChild(o);
  });
  sel.value = state.paso;
}
populatePasoSelect();

// Re-render quan el viewport creui el llindar del prompt de rotació, així
// la persona que gira el dispositiu (o redimensiona la finestra) veu
// l'iframe carregar-se sense haver de tornar a entrar al paso. Fem servir
// l'API moderna `addEventListener` (caure a `addListener` només si el
// browser és antic — Safari ≤14).
const narrowMQ = window.matchMedia(NARROW_VIEWPORT_QUERY);
const onNarrowChange = (e) => {
  if (state.narrowViewport === e.matches) return;
  state.narrowViewport = e.matches;
  // U-19: només els pasos amb requiresLandscape (avís de rotació) usen
  // aquest estat al render. Per a la resta, re-renderitzar destruïa
  // l'iframe i el progrés de l'alumne a cada rotació del mòbil
  // (vertical↔horitzontal sempre creua els 599px). El breakpoint de
  // 900px ja es gestiona sense re-render (CSS + broadcastSystemMode).
  if (getSlide(state.paso)?.requiresLandscape) render();
};
if (narrowMQ.addEventListener) narrowMQ.addEventListener('change', onNarrowChange);
else narrowMQ.addListener(onNarrowChange);

// El Sistema (parent) comunica el seu mode (horitzontal/vertical) als
// iframes que té carregats. Els apps embedats que necessitin saber-ho
// (App23, App24) escolten via `embed-mode.js` i posen
// `data-system-vertical` al <html>. Així poden apilar les columnes
// exactament al mateix moment que el Sistema, sense dependre de
// l'amplada de l'iframe (que se solapa entre els dos modes).
const SYSTEM_VERTICAL_MQ = '(max-width: 900px)';
const systemVerticalMQ = window.matchMedia(SYSTEM_VERTICAL_MQ);

// Apps excloses del comportament "iframe creix a l'alçada del contingut"
// en mode vertical. Identificades per NOM D'APP (no per número de pas):
// les renumeracions de passos ja han desfasat aquesta llista dues vegades;
// el nom d'app és estable. Inclou:
//  - Apps de plànol/grid extens (App11A, app11, App12, App15, App19,
//    App20, App34, App35, App25, App25B) que tenen scroll intern propi
//    i ocuparien tot el viewport del browser si es deixessin créixer.
//  - Apps amb soundline vertical o estructura vertical compacta on
//    el contingut usa `clamp(..., 80vh, ...)`: quan alliberem el body
//    a `height: auto`, els `vh` col·lapsen i el contingut queda xafat.
//    (app10, App14, App18, App21, App22.)
// Per a TOTES aquestes apps no enviem `vertical: true` als iframes, així
// `embed.css` no allibera html/body/main i tot manté la seva geometria
// fixa amb scroll intern propi.
const NO_EXPAND_APPS = new Set([
  'App11A', 'App10', 'App11', 'App12', 'App14', 'App15', 'App18', 'App19',
  'App20', 'App34', 'App35', 'App21', 'App22', 'App25', 'App25B',
]);
function pasoExpandsOnVertical(paso) {
  const app = getSlide(paso)?.apps?.[0];
  return !(app && NO_EXPAND_APPS.has(app));
}

function broadcastSystemMode() {
  const sysVertical = systemVerticalMQ.matches;
  STAGE.querySelectorAll('iframe').forEach((f) => {
    const slide = f.closest('.slide');
    const paso = slide ? Number(slide.dataset.paso) : NaN;
    // Per a apps que no s'expandeixen, **mai** anunciem mode vertical
    // — així el seu body no s'allibera i mantenen la geometria fixa
    // que ja tenen dissenyada. Encara reben `vertical: false` per si
    // ja l'estaven a `true` (canvi de paso amb mateix viewport).
    const effectiveVertical = sysVertical && pasoExpandsOnVertical(paso);
    try {
      f.contentWindow?.postMessage({ type: 'sistema:system-mode', vertical: effectiveVertical }, '*');
    } catch {
      // Cross-origin or not loaded yet — l'iframe demanarà l'estat
      // un cop carregat via l'event 'load' (vegeu sota).
    }
  });
  // En tornar a horitzontal, treiem les `style.height` inline que vam
  // posar quan estàvem vertical, perquè el CSS amb aspect-ratio +
  // max-height torni a manar.
  if (!sysVertical) {
    STAGE.querySelectorAll('.iframe-frame').forEach((frame) => {
      frame.style.removeProperty('height');
    });
  }
}
if (systemVerticalMQ.addEventListener) systemVerticalMQ.addEventListener('change', broadcastSystemMode);
else systemVerticalMQ.addListener(broadcastSystemMode);

// També envia l'estat inicial cada cop que un iframe es carrega
// (delegat al stage perquè els iframes es recreen amb cada render()).
STAGE.addEventListener('load', (e) => {
  if (e.target.tagName === 'IFRAME') {
    const slide = e.target.closest('.slide');
    const paso = slide ? Number(slide.dataset.paso) : NaN;
    const effectiveVertical = systemVerticalMQ.matches && pasoExpandsOnVertical(paso);
    try {
      e.target.contentWindow?.postMessage(
        { type: 'sistema:system-mode', vertical: effectiveVertical },
        '*'
      );
    } catch {}
  }
}, true);

// Resposta de `embed-mode.js`: l'app ens envia la seva alçada natural
// quan està en mode sistema-vertical. Ajustem el `.iframe-frame` perquè
// abraci tot el contingut sense scroll intern, deixant que el scroll
// del Sistema sigui l'únic.
window.addEventListener('message', (e) => {
  if (e?.data?.type !== 'app:resize') return;
  if (!systemVerticalMQ.matches) return;
  // Trobar quin iframe va enviar el missatge i si està en un paso que
  // permet l'expansió vertical.
  const iframes = STAGE.querySelectorAll('iframe');
  for (const f of iframes) {
    if (f.contentWindow !== e.source) continue;
    const slide = f.closest('.slide');
    const paso = slide ? Number(slide.dataset.paso) : NaN;
    if (!pasoExpandsOnVertical(paso)) return;
    const frame = f.closest('.iframe-frame');
    if (frame && Number.isFinite(e.data.height)) {
      frame.style.height = `${e.data.height}px`;
      // Amb alçada real, el mínim de 320px (grid.css/slides.css) ja no cal.
      frame.dataset.resized = '1';
    }
    return;
  }
});

// Menú desplegable al títol de la nav: en clicar, mostra la llista de
// capítols (sections). Cada item porta al primer pas visible del seu
// capítol. El menú es genera dinàmicament a cada obertura perquè es
// reflecteixi sempre l'estat actual (capítols amagats desbloquejats,
// pas actiu, etc.).
function populateSectionsMenu() {
  NAV_SECTIONS_MENU.innerHTML = '';
  const currentSectionId = getSlide(state.paso)?.section;
  sections.forEach(sec => {
    // Header del capítol (clicable: porta al primer pas visible).
    // <button> dins el <li> (U-22): focalitzable amb Tab i activable amb
    // Enter/Espai de manera nativa; els <li> nus eren invisibles per al
    // teclat. Les classes viuen al botó perquè el CSS i el closest() del
    // handler delegat segueixin funcionant igual.
    const header = document.createElement('li');
    header.setAttribute('role', 'presentation');
    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = 'sistema-nav__sections-menu__chapter';
    headerBtn.dataset.section = sec.id;
    headerBtn.textContent = sec.title;
    if (sec.id === currentSectionId) headerBtn.classList.add('is-current-chapter');
    header.appendChild(headerBtn);
    NAV_SECTIONS_MENU.appendChild(header);

    // Pasos del capítol (només els visibles segons l'estat).
    sec.slides.forEach(p => {
      const slide = slideMatrix.find(s => s.paso === p);
      if (!slide) return;
      // Saltem els amagats que el seu flag no està actiu.
      if (!isSlideVisible(slide)) return;
      const item = document.createElement('li');
      item.setAttribute('role', 'presentation');
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'sistema-nav__sections-menu__step';
      if (slide.hidden) itemBtn.classList.add('is-hidden-chapter');
      itemBtn.setAttribute('role', 'option');
      itemBtn.dataset.paso = String(p);
      itemBtn.textContent = `${formatPaso(p)} · ${slide.title}`;
      if (p === state.paso) {
        itemBtn.classList.add('is-current');
        itemBtn.setAttribute('aria-selected', 'true');
      }
      item.appendChild(itemBtn);
      NAV_SECTIONS_MENU.appendChild(item);
    });
  });
}

function openSectionsMenu() {
  populateSectionsMenu();
  NAV_SECTIONS_MENU.hidden = false;
  NAV_TITLE_BTN.setAttribute('aria-expanded', 'true');
  // El teclat entra directament al menú, aterrant al pas actual.
  const target = NAV_SECTIONS_MENU.querySelector('.is-current')
    || NAV_SECTIONS_MENU.querySelector('button');
  target?.focus();
}
function closeSectionsMenu() {
  NAV_SECTIONS_MENU.hidden = true;
  NAV_TITLE_BTN.setAttribute('aria-expanded', 'false');
}
function toggleSectionsMenu() {
  if (NAV_SECTIONS_MENU.hidden) openSectionsMenu();
  else closeSectionsMenu();
}

NAV_TITLE_BTN.addEventListener('click', toggleSectionsMenu);

NAV_SECTIONS_MENU.addEventListener('click', (e) => {
  // Click a un pas concret: hi anem.
  const step = e.target.closest('.sistema-nav__sections-menu__step');
  if (step) {
    markNavLearned();
    const paso = Number(step.dataset.paso);
    if (Number.isFinite(paso)) goTo(paso);
    closeSectionsMenu();
    NAV_TITLE_BTN.focus();
    return;
  }
  // Click al header d'un capítol: anem al primer pas visible del
  // capítol.
  const chapter = e.target.closest('.sistema-nav__sections-menu__chapter');
  if (chapter) {
    const sec = sections.find(s => s.id === chapter.dataset.section);
    if (sec) {
      const firstVisible = sec.slides.find(p => pasoExists(p));
      if (firstVisible != null) goTo(firstVisible);
    }
    closeSectionsMenu();
    // El botó activat desapareix amb el menú: sense això el focus cau
    // al <body> i el teclat perd el fil.
    NAV_TITLE_BTN.focus();
  }
});

// Fletxes ↑/↓ mouen el focus pel menú (patró listbox). El handler global
// de fletxes no interfereix: amb el menú obert fa return (vegeu més amunt).
NAV_SECTIONS_MENU.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const buttons = Array.from(NAV_SECTIONS_MENU.querySelectorAll('button'));
  if (!buttons.length) return;
  const idx = buttons.indexOf(document.activeElement);
  const next = e.key === 'ArrowDown'
    ? buttons[Math.min(idx + 1, buttons.length - 1)]
    : buttons[Math.max(idx - 1, 0)];
  next?.focus();
  e.preventDefault();
});

// Tancar amb clic fora. Usem `pointerdown` (no `click`) perquè un
// `click` només dispara si pointerdown i pointerup són al mateix
// element; un moviment mínim del cursor entre els dos n'esborra
// l'event i el menú no es tancaria. Mateix patró que `initRandomMenu`
// a `libs/random/menu.js`.
document.addEventListener('pointerdown', (e) => {
  if (NAV_SECTIONS_MENU.hidden) return;
  if (
    e.target.closest('#nav-title')
    || e.target.closest('#nav-sections-menu')
    // `.paso-badge` també obre el menú (drecera des del títol del slide):
    // sense aquesta exclusió, el pointerdown tancaria el menu just abans
    // que el click el torni a obrir, donant impressió de no resposta.
    || e.target.closest('.paso-badge')
  ) return;
  closeSectionsMenu();
});

// Tancar amb ESC. (No interfereix amb el contenteditable perquè el
// listener de fletxes ja filtra inputs; ESC no està capturat allà.)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !NAV_SECTIONS_MENU.hidden) {
    closeSectionsMenu();
    NAV_TITLE_BTN.focus();
  }
});

render();
