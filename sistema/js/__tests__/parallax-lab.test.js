/**
 * @jest-environment jsdom
 */
// Parallax Lab — test del motor (parallax-lab.js).
//
// El mòdul no exporta res per ES modules: tota l'API pública viu a
// window.__parallaxLab (patró exposat perquè slides.js/tweaks.js no
// l'hagin d'importar). `reduced` es llegeix un cop, a l'import, de
// window.matchMedia — cal mockejar-lo ABANS de cada import fresc del
// mòdul (jest.resetModules() + import() dinàmic) per poder cobrir tant
// el cas reduced:false com el reduced:true amb instàncies netes.
import { jest } from '@jest/globals';

function mockMatchMedia(matches) {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches,
    media: query,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

// Slide lab mínim amb frases (wire() exigeix .parallax-frases > p) i una
// capa de fons amb data-depth (perquè scroll-depth tingui alguna cosa on
// escriure --px-sd-*).
function harness() {
  document.body.innerHTML = '';
  const slideEl = document.createElement('article');
  slideEl.className = 'slide slide--parallax slide--parallax-lab';
  slideEl.innerHTML = `
    <div class="parallax-bg" aria-hidden="true">
      <span class="parallax-layer" data-depth="0.25">N</span>
    </div>
    <div class="parallax-content">
      <div class="parallax-frases prose"><p>una</p><p>dues</p></div>
    </div>`;
  document.body.appendChild(slideEl);
  return slideEl;
}

describe('Parallax Lab — motor (parallax-lab.js), reduced-motion OFF', () => {
  let lab;

  beforeEach(async () => {
    localStorage.clear();
    document.body.innerHTML = '';
    jest.resetModules();
    mockMatchMedia(false);
    await import('../parallax-lab.js');
    lab = window.__parallaxLab;
  });

  test('getConfig(22) retorna el preset i mai la referència viva', () => {
    const original = lab.getConfig(22)['multi-speed'].params.factor;  // del preset, no fixat
    const a = lab.getConfig(22);
    a['multi-speed'].params.factor = 999; // mutació local del resultat
    const b = lab.getConfig(22); // segona crida: no pot arrossegar la mutació
    expect(b['multi-speed'].params.factor).toBe(original);
  });

  test('setConfig materialitza el preset (configMutable) sense perdre la resta d\'entrades', () => {
    // El valor de fàbrica es llegeix del preset en lloc de fixar-lo: els
    // PRESETS es cuinen des del panell i canvien sovint; l'invariant que
    // aquí es prova és que setConfig no toca la resta d'entrades.
    const abans = lab.getConfig(22)['multi-speed'];
    lab.setConfig(22, 'mouse-tilt', { on: true });
    const all = lab.getConfigAll();
    expect(all[22]['mouse-tilt'].on).toBe(true);
    expect(all[22]['multi-speed']).toEqual(abans);
  });

  // Els intros de capítol i la coda porten els mateixos valors a les
  // tècniques enceses (unificats el 2026-09-23 prenent el paso 1 com a
  // referència). El paso 1 queda FORA de la comparació a posta: és la intro
  // global i evoluciona pel seu compte. Si algun altre paso n'ha de
  // divergir, que sigui una decisió explícita: treure'l d'INTROS aquí.
  test('els intros de capítol i la coda comparteixen els mateixos valors', () => {
    const RECEPTA = ['scroll-depth', 'mouse-tilt', 'depth-blur', 'text-reveal', 'focus-mode', 'bg-dim'];
    const [primer, ...INTROS] = [2, 7, 11, 17, 22, 29];
    const ref = lab.getConfig(primer);
    INTROS.forEach((paso) => {
      const cfg = lab.getConfig(paso);
      RECEPTA.forEach((id) => {
        expect({ paso, id, valor: cfg[id] }).toEqual({ paso, id, valor: ref[id] });
      });
    });
  });

  test('aleatori() genera valors dins [min, max] alineats al step', () => {
    const cfg = lab.aleatori(9001);
    const ids = Object.keys(cfg);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.length).toBeLessThanOrEqual(4);
    ids.forEach((id) => {
      const tech = lab.registre.find((t) => t.id === id);
      (tech.params || []).forEach((p) => {
        const v = cfg[id].params[p.key];
        expect(v).toBeGreaterThanOrEqual(p.min);
        expect(v).toBeLessThanOrEqual(p.max);
        const passos = Math.round((v - p.min) / p.step);
        expect(p.min + passos * p.step).toBeCloseTo(v, 4);
      });
    });
  });

  test('resetConfig esborra fx[paso]', () => {
    lab.setConfig(22, 'mouse-tilt', { on: true });
    expect(lab.getConfigAll()[22]).toBeDefined();
    lab.resetConfig(22);
    expect(lab.getConfigAll()[22]).toBeUndefined();
  });
});

