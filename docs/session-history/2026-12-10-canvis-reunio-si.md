# Canvis a les apps del SI · reunió del 20/11/2026

Acta que es va omplint. Font: l'«Informe Reunion SI» (Google Doc, reunió del 20/11) i les
decisions de l'Albert del 10/12/2026. El pla complet, amb fitxers i línies, és a
`~/.claude/plans/4-app10-fer-ho-a-totes-floating-matsumoto-of-3d2b0768-e6a3-49fe-97f0-d1bd11014af7.md`.

## Decisions

- **Es fa:**
  - Fase 0: App30 (tooltip i fila d'iT), barres de desplaçament, avís «la app sigue abajo»,
    «Haz scroll» més visible i App20 amb 2 registres.
  - Fase 1: el quadre (editor) alineat amb el plànol, el canvi més important. Pilots a App12
    (N, P) i App15 (iS, iT); després App25, App25B, App20 i App34.
  - Fase 2: la «s» al plànol, i el dau amb silencis a les apps amb notes (App12, App18,
    App19, App20, App32 i App34).
  - Fase 3: App25 i App25B. Notes cromàtiques més clares, graus perduts visibles, i a App25B
    la mateixa memòria que App25 (punt 28).
  - Fase 4: noms de les notes en solfeig a totes les línies sonores, amb una opció per
    consola per amagar-los.
  - Fase 5: component de teclat de piano. Vertical a App10 i App18 (prova), horitzontal de
    2 octaves a App23 i App24.
- **No es fa:**
  - l'esdeveniment pols-nota com a punt;
  - la disposició en tres columnes;
  - el loop d'App16;
  - activar els pasos de fraccions no unitàries;
  - treure el «+» dels iS (es queda: és didàctic).

## Fase 0 (feta, 10/12/2026)

- **0.1, App30 (paso 20)** — `ab3d151f`.
  - La bombolla del numerador i denominador ja no surt de l'iframe:
    `clampHoverBubbleAnchor` a `libs/app-common/fraction-editor.js`, amb tests. Si a dalt no
    hi cap, passa sota el cursor. És compartit per totes les apps amb fraction-editor.
  - La fila d'iTfr continua fent scroll, però sense barra.
- **0.2, barres de desplaçament** — `7ca1fbaa`.
  - Dins del SI (`html[data-embed]`, a `libs/app-common/embed.css`), les barres fan 6 px i
    són transparents. Només apareixen, en menta, amb el ratolí a sobre.
  - Tot va dins de `:where()`, perquè les regles pròpies continuïn manant.
  - Per a Chrome i Safari només hi ha `-webkit-` (des de Chrome 121, `scrollbar-*`
    desactiva el `-webkit-`). Per a Firefox, només les propietats estàndard.
  - A `musical-grid` també s'amaguen a Firefox.
  - **Pendent de comprovar a mà:** les captures de l'eina de navegador no pinten les barres.
- **0.3, avís i «Haz scroll»** — `681603d3`.
  - `armBelowHint` (abans `armAppHint`) a `sistema/js/slides.js` mesura el contingut real de l'app dins de
    l'iframe (same-origin). Sovint el frame té espai buit a sota, i això no ha de comptar.
  - La píndola surt centrada sota l'app i desapareix en fer scroll avall. El clic porta el
    final de l'app just sobre la nav.
  - Al paso 6, l'avís portava els controls d'App12 a la vista; abans quedaven sota la nav.
  - Parallax: el «Haz scroll» és ara una píndola de contrast alt i torna al cap de 5 s
    d'estar aturat (`HINT_IDLE_MS` a `parallax-lab.js`).
- **0.4, App20 (paso 16)** — `9c08e0f7`.
  - El plànol té els registres 4 i 5 (24 files), amb les cel·les de 26 px.
  - Al SI se'n veuen unes 10 files, així que encara fa scroll, però sobre la meitat del
    recorregut d'abans.
  - Queda per afinar la suavitat del seguiment de les notes.

- **0.5, «El texto sigue abajo» en mode vertical** (demanat per l'Albert en revisar la
  Fase 0).
  - A ≤900 px el SI apila l'app i després el text. Quan l'app ja es veu sencera i el text
    encara no, surt la mateixa píndola amb «El texto sigue abajo». El clic porta el text a
    la vista. En escriptori no surt mai, perquè el text va al costat o a sobre de l'app.
  - Els dos avisos van en l'ordre de la pàgina: primer l'app tallada i després el text.
    Si el clic a «La app sigue abajo» deixa text per sota, l'app queda una mica més amunt
    perquè la píndola del text no en tapi el final.
  - El text només queda «vist» si s'hi arriba fent scroll. App23 i App24 creixen amb el
    contingut en mode vertical i, en entrar, ensenyen el text un instant abans
    d'empènyer-lo avall.
  - Corregit de passada: el límit visible es llegeix del `padding-bottom` del body, que
    reserva les barres fixes. A ≤900 px inclou la franja opaca d'enllaços, que abans no
    es comptava: al paso 14 en mòbil l'app quedava tallada 18 px sense avís.
  - Classe `.below-hint` (abans `.app-below-hint`).
  - On surt (proves headless amb Playwright): a 390×844, pasos 4 (text), 14, 25 i 26
    (app); a 768×1024, pasos 21, 23 i 24 (text), 25 i 26 (app). A 1142×685, igual que
    abans.

**Verificació:** `npm test` (1625) i `npm run smoke` (42/42) en verd. Provat al SI amb un
servidor de proves propi a `:8080` (`-c-1`), en Chrome i amb la finestra maximitzada. El
mode vertical (0.5) s'ha provat en headless amb Live Server (`:5500`) a 390×844 i
768×1024: arribada, clic i desaparició, per a tots els pasos amb app.

**Vist i no tocat:** a 390×844 la nav fa 71 px, però la franja d'enllaços es posa a
`--nav-h` (78 px). Entre totes dues queda un forat de 7 px on es veu passar el text.
Ja passava abans.

## Fase 1 · Pilots (10/12/2026, pendents de l'Albert)

Principi de la Nova App (`~/Documents/Nuzic/Nova App/App/docs/construccio/f4a/ui-quadre-superior.md`,
tasques 05 a 07 i 31): cada casella del quadre comença a la `x` on comença l'esdeveniment i fa
l'ample de la seva durada; els buits són caselles «s».

- **Com s'alinea:** l'editor i les seves files fan servir les columnes del `.grid-container`
  del plànol (`grid-template-columns: subgrid`). L'etiqueta va a la columna de la línia sonora,
  i les caselles, a la del plànol, en `repeat(8, 1fr)`, com les cel·les de musical-grid. No hi
  ha cap mida escrita a mà. Mesurat (headless, amb el dau) a 1200, 930, 600 i 358 px d'ample,
  i dins del SI (pasos 6 i 10, escriptori i 390×844): desviació de 0 px.
- **App12 (paso 6):** 8 columnes fixes, una per pols.
  - A la N hi ha la nota o «s» si el pols no en té. A la P hi ha el pols, apagat si no hi ha nota.
  - S'escriu la nota sota el pols i el caret avança sol. «1» espera el segon dígit (2 s), «s»
    és silenci, i esborrar deixa el pols buit.
  - Escriure una altra P mou la nota a aquell pols, i surt «Pulso ya usado» si està ocupat.
  - Les fletxes canvien de columna o de fila, i Tab i Enter passen a la columna següent.
  - Desapareixen les caselles separadores i el marcador de final.
- **App15 (pasos 7 i 10):** cada interval és una casella que comença al pols de la seva nota i
  fa l'ample del seu iT, a totes dues files (iS i iT). Sense ziga-zaga ni separadors.
  - Les caselles per escriure el següent interval van al pols on començarà la nota.
  - Les columnes buides porten una ratlla a cada pols.
  - El silenci («S») es veu en rosa clar.
  - La lògica d'escriure (validacions, avisos, «Longitud completa») no canvia.
- `makeInertCell` ja no el fan servir App12 ni App15; continua a App13 i App14.

**Verificació:** `npm test` (1625) i `npm run smoke` (42/42) en verd. S'ha provat el teclat
(escriure, «1», «15», «s», moure amb la P, fletxes, Tab), el clic al plànol i el play, a
totes dues apps.

**Següent:** quan l'Albert els aprovi, el mòdul compartit (tres geometries) i App25, App25B,
App20 i App34.