describe('Parallax Lab — motor (parallax-lab.js), reduced-motion ON', () => {
  let lab;

  beforeEach(async () => {
    localStorage.clear();
    document.body.innerHTML = '';
    jest.resetModules();
    mockMatchMedia(true);
    await import('../parallax-lab.js');
    lab = window.__parallaxLab;
  });

  test('el gate reduced-motion impedeix aplicar tècniques moviment:true', () => {
    const slideEl = harness();
    // Persisteix scroll-depth ON abans del wire (actiu encara és null: no
    // s'aplica en viu, només es desa a fx/localStorage).
    lab.setConfig(777, 'scroll-depth', { on: true });
    lab.wire(slideEl, { paso: 777 });
    const capa = slideEl.querySelector('.parallax-layer');
    // scroll-depth és moviment:true: amb reduced=true, aplica() ha de
    // saltar-se tech.apply() i la capa no rep cap --px-sd-*.
    expect(capa.style.getPropertyValue('--px-sd-x')).toBe('');
  });
});

// ── Driver: scroll natiu amb snap ───────────────────────────────────────
// El motor ja no interpreta la roda: un contenidor natiu (.parallax-driver)
// amb snap és l'amo de l'scroll i les frases es pinten des del seu
// scrollTop. Aquí es prova el que SÍ que és nostre: les cel·les (text i
// app), la pintura des de scrollTop, el bloqueig d'entrada, el pas discret
// (teclat/cremallera), que l'scroll no canvia mai de paso i el reenviament de
// clics. jsdom no fa layout: l'alçada de cel·la i el scrollTo es simulen
// sobre el driver.
// Guarda: el driver no ha de demanar mai un canvi de paso. Fins al
// 14/12/2026 ho feia amb 'sistema:nav'; si tornés, aquests tests ho veurien.
function escoltaNav() {
  const deltas = [];
  const fn = (e) => deltas.push(e.detail.delta);
  document.addEventListener('sistema:nav', fn);
  return { deltas, stop: () => document.removeEventListener('sistema:nav', fn) };
}

function harnessNav(nFrases) {
  document.body.innerHTML = '';
  const nav = document.createElement('div');
  nav.innerHTML = '<button id="btn-prev"></button><button id="btn-next"></button>';
  document.body.appendChild(nav);
  const slideEl = document.createElement('article');
  slideEl.className = 'slide slide--parallax slide--parallax-lab';
  const ps = Array.from({ length: nFrases }, (_, i) => `<p>frase ${i}</p>`).join('');
  slideEl.innerHTML = `
    <div class="parallax-bg" aria-hidden="true">
      <span class="parallax-layer" data-depth="0.25">N</span>
    </div>
    <div class="parallax-content">
      <div class="parallax-frases prose">${ps}</div>
    </div>`;
  document.body.appendChild(slideEl);
  return {
    slideEl,
    next: document.getElementById('btn-next'),
    prev: document.getElementById('btn-prev'),
  };
}

describe('Parallax Lab — driver (scroll natiu amb snap)', () => {
  let lab;
  const CELL = 500;

  // Cableja i prepara el driver per a jsdom: alçada de cel·la fixa i un
  // scrollTo que mou scrollTop i emet 'scroll' (com faria el navegador).
  function cableja(slideEl, slide, opts) {
    const ctrl = lab.wire(slideEl, slide, opts);
    const driver = slideEl.querySelector('.parallax-driver');
    Object.defineProperty(driver, 'clientHeight', { value: CELL, configurable: true });
    driver.scrollTo = ({ top }) => { driver.scrollTop = top; driver.dispatchEvent(new Event('scroll')); };
    return { ctrl, driver };
  }
  function drena() { for (let i = 0; i < 10; i++) jest.advanceTimersByTime(16); }
  function progres(slideEl) { return parseFloat(slideEl.style.getPropertyValue('--px-progress')) || 0; }
  function cells(driver) { return [...driver.querySelectorAll('.parallax-driver__cell')]; }

  beforeEach(async () => {
    localStorage.clear();
    document.body.innerHTML = '';
    jest.resetModules();
    jest.useFakeTimers();
    window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
    window.__sistemaState = { editable: false };
    mockMatchMedia(false);
    await import('../parallax-lab.js');
    lab = window.__parallaxLab;
  });

  afterEach(() => {
    jest.useRealTimers();
    delete window.__sistemaState;
  });

  test('una cel·la per frase; sense app si app-reveal és off', () => {
    const { slideEl } = harnessNav(7);
    const { driver } = cableja(slideEl, { paso: 1, apps: [] });
    expect(cells(driver)).toHaveLength(7);
    expect(driver.querySelector('.parallax-driver__cell--app')).toBeNull();
  });

  test('amb app i app-reveal actiu, s\'afegeix la cel·la d\'app després de l\'última frase', () => {
    lab.setConfig(2, 'app-reveal', { on: true, params: { fraseAparicio: 8 } });
    const { slideEl } = harnessNav(7);
    const { driver } = cableja(slideEl, { paso: 2, apps: ['App11A'], aspect: '4/3' });
    const cs = cells(driver);
    expect(cs).toHaveLength(8);                        // 7 text + app; l'app és el final
    expect(cs[7].classList.contains('parallax-driver__cell--app')).toBe(true);
    // El progrés arriba a 1 a la cel·la d'app (total = 8 → detail.total).
    const rebuts = [];
    slideEl.addEventListener('sistema:parallax-progress', e => rebuts.push(e.detail));
    driver.scrollTo({ top: 7 * CELL }); drena();
    expect(rebuts.at(-1)).toMatchObject({ t: 1, active: 7, total: 8 });
  });

  test('l\'scroll pinta les frases des de scrollTop (posició contínua, activa amb histèresi)', () => {
    const { slideEl } = harnessNav(5);
    // Paso sense PRESET: el 1 porta focus-mode, que reescriu les opacitats.
    const { driver } = cableja(slideEl, { paso: 3, apps: [] });
    const frases = [...slideEl.querySelectorAll('.parallax-frases > p')];
    driver.scrollTo({ top: 0.4 * CELL }); drena();
    expect(progres(slideEl)).toBeCloseTo(0.1, 5);      // 0.4 / (5-1)
    expect(frases[0].classList.contains('is-active')).toBe(true);   // encara la 0 (histèresi)
    driver.scrollTo({ top: 1 * CELL }); drena();
    expect(frases[1].classList.contains('is-active')).toBe(true);
    expect(Number(frases[1].style.opacity)).toBe(1);
    expect(Number(frases[0].style.opacity)).toBeCloseTo(0.19, 2);
  });

  test('el driver neix bloquejat (sense punter) i s\'allibera passat ENTRY_LOCK_MS', () => {
    const { slideEl } = harnessNav(5);
    const { driver } = cableja(slideEl, { paso: 2, apps: [] });
    expect(driver.classList.contains('is-locked')).toBe(true);
    jest.advanceTimersByTime(650);
    expect(driver.classList.contains('is-locked')).toBe(true);
    jest.advanceTimersByTime(100);
    expect(driver.classList.contains('is-locked')).toBe(false);
  });

  // Encàrrec de l'Albert (14/12/2026): l'scroll no canvia mai de paso, ni
  // endavant ni enrere; entre pasos, només la nav o ← →.
  test('l\'scroll no canvia mai de paso: ni més enllà de l\'última frase, ni a la primera', () => {
    const { slideEl, next, prev } = harnessNav(5);
    const clicks = jest.fn();
    next.addEventListener('click', clicks);
    prev.addEventListener('click', clicks);
    const nav = escoltaNav();
    const { driver } = cableja(slideEl, { paso: 1, apps: [] });
    driver.scrollTo({ top: 4 * CELL }); drena();       // última frase
    driver.scrollTo({ top: 4.9 * CELL }); drena();     // més enllà (inèrcia): res
    driver.scrollTo({ top: 0 }); drena();              // tornar a la primera: res
    expect(nav.deltas).toEqual([]);
    expect(clicks).not.toHaveBeenCalled();
    nav.stop();
  });

  test('step(±1) mou una cel·la; a les fronteres torna false i no canvia de paso', () => {
    const { slideEl } = harnessNav(3);
    const nav = escoltaNav();
    const { ctrl, driver } = cableja(slideEl, { paso: 1, apps: [] });
    expect(ctrl.step(-1)).toBe(false);                 // ↑ a la primera: res
    expect(ctrl.step(1)).toBe(true); drena();
    expect(driver.scrollTop).toBe(CELL);
    ctrl.step(1); drena();
    expect(driver.scrollTop).toBe(2 * CELL);
    expect(ctrl.step(1)).toBe(false);                  // ↓ a l'última: res
    drena();
    expect(driver.scrollTop).toBe(2 * CELL);
    expect(nav.deltas).toEqual([]);
    nav.stop();
  });

  // Paso 2: un scroll fort passava l'app (App11A) sense veure-la. Ara l'app
  // és l'última cel·la i d'allà no es passa.
  test('parallax que acaba en una app: ni l\'scroll ni step(+1) passen de l\'app', () => {
    const { slideEl } = harnessNav(3);
    const nav = escoltaNav();
    const { ctrl, driver } = cableja(slideEl, { paso: 2, apps: ['App11A'], aspect: '4/3' });
    driver.scrollTo({ top: 3 * CELL }); drena();       // cel·la d'app
    driver.scrollTo({ top: 3.9 * CELL }); drena();     // més enllà (inèrcia): res
    driver.scrollTo({ top: 3 * CELL }); drena();       // el snap la torna a l'app
    expect(ctrl.step(1)).toBe(false);                  // ↓ / roda a l'app: res
    drena();
    expect(nav.deltas).toEqual([]);
    nav.stop();
    ctrl.step(-1); drena();                            // enrere dins del paso
    expect(driver.scrollTop).toBe(2 * CELL);
  });

  // Encàrrec de l'Albert (17/12/2026): «Siguiente paso» surt si es continua
  // baixant després de l'última frase o de l'app.
  describe('seguir baixant al final publica «sistema:parallax-past-end»', () => {
    const roda = (desti, dy, dx = 0) => desti.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, deltaX: dx }));
    const dit = (desti, tipus, y) => desti.dispatchEvent(Object.assign(new Event(tipus), { touches: [{ clientY: y }] }));
    let ara;
    beforeEach(() => { ara = 1000; jest.spyOn(performance, 'now').mockImplementation(() => ara); });
    afterEach(() => performance.now.mockRestore());

    function alFinal(slide = { paso: 1, apps: [] }) {
      const { slideEl } = harnessNav(3);
      const past = jest.fn();
      slideEl.addEventListener('sistema:parallax-past-end', past);
      const { ctrl, driver } = cableja(slideEl, slide);
      const cella = cells(driver).length - 1;
      return { slideEl, ctrl, driver, past, arriba: () => { driver.scrollTo({ top: cella * CELL }); drena(); } };
    }

    test('no abans del final, ni amb la cua d\'inèrcia del gest que hi porta', () => {
      const { driver, past, arriba } = alFinal();
      ara += 5000; roda(driver, 30);
      arriba();
      ara += 400; roda(driver, 12);
      expect(past).not.toHaveBeenCalled();
      ara += 500; roda(driver, 30);
      expect(past).toHaveBeenCalledTimes(1);
    });

    test('amunt o de costat no compta; tornar enrere torna a començar', () => {
      const { ctrl, driver, past, arriba } = alFinal();
      arriba(); ara += 1000;
      roda(driver, -30); roda(driver, 10, 40);
      ctrl.step(-1); drena(); ara += 1000;
      roda(driver, 30);
      expect(past).not.toHaveBeenCalled();
    });

    test('també amb ↓ i amb el dit', () => {
      const { ctrl, driver, past, arriba } = alFinal();
      arriba(); ara += 1000;
      expect(ctrl.step(1)).toBe(false);
      expect(past).toHaveBeenCalledTimes(1);
      dit(driver, 'touchstart', 300); dit(driver, 'touchmove', 290);
      expect(past).toHaveBeenCalledTimes(1);           // un toc que tremola
      dit(driver, 'touchmove', 250);
      expect(past).toHaveBeenCalledTimes(2);
    });

    test('sobre l\'app, quan l\'app ja no pot baixar més', () => {
      const { slideEl, past, arriba } = alFinal({ paso: 2, apps: ['App11A'], aspect: '4/3' });
      arriba(); ara += 1000;
      const iframe = slideEl.querySelector('.parallax-app-slot iframe');
      const doc = iframe.contentDocument;
      doc.write('<body></body>');                      // jsdom no carrega l'app
      iframe.dispatchEvent(new Event('load'));
      const caixa = doc.createElement('div');
      caixa.style.overflowY = 'auto';
      Object.defineProperty(caixa, 'scrollHeight', { value: 400 });
      Object.defineProperty(caixa, 'clientHeight', { value: 100 });
      doc.body.appendChild(caixa);
      const baixa = () => caixa.dispatchEvent(new iframe.contentWindow.WheelEvent('wheel', { deltaY: 30, bubbles: true }));
      baixa();
      expect(past).not.toHaveBeenCalled();             // l'scroll és de l'app
      caixa.scrollTop = 300;
      baixa();
      expect(past).toHaveBeenCalledTimes(1);
    });
  });

  test('la cremallera del ratolí fa un pas per notch, a ritme limitat; el trackpad no s\'intercepta', () => {
    const { slideEl } = harnessNav(5);
    const { driver } = cableja(slideEl, { paso: 1, apps: [] });
    jest.spyOn(performance, 'now').mockReturnValue(1000);
    const notch = (dy) => {
      const e = new WheelEvent('wheel', { deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'wheelDeltaY', { value: -dy * 1.2 });   // múltiple de 120 (Chrome)
      driver.dispatchEvent(e);
      return e;
    };
    expect(notch(100).defaultPrevented).toBe(true);
    drena();
    expect(driver.scrollTop).toBe(CELL);
    notch(100); drena();                               // dins de NOTCH_MS: ignorat
    expect(driver.scrollTop).toBe(CELL);
    performance.now.mockReturnValue(1400);
    notch(100); drena();
    expect(driver.scrollTop).toBe(2 * CELL);
    // Trackpad (wheelDeltaY no múltiple de 120): el navegador fa l'scroll natiu.
    const tp = new WheelEvent('wheel', { deltaY: 37, deltaMode: 0, bubbles: true, cancelable: true });
    Object.defineProperty(tp, 'wheelDeltaY', { value: -111 });
    driver.dispatchEvent(tp);
    expect(tp.defaultPrevented).toBe(false);
    performance.now.mockRestore();
  });

  test('un clic sobre el driver arriba a la frase de sota (hi glissa) o al botó de sota (el prem)', () => {
    const { slideEl } = harnessNav(4);
    const boto = document.createElement('button');
    boto.className = 'paso-badge';
    const premut = jest.fn(); boto.addEventListener('click', premut);
    slideEl.appendChild(boto);
    const { driver } = cableja(slideEl, { paso: 1, apps: [] });
    const frases = [...slideEl.querySelectorAll('.parallax-frases > p')];
    document.elementFromPoint = jest.fn();             // jsdom no l'implementa
    const sota = document.elementFromPoint;
    sota.mockReturnValue(frases[2]);
    driver.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10, bubbles: true }));
    drena();
    expect(driver.scrollTop).toBe(2 * CELL);
    sota.mockReturnValue(boto);
    driver.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10, bubbles: true }));
    expect(premut).toHaveBeenCalledTimes(1);
    delete document.elementFromPoint;
  });

  // CTA de la coda (paso 29): els enllaços viuen dins de les frases, i el
  // driver, que tapa el slide, ha de deixar-los passar quan la frase ja és
  // l'activa — i no abans (les atenuades no s'han llegit encara).
  function ambEnllac(nFrases = 4) {
    const { slideEl } = harnessNav(nFrases);
    const { driver } = cableja(slideEl, { paso: 29, apps: [] });
    const frases = [...slideEl.querySelectorAll('.parallax-frases > p')];
    const a = document.createElement('a');
    a.href = 'https://www.nuzic.org/sistema/';
    a.textContent = 'sistema de Nodos';
    frases[2].appendChild(a);
    const seguit = jest.fn(e => e.preventDefault());
    a.addEventListener('click', seguit);
    document.elementFromPoint = jest.fn().mockReturnValue(a);   // jsdom no l'implementa
    return { slideEl, driver, a, seguit };
  }

  test('clic a un enllaç de la frase ACTIVA: se segueix l\'enllaç', () => {
    const { driver, seguit } = ambEnllac();
    driver.scrollTo({ top: 2 * CELL });                          // frase 2 = activa
    drena();
    driver.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10, bubbles: true }));
    expect(seguit).toHaveBeenCalledTimes(1);
    expect(driver.scrollTop).toBe(2 * CELL);                     // no s'ha mogut
    delete document.elementFromPoint;
  });

  test('clic a un enllaç d\'una frase ATENUADA: hi glissa, no navega', () => {
    const { driver, seguit } = ambEnllac();                      // frase 0 = activa
    driver.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10, bubbles: true }));
    drena();
    expect(seguit).not.toHaveBeenCalled();
    expect(driver.scrollTop).toBe(2 * CELL);                     // hi ha portat
    delete document.elementFromPoint;
  });

  // El driver tapa el slide: el cursor de mà i el :hover dels enllaços (CTA
  // de la coda) els ha de posar el motor, i només a la frase activa.
  test('cursor de mà sobre un enllaç de la frase activa; es refà en canviar de frase', () => {
    const { slideEl } = harnessNav(3);
    const { driver } = cableja(slideEl, { paso: 29, apps: [] });
    const frases = [...slideEl.querySelectorAll('.parallax-frases > p')];
    const enllac = (frase, left) => {
      const a = document.createElement('a');
      a.href = 'https://playnuzic.com/'; a.textContent = 'PlayNuzic';
      a.getClientRects = () => [{ left, right: left + 100, top: 50, bottom: 80 }];
      frases[frase].appendChild(a);
      return a;
    };
    const a0 = enllac(0, 100);        // frase 0 = activa
    const a2 = enllac(2, 300);        // frase 2, encara atenuada
    const mou = (x, y) => driver.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));

    mou(150, 60);
    expect(driver.style.cursor).toBe('pointer');
    expect(a0.classList.contains('is-hover')).toBe(true);

    mou(350, 60);                     // sobre l'enllaç d'una frase no activa: res
    expect(driver.style.cursor).toBe('');
    expect(a0.classList.contains('is-hover')).toBe(false);
    expect(a2.classList.contains('is-hover')).toBe(false);

    driver.scrollTo({ top: 2 * CELL }); drena();   // el punter no es mou; la frase 2 passa a activa
    expect(driver.style.cursor).toBe('pointer');
    expect(a2.classList.contains('is-hover')).toBe(true);

    driver.dispatchEvent(new MouseEvent('mouseleave'));
    expect(driver.style.cursor).toBe('');
    expect(a2.classList.contains('is-hover')).toBe(false);
  });

  test('activar app-reveal des del panell re-cableja el driver amb la cel·la d\'app', () => {
    const { slideEl } = harnessNav(3);
    // Paso sense PRESET (el 2 ja porta app-reveal actiu de fàbrica).
    cableja(slideEl, { paso: 3, apps: ['App11A'], aspect: '4/3' });
    const driver = () => slideEl.querySelector('.parallax-driver');
    expect(cells(driver())).toHaveLength(3);                                    // 3 frases
    lab.setConfig(3, 'app-reveal', { on: true });
    expect(cells(driver())).toHaveLength(4);                                    // 3 + app
    expect(driver().querySelector('.parallax-driver__cell--app')).not.toBeNull();
    lab.setConfig(3, 'app-reveal', { on: false });
    expect(cells(driver())).toHaveLength(3);
    expect(driver().querySelector('.parallax-driver__cell--app')).toBeNull();
  });
});
