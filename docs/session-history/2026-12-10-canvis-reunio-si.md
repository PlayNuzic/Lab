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

## Fase 1 · Editor alineat amb el plànol (feta, 10/12/2026)

### Pilots: App12 i App15 (aprovats)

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

L'Albert els aprova i hi demana un marc: una casella blanca plena es perdia sobre el blanc de la
pàgina. Ara cada casella té un marc del color de la fila (rosa a la fila de so, groc a la de temps).

### Mòdul compartit: `libs/app-common/aligned-editor.js` (+ `.css`, amb test)

- **musical-grid** (App12, App15, App25, App25B): `alignColumns` i `placeAlignedCell`. L'editor
  és dins del `.grid-container` i en fa servir les columnes (subgrid).
- **plano-modular** (App20, App34): `followPlanoColumns(tira, .plano-matrix-container)`. L'editor
  és fora del plànol, i la tira de cada fila copia les columnes de la matriu i s'hi posa a sota.
  - Es manté sola: plano-modular crea una matriu nova a cada canvi de columnes i el mòdul la
    torna a agafar. També segueix la mida i l'scroll horitzontal del plànol.
  - Si una casella amb el focus no es veu (Tab, fletxes, la casella per escriure després de la
    columna 12), el plànol hi fa scroll i l'editor el segueix.
  - L'etiqueta (N, iT) fa l'ample de la línia sonora, que depèn del contingut (40-66 px). El
    mòdul en dona la mida a la fila (`--aligned-label-w`).
  - Columnes `fr` (App34): la tira copia la plantilla i l'ample exacte de la matriu. Copiant els
    px resolts, que surten arrodonits, es desquadrava fins a 0,5 px amb 72 columnes.

### Les altres apps

- **App25 (paso 27, Nº) i App25B (paso 28, iSº):** una casella per pols, a la columna del pols.
  Fora els separadors i el marcador de final. Els silencis, en el to clar de la fila.
- **App20 (paso 16, N-iT):** cada nota ocupa, a les dues files, les columnes del seu iT. Amb més
  columnes de les que hi caben (compás 7 × 4 = 28), l'editor segueix l'scroll del plànol. La lletra
  de la N («11r6») s'encongeix amb columnes estretes.
- **App34 (paso 21, N-iTfr):** com App20, amb subdivisions (fins a 12·d columnes).
  - **Error corregit:** el play encenia la casella per índex. Quan l'editor tenia un silenci
    que `notes` no tenia (per exemple, en treure la primera nota des del plànol), s'encenia la
    casella que no tocava. Ara s'encén per posició (`data-pulse` i `data-it`).

**Verificació:**
- Alineació mesurada (headless, amb el dau):
  - App25, App25B, App20 i App34 a 1200, 930, 600 i 358-390 px;
  - dins del SI, als pasos 16, 21, 27 i 28, a 1280×800 i 390×844;
  - desviació de 0 a 0,02 px.
- App20 amb 28 columnes i scroll: la desviació es manté a 0, el plànol va fins a la casella per
  escriure i les fletxes porten les caselles amagades a la vista.
- Teclat i play provats a les quatre apps.
- `npm test` (1634) i `npm run smoke` (42/42) en verd.
- Els observadors no fan cap bucle (0 canvis d'estil en repòs).

**Límit vist:** a App34 amb d gran en un mòbil, una subdivisió fa uns 4 px. Una casella d'iT 1 és
tan estreta com la barra del plànol, i el número no hi cap. És el principi portat a l'extrem.

**Ordre d'App34:** l'editor anava sota els botons de play. Corregit després (vegeu la secció
següent).

## Després de la Fase 1 (10/12/2026, encàrrec de l'Albert)

- **App34 i App35 (pasos 21 i 21.5):** l'ordre és plànol → editor → controls, com a les
  altres apps. App35 rep l'editor alineat d'App34.
- **Editors de línia temporal alineats** (App13, App28-31: pasos 8, 19, 19.5, 20, 20.5):
  - cada iT (App13, App30, App31) comença sota el pols o la subdivisió on sona i n'ocupa la
    durada;
  - cada Pfr (App28, App29), que és un punt, va centrat sota el seu punt. S'eixampla fins a mig
    camí dels veïns, sense passar de l'ample d'un valor;
  - fora els separadors i el punt final;
  - `aligned-editor` hi suma `followTimeline`, `placeAtPoint` i `spreadPoints`;
    `createCellSequenceEditor` (libs/pulse-seq), un mode alineat amb `inputAt`.
- **Verificació:**
  - alineació mesurada a 1200, 930, 600 i 390 px i dins del SI (1280 i 390): de 0 a 0,02 px;
  - teclat i play provats a les cinc apps i a App35;
  - `npm test` (1642) i `npm run smoke` (42/42) en verd.
- **Límit vist:** amb denominadors alts en un mòbil, els Pfr seguits d'App28 queden tan junts
  com les etiquetes de la mateixa línia, i el valor no s'hi llegeix.
- **Aleatori (aprovat per l'Albert):** el dau omple sempre fins al final i fa menys silencis
  que notes.
  - Helper compartit `randomRhythm` (`libs/random/sequence.js`, amb test): notes i silencis
    que sumen la longitud exacta. La primera i l'última són notes i mai hi ha dos silencis
    seguits.
  - Aplicat a nou apps: App11A, App12, App13, App15, App20, App25, App25B, App34 i App35.
    - A App12 omple dels pols 0 a «P max» del menú.
    - A App25/25B la densitat del menú fixa la probabilitat de silenci.
    - App13 no té silencis.
    - App20, App34 i App35 ara també en fan (part de la Fase 2).
    - App30/31 ja omplien i no en fan.
  - Verificat: 25 tirades per app amb editor. Totes arriben al final, cap acaba en silenci ni té
    dos silencis seguits, i hi ha uns 0,15-0,26 silencis per nota. 1652 tests i smoke (42/42) en
    verd.
- **Pfr amb un clic (App28 i App29, pasos 19 i 19.5; l'Albert va trobar estranya la casella
  oberta):**
  - fora la casella oberta per escriure;
  - en passar el punter per sobre del lloc d'un Pfr lliure s'hi veu el seu valor en fantasma, i
    un clic l'hi posa, igual que un clic a la línia;
  - cada lloc és del seu Pfr: també compta el tros d'un lloc lliure tapat per una casella veïna
    eixamplada, i en un mòbil es pot posar un Pfr entre dos de posats;
  - els que ja hi són es poden reescriure o esborrar escrivint, com abans;
  - `aligned-editor` hi suma `pickPointOnTrack`; `createCellSequenceEditor`, `aligned: true`
    (mode alineat sense input);
  - verificat a 1000 i 390 px i al SI (1280 i 390): clic, lloc del mig, edició, dau i play, sense
    errors. 1660 tests i smoke (42/42) en verd;
  - el text del paso 19 encara diu «apuntamos la secuencia» (els textos del SI queden fora).
- **Caselles que seleccionen el valor en entrar-hi (11/12/2026, totes les apps):** l'Albert
  trobava confús que, en entrar a una casella, el número que hi havia no quedés seleccionat i el
  que s'escrivia s'hi afegís.
  - Dues causes. A Safari, el clic hi deixava el cursor i desfeia la selecció de l'editor
    («0.3» + «4.2» → «04.2.3»). I els camps numèrics (BPM, fracció, Lg, V, T, cicle, compàs,
    nota de sortida, registre) no seleccionaven res a cap navegador (BPM «60» + «120» →
    «61200»).
  - Mòdul nou `libs/app-common/select-on-entry.js` (amb test), activat per a totes les apps des
    de `renderApp`: el clic que entra a una casella en selecciona tot el valor i el doble clic
    també; un segon clic dins de la casella activa hi posa el cursor. Les seqüències de polsos
    d'App2/4B/5 (contenteditable) no hi entren.
  - Verificat a Chromium i WebKit (instal·lat el WebKit de Playwright): 17 camps de 12 apps,
    amb clic i doble clic, i dins del SI (paso 19). 1668 tests i smoke (42/42) en verd.

## Fase 2 · Silencis (feta, 11/12/2026)

- **La «s» al plànol, a totes les apps que en tenen:** cada silenci porta una «s» blava, centrada
  just a sobre de la seva línia discontínua i a les mateixes columnes que la «s» de l'editor. N'hi
  ha una per silenci, encara que duri diversos polsos. Pilots aprovats per l'Albert: App12, App15
  i App34.
  - musical-grid (App11, App11A, App12, App15, App25, App25B): `.rest-start` (+ `--rest-span`) a
    la primera cel·la del silenci.
  - plano-modular de cel·les (App19, App20): `markRestCells`/`clearRestCells` (plano-grid.js,
    amb test); la «s» és un fill de la cel·la, perquè el seu `::after` és el del hover.
  - línies de silenci (App32-35): la «s» al `::after`. La regla de la línia, que era repetida a
    les quatre apps, passa a `plano-modular.css`, amb les ratlles al `::before` perquè la «s» no
    surti mig transparent.
- **Silencis que no es dibuixaven:**
  - App12: els polsos buits del dau (l'editor hi posava «s», el plànol res);
  - App11: cada pols sense nota, quan l'usuari posa notes i mentre sona l'aleatori (surten a
    mesura que sonen, com les notes); `markRests` a `plano-cells.js`, amb test;
  - App11A: els silencis que ja generava el dau, quan els toca sonar;
  - App19: cada pols sense nota.
- **App25B:** fora la regla rosa dels silencis, que no es pintava mai (la tapava el tema) i en
  feia la línia més pàl·lida que a App15 i App25.
- **Dau amb silencis** (`randomRhythm`): App18 (passos sense so), App19 (un pols per nota), App32
  i App33 (afegida per l'Albert; forats entre notes, com App34). App12, App20 i App34 ja en feien.
- **Verificació:** captures a 1100 i 390 px; 25 tirades per app d'App18, App19, App32 i App33
  (totes omplen fins al final, comencen i acaben en nota, cap té dos silencis seguits, de 0,08 a
  0,18 silencis per nota, i a App19 cada silenci té la seva «s»); App11, App11A i App18 provats
  sonant; dins del SI (pasos 6, 15, 16, 21, 27 i 28, a 1280 i 390) sense errors. 1674 tests i
  smoke (42/42) en verd.
- **Vist:** dins del SI, els pasos 7 (App15) i 17 (App32) no ensenyen el dau; allà la «s» surt
  amb els silencis que fa l'usuari.

## Fase 3 · Escales, App25 i App25B (feta, 14/12/2026)

Punts 27 i 28 de la reunió: «Notas fuera de la escala en un color más claro, y hacer visible qué
pasa al cambiar a una escala con menos grados» i «Al cambiar de escala desaparecen notas agudas».

- **Notes fora de l'escala més clares (App25):** les notes ±N tenen el rectangle pàl·lid i el
  número apagat (també en mode fosc); quan sonen, el blau sòlid de sempre. El silenci que segueix
  una d'aquestes notes va a la seva fila, que és apagada; ara la línia i la «s» s'hi veuen com a
  les altres. App25B no té notes fora de l'escala (els clics a files apagades no fan res).
- **Què passa en canviar d'escala (App25 i App25B):**
  - un avís breu sota la pastilla d'Escala: «Pentatónica no tiene los grados 5 y 6: pasan a
    silencio y vuelven con una escala que los tenga.» / «Vuelven los grados 5 y 6.» A App25B:
    «En Pentatónica, 3 notas no caben en el plano: pasan a silencio y vuelven con una escala de
    más grados.» / «Vuelven 3 notas.»;
  - la casella de l'editor d'un silenci que guarda una nota en mostra el valor entre parèntesis:
    «(6)», «(+5)» a App25; l'iSº, «(+4)», a App25B. Al plànol hi ha el silenci de sempre;
  - escriure al pols (també «s»), clicar-hi al plànol, esborrar-lo, el dau i el reset n'obliden
    la nota guardada. Abans, el dau i els clics al plànol deixaven notes guardades velles, que
    tornaven en un canvi d'escala posterior.
- **App25B, punt 28 (decidit: com App25):** els graus absoluts es mantenen (els iSº no canvien) i
  una nota que queda per sobre del plànol passa a silenci, es guarda i torna amb una escala on hi
  cap. Fora el `Math.min(noteIndex, 19)`, que l'amuntegava a la fila de dalt mentre sonava fora
  del plànol. La regla d'abans (perdre el grau si `grau % llargada vella ≥ llargada nova`) també
  se'n va: amagava notes que hi cabien i en deixava d'altres fora del plànol.
- **Tooltip compartit (`info-tooltip.js`):** un `show()` nou torna a comptar el temps de
  l'`autoRemoveDelay`. Abans, el temporitzador de l'avís anterior tallava el nou abans d'hora.
  Amb test.
- **Verificació:** Major → Pentatònica → Major (App25) i Cromàtica → Pentatònica → Cromàtica
  (App25B), amb captures a 1100 i 390 px i en mode fosc; edició d'una casella «(6)», clic al
  plànol en un pols guardat, dau i play sense errors; dins del SI (pasos 27 i 28, a 1280 i 390)
  l'avís queda dins de l'iframe. 1675 tests i smoke (42/42) en verd.
- **Fora d'abast (textos del SI):** el tip del paso 27 encara explica la memòria dels graus
  perduts; ara ho diu l'app.

## Errors i avisos (14/12/2026, encàrrec de l'Albert després de la Fase 3)

L'Albert demana tres coses: un avís per passar de paso amb la fletxa, un avís de scroll dins de
les apps dels pasos 15 i 16, i arreglar els errors del paso 16 que surten a dues gravacions de
pantalla.

- **«Siguiente paso» (SI, `sistema/js/slides.js` + `css/slides.css`):** fora dels parallax,
  l'scroll no canvia de paso. Quan ja s'ha vist tot el paso (cap avís «… sigue abajo» pendent) i
  fa 8 s que s'hi és, surt una píndola «Siguiente paso ›» a sobre de la fletxa de la nav, i la
  fletxa s'il·lumina. El clic a la píndola també avança.
  - Al paso 2 (parallax que acaba en una app) surt en arribar a l'app.
  - Queda per sobre de la franja d'enllaços i del botó «Diario» dels testers.
  - Quan la persona ja fa servir la nav per avançar (fletxa ›, →, barra de progrés o índex), no
    surt més en aquella visita. Clicar la píndola no compta: hi pot tornar a sortir.
- **«Haz scroll» al plànol (App19 i App20, pasos 15 i 16):** `createScrollHint` a
  `libs/plano-modular/plano-scroll.js` (amb test). Una píndola a baix del plànol diu «Haz scroll:
  hay más registros» i hi afegeix «y pulsos» quan també n'hi ha més a la dreta (compás × compases
  > 12). Marxa amb el primer scroll de la persona (roda, trackpad, dit o barres) i amb els spinners
  de registre. Els scrolls automàtics no compten. No agafa clics.
  - Uns px de més no compten: el plànol sobresurt 13-17 px perquè l'ample de columna es calcula
    abans que surti la barra vertical (ja passava). Cal que s'amagui gairebé una fila o una columna
    sencera.
- **Paso 16 (App20), errors de les gravacions:**
  - **La nota que esperava la «r» es perdia:** escriure «1» a la N i passar a l'iT abans dels 4 s
    cancel·lava l'espera. La N es quedava amb «1», l'iT amb «3», i al plànol i al play no hi havia
    res. Ara cada fila té la seva espera, i sortir de la casella llegeix el que hi ha escrit. Una N
    sense registre es reescriu sencera («1» → «1r4»), perquè es vegi quin registre ha agafat.
  - **Valors fantasma:** esborrar el text d'una casella per escriure no en treia el valor. Una iT
    esborrada s'aplicava a la nota següent (5r4 amb iT 2). Ara el que es veu escrit és el que compta:
    esborrar el text en treu el valor, i si l'editor es redibuixa, els valors pendents continuen a
    la seva casella.
  - **No es podia esborrar una nota escrivint:** buidar la casella N o iT d'una nota i sortir-ne la
    tornava a posar. Ara la treu, com un clic sobre la nota al plànol: al mig en queda un silenci
    (les notes següents no es mouen) i al final desapareix.
  - **El focus saltava a l'iT de la nota següent** quan l'última dada entrada havia estat la N. Ara,
    després de desar una nota, sempre va a la N; si hi ha una N pendent, va a la iT.
  - **Longitud amb un número vell:** aturar el play dins dels 150 ms següents a un pols deixava el
    pols (3, 4) en lloc del total (12). Ara un pols que arriba després d'aturar no pinta res. App19
    (paso 15) tenia el mateix error i també s'ha arreglat.
- **Verificació:**
  - Els cinc errors reproduïts abans i comprovats després (Playwright, App20 sola):
    - nota «1» + iT;
    - iT esborrada;
    - buidar l'última nota i la del mig;
    - aturar a 0, 60 i 120 ms d'un pols;
    - casos límit: Tab, sortir cap a fora sense prendre el focus, «1r» a mitges, registre fora de
      rang, iT pendent en editar una nota anterior.
  - Play amb el dau a App19 i App20.
  - Avisos dins del SI a 1280×800 i 390×844: pasos 15 i 16, paso 2 (parallax amb app), paso 7
    (parallax sense app: no surt), testers amb «Diario».
  - `npm test` (1681) i `npm run smoke` (42/42) en verd.
- **El mateix arreglament a App34, App35 (paso 21) i App15 (pasos 7 i 10)**, encàrrec de
  l'Albert del mateix dia:
  - **App34 i App35** (N sense registre, 0-11 o S): tenien l'editor idèntic, i ara tornen a ser
    idèntics. S'hi aplica tot el d'App20:
    - cada fila té la seva espera (només el «1» de la N espera, per si és 10 o 11);
    - sortir de la casella llegeix el que hi ha escrit;
    - esborrar el text en treu el valor pendent, i els pendents es veuen després de redibuixar;
    - el focus va a la N després de desar;
    - buidar una casella desada treu la nota com un clic al plànol: al mig en queda un silenci,
      al final desapareix.
    - «12» a la N avisa «Nota 12 fuera de rango (0-11)».
  - **App15** (iS-iT): l'iS ja comptava en escriure'l (només el salt esperava el 2n dígit), així que
    la nota «1» no es perdia. Sí que hi havia:
    - **valors fantasma:** un iS o un iT esborrats es desaven amb el valor següent;
    - **pendents amagats:** desapareixien en redibuixar;
    - **el salt del focus a l'iT** de l'interval següent;
    - **no es podia esborrar una nota escrivint.**

    Ara buidar una casella desada treu la nota. Les notes següents es queden a la seva altura i
    l'iS que hi arriba es recalcula, perquè l'iS és relatiu. Al mig en queda un silenci i al final
    desapareix.

    Un iS o un iT pendents que ja no hi caben després d'editar un interval anterior es descarten.
    Enter o Tab a l'iS cancel·len l'espera.
  - **Verificació:** Playwright a App34, App35 i App15 soles.
    - Casos comprovats: nota «1» + iT, valors esborrats, «10», «12», sortir cap a fora, buidar
      la del mig i l'última, el focus després de desar, S + iT, i pendents visibles en editar una
      anterior.
    - `npm test` (1681) i `npm run smoke` (42/42) en verd.
- **L'scroll ja no canvia mai de paso** (encàrrec de l'Albert del mateix dia, en dos passos:
  «Només s'ha de poder amb el menú de navegació o fletxes de teclat», i després «Entre el pas 1 i
  2 encara es pot passar amb scroll»).
  - **Abans:** l'scroll després de l'última frase d'un parallax entrava al paso següent (7 → 8,
    11 → 12, 17 → 18, 22 → 23, i 1 → 2). Al paso 2, que acaba en una app, ja no ho feia. La roda
    o ↑ a la primera frase tornaven al paso anterior.
  - **Primer intent** (`90dba203`): treure la sortida només cap als pasos amb app. Deixava passar
    l'1 → 2.
  - **Ara** el driver de `parallax-lab.js` ja no té cel·la de sortida, i `step()` torna `false` a
    totes dues fronteres. S'han eliminat:
    - `navega()` i l'esdeveniment `sistema:nav` (amb el seu listener a `slides.js`);
    - `scrollExitAllowed()` i l'opció `sortida` de `wire()`.

    Ni la roda, ni el trackpad, ni el tàctil, ni ↑/↓ canvien de paso, endavant o enrere. Entre
    pasos, només la nav (‹ ›, índex) o ← →. El parallax de recanvi de `slides.js` (`wireParallax`)
    fa el mateix.
  - **«Siguiente paso»:** surt a l'última cel·la de tots els parallax (l'última frase o l'app).
  - **Guia «Cómo navegar»:** la frase de sortida dels parallax passa de «Después de la última,
    sigue bajando y entra el paso siguiente; si acaba en una app, pulsa ›» a «Al final, pulsa ›
    para pasar al paso siguiente».
  - **Verificació:**
    - Al SI, a 1280×800:
      - Endavant, a l'última frase dels pasos 1, 2, 7, 11, 17 i 22: amb la roda del ratolí, el
        trackpad, l'scroll natiu fins al fons i ↓ es queden al paso. Surt la píndola i → hi passa.
      - Enrere, a la primera frase del paso 7: amb la roda, el trackpad i ↑ s'hi queda. ← torna al
        paso 6.
    - A 390×844, la píndola no surt a la primera frase i sí que surt al final.
    - Tests de `parallax-lab.test.js` reescrits per a la regla nova (19).
    - `npm test` (1680) i `npm run smoke` (42/42) en verd.
- **«Siguiente paso» sempre als pasos 1 i 2** (encàrrec de l'Albert del mateix dia).
  - Abans, l'avís deixava de sortir tota la visita un cop la persona feia servir la nav. Qui
    premia › al paso 1 ja no el veia al 2.
  - Ara, fins al paso 2 (`NEXT_HINT_ALWAYS_UNTIL`; inclou l'1.5 si el capítol és actiu), surt
    sempre al final.
  - A partir del 3, com abans: només fins que la persona fa servir la nav.
  - **Verificació:**
    - A 1280×800 i 390×844: s'ha provat el paso 1 → › → paso 2. Al final del 2 la píndola surt.
      Als pasos 3 i 4 ja no surt.
    - Si la visita comença al paso 3, sí que surt.
    - `npm test` (1680) i `npm run smoke` (42/42) en verd.
- **App25B (paso 28), avís en clicar fora de l'escala** (15/12/2026).
  - Abans, un clic al plànol en una fila fora de l'escala (`·`) no feia res i no deia per què.
    App25 ja avisava amb un tooltip.
  - Ara diu el mateix que App25: «Solo se permiten notas de la escala».
  - **Decisió de l'Albert:** App25 i App25B no deixen posar notes fora de l'escala, així que el
    color clar de la Fase 3 per a aquestes notes rarament es veurà. Es queda així.
  - **Verificació:**
    - Playwright a App25 i App25B soles: el clic a la fila d'un semitò fora de l'escala mostra
      l'avís, i el clic a un grau posa la nota.
    - `npm test` (1680) i `npm run smoke` (42/42) en verd.
- **App25 i App25B, l'Enter tapava l'avís bo** (15/12/2026).
  - **Abans:** l'editor llegeix el valor sol quan ja no pot ser més llarg («+2», «3»…). L'Enter
    de costum que venia després queia en una casella buida, i allà sempre sortia l'avís general:
    - App25: «Grado: 0-6; usa ±N, 0r4/0r5 o s para silencio»;
    - App25B: «iSº: usa ±N…».
  - **Conseqüència:** a App25, «+2» en Major mostrava un instant «Esa alteración cae en otro grado
    de la escala» i de seguida l'avís general el tapava. Després d'un valor bo («+0», «3»), l'avís
    general sortia a la casella següent com si fos un error.
  - **Ara:** Enter o Tab en una casella buida no fa res. Els avisos de cada error es mantenen.
  - **Verificació:**
    - Playwright a App25: «+2» deixa l'avís de l'alteració; «+0» i «3» es desen sense avís;
      «9» → «Grado: 0-6».
    - Playwright a App25B: «+2», «-1» i «+9» es desen sense avís.
    - `npm test` (1680) i `npm run smoke` (42/42) en verd.

## Fase 4 · Noms de les notes a les línies sonores (feta, 17/12/2026)

- **Què es veu:** una franja a l'esquerra dels números amb el nom de cada nota, en solfeig amb
  sostinguts (do, do♯, re…). Surt a totes les apps del SI amb línia sonora.
- **Format (decisió de l'Albert, 17/12/2026):** els noms van a l'esquerra dels números, alineats
  des de l'esquerra, dins d'un rectangle d'un rosa una mica més fosc (`--nuzic-pink-soft`,
  `#ffd3e1`). La primera proposta els posava a la dreta, al lloc del guió. Els números es queden
  com eren, amb els dos guions.
- **El nom és el de l'altura real.** A App23, App24, App25 i App25B segueix la transposició: amb
  transposició 2, el grau 0 diu «re». Les files «·» no porten nom, i App18 no en té fins que
  s'hi tria un registre.
- **Amagar-los:** `nuzicNoteNames(false)` a la consola, i `nuzicNoteNames(true)` per tornar-los a
  ensenyar. Es recorda en aquell navegador. Escrit a la pàgina del SI val per a totes les apps
  (l'esdeveniment `storage` arriba als iframes, que són same-origin).
- **Codi:**
  - Mòdul `libs/app-common/note-names.js`, amb test. El criden `soundline.js`, `musical-grid.js` i
    `plano-grid.js` quan pinten la línia. L'escala i la transposició són úniques per document
    (`setNoteNamesScale`), així sobreviuen quan l'app refà la línia.
  - Canvis respecte del pla: la franja és un element propi, no un `<span>` dins del número (les
    apps reescriuen el número i l'esborrarien). La funció de consola és al mateix mòdul i no a
    `embed-mode.js`, perquè el SI també el carrega.
  - Estil a `nuzic-theme.css`. L'amplada (`--note-names-w`) surt de la mida del nom. Als plànols, la
    columna de la línia sonora creix aquesta amplada (uns 31 px en horitzontal i 25 en vertical). A
    les línies soltes, la franja surt cap a l'esquerra i els números no es mouen.
  - App21-24: el contenidor retallava amb `overflow: hidden`. Ara retalla amb `clip-path`, que deixa
    sortir la franja i segueix tapant els rectangles de nota que sobresurten per la dreta.
  - Les capçaleres «N» i «Nº» queden només sobre els números.
- **Verificació** (Playwright, al SI, 1280×800 i 390×844, 15 passos a cada mida):
  - Cada nom és a l'alçada del seu número, cap nom no es talla i no hi ha scroll horitzontal nou.
  - L'editor comença a la mateixa columna que el plànol (App12, App15, App20, App25, App25B, App34).
  - Amb els noms amagats, la geometria és idèntica a la de la versió anterior.
  - Transposició a App23, App24, App25 i App25B, canvi d'escala a App24, App25 i App25B, registre
    d'App18, play a App10 i App21, i paso 2 (App11A dins del parallax).
  - Consola del SI i de l'iframe, recàrrega i canvi d'app.
  - `npm test` (1693) i `npm run smoke` (42/42) en verd.
- **♯ o ♭ segons l'escala i la transposició** (decisió de l'Albert, 17/12/2026: la regla de la Nova
  App, `ARQUITECTURA.md` §12, D-0105, D-0110 i D-0111). Val a App21, App23, App24, App25 i App25B:
  - Les notes de l'escala s'escriuen com diu l'armadura, una lletra per grau: amb transposició 1,
    «re♭», i amb 6, «mi♯» i no «fa». La menor natural fa servir l'armadura de la seva major.
  - Les de fora, amb do, van amb bemolls. Amb una altra tònica, amb el signe que més surt a
    l'escala; en un empat, sostinguts amb re, mi, fa♯, sol, la i si, i bemolls amb la resta.
  - Tonos, Cromática, Octatónica i Hexatónica no tenen armadura: s'escriuen nota a nota, com ja
    feia el pentagrama («com a l'app web», diu la Nova App).
  - Les apps sense escala continuen amb sostinguts.
  - La taula d'armadures del Lab i la de la Nova App són idèntiques (comparades per codi).
  - Codi: `getNoteSpelling(scaleId, root)` a `libs/scales/index.js`. L'escriptura nota a nota hi ha
    vingut de `notation/helpers.js`, que la reexporta: la franja no ha de carregar VexFlow.
  - Verificació: la franja escriu el mateix que el pentagrama a les 10 escales × 12 transposicions
    (amb test), i al SI, a les dues mides, cap nom tallat ni a una altura que no és la seva.

## «Siguiente paso» als parallax: en continuar baixant (17/12/2026)

Encàrrec de l'Albert: en acabar un parallax, la píndola i la fletxa il·luminada han de sortir si es
continua fent scroll cap avall després de l'última frase o de l'app.

- **Abans:** sortien en arribar a l'última cel·la (passats 8 s al paso) i, a partir del 3, només si
  la persona encara no havia fet servir la nav.
- **Ara, als pasos 1, 2, 7, 11, 17 i 22:** arribar al final no les fa sortir. Surten amb el primer
  gest de baixar (roda, trackpad, dit o ↓), sempre, també si ja s'ha fet servir la nav. Marxen en
  tornar enrere. El 29 és l'últim paso i no en té. `NEXT_HINT_ALWAYS_UNTIL` desapareix.
- **La resta de pasos, igual:** als 8 s, quan ja s'ha vist tot, fins que es fa servir la nav.
- **Codi:** `parallax-lab.js` publica `sistema:parallax-past-end` i `slides.js` l'escolta.
  - Els primers 800 ms al final no compten (`FINAL_REPOS_MS`): la cua d'inèrcia del gest que hi
    porta encara envia roda.
  - Sobre l'app del paso 2, els gestos s'escolten dins de l'iframe, i només compten si l'app ja no
    pot baixar més.
- **Verificació:** Playwright a 1280×800 i 390×844, tots els parallax amb roda i ↓; dit real als
  pasos 1 i 2; un sol flick fins al final no la fa sortir i el següent sí. Tests nous a
  `parallax-lab.test.js` (4).
- **Paso 2, també amb el Play** (18/12/2026). L'Albert hi veia que, del 2 al 3, no sortia l'avís ni
  s'il·luminava ›: a l'app, ningú fa scroll. Ara, prémer el Play de l'App11A fa sortir la píndola i
  la fletxa. `embed-mode.js` ja enviava `app:play` (per a l'analítica) i `slides.js` l'escolta als
  parallax. Si es puja a les frases, marxa; en tornar a l'app, torna a sortir.
  - Verificació (Playwright, 1280×800 i 390×844): en arribar a l'app no surt; en prémer el Play,
    sí; ↑ l'amaga i ↓ la torna; el clic porta al paso 3; el paso 1 no canvia.
  - **Correcció:** a les proves de l'Albert el Play no la feia sortir. Al seu navegador, el panell
    de tweaks té desada una configuració del paso 2 amb l'app a la frase 8 (el codi diu 10): l'app
    hi surt a la penúltima cel·la i només es comptava el Play a l'última. Ara compta mentre l'app
    es veu. Provat amb totes dues configuracions, a les dues mides.

## Fase 5 · Teclat de piano (feta, 18/12/2026)

- **Què es veu:** un teclat de piano amb una tecla per semitò, alineat amb la línia sonora. Les
  negres ocupen just la fila del seu número i les blanques s'allarguen fins a mitja negra a cada
  costat, com en un piano real (do, mi, fa i si fan 1,5 files; re, sol i la, 2).
  - **App10 (paso 4):** vertical, a l'esquerra dels noms de les notes. Clicar una tecla fa el
    mateix que clicar el número: sona i s'il·lumina. La introducció cromàtica i el Play premen les
    tecles alhora que sonen.
  - **App18 (paso 14):** igual, amb les 13 files. Es refà amb la línia a cada canvi de registre
    (el registre sempre va de do a do, així que el dibuix és el mateix). Sense registre no sona,
    com els números. El pla deia «de prova, potser només un tros»; l'Albert el deixa sencer
    (21/12/2026).
  - **App23 i App24 (pasos 25 i 26):** horitzontal, de do4 a si5, sota el pentagrama i de la mateixa
    amplada. S'hi il·luminen les 8 notes que mostra el pentagrama, que es mouen amb la transposició
    i, a App24, amb el canvi d'escala. Els dos Play premen la tecla de cada nota.
- **Colors:** les notes de l'escala, en rosa clar (les negres, en rosa); la nota que sona, en blau,
  el color que ja fa servir la línia sonora. Les tecles blanques i negres no canvien amb el tema.
- **Codi:** mòdul `libs/app-common/piano-keyboard.js` (+ `.css`), amb test.
  `createPianoKeyboard({ container, low, high, orientation, onKeyClick })` torna `setLit`, `press`,
  `release`, `setRange` i `destroy`. Posicions en %, com la línia sonora. Penjat de `.soundline`, es
  posa sol a l'esquerra dels noms (`--note-names-w`). A App23 i App24 el crea `renderPentagram()`,
  que ja es crida a cada transposició, canvi d'escala o resize: així l'amplada i les notes
  il·luminades no es poden desfasar del pentagrama.
- **Verificació** (Playwright, al SI, 1280×800 i 390×844):
  - Cada tecla és a l'alçada del seu número, a App10 i App18 (també amb registre).
  - Clic a App10 i App18, introducció d'App10 (les 12 tecles), Play d'App23 i App24.
  - Transposició a App23 i App24, i canvi d'escala a App24 (menor harmònica).
  - El teclat fa la mateixa amplada que el pentagrama i cap a les dues mides.
  - Cap error a la consola. `npm test` (1716) i `npm run smoke` (42/42) en verd.
- **Correcció, paso 26 (18/12/2026):** a la pantalla de l'Albert (~1830×1000) l'App24 quedava
  tallada: la Transposición per dalt i el teclat per baix. Al SI, l'iframe d'App24 fa 700 px
  d'alçada com a molt, i la columna dreta creix amb l'amplada: amb el teclat, a partir de ~1600 px
  li faltaven fins a 86 px. Ara el selector d'escales (que ja feia scroll) ensenya menys escales
  quan no hi cap (6 a 1830, abans unes 8) i el teclat s'enganxa al pentagrama, també a App23.
  A 1536 o menys es veu igual que abans. Comprovat de 1024 a 2560 i a 390: res tallat.

## Després de la Fase 5 (21/12/2026, encàrrec de l'Albert)

- **App18 (paso 14): el Play canviava el registre.** Si encara no hi havia seqüència, el Play la
  generava amb la funció del dau, que des del juliol tria sempre un registre nou. Ara el Play la
  genera amb el registre triat; el dau el continua canviant. No venia del teclat.
- **App19 (paso 15) a 2 registres**, com App20: el 4 i el 5 (24 files), amb les cel·les de 26 px.
  El botó Registro, el dau i la pantalla inicial queden en 4-5.
- **Seguiment vertical més suau en fer Play** (App19 i App20). Abans, quan una nota sortia de la
  vista, es feia un salt mínim de 300 ms un pols abans, que la deixava a la vora (i la següent tornava
  a moure-ho). Ara (`planFollowScroll`, `libs/plano-modular/plano-scroll.js`, amb test):
  - la vista només es mou quan una nota no hi cabria, i llavors centra el grup de notes que venen i
    hi caben juntes;
  - el moviment comença just després de la nota anterior (fins a 2 polsos abans) i dura fins que
    sona la nota (un pols, 540 ms a 100 BPM);
  - si la primera nota no es veu, la vista hi va d'un salt en prémer Play, com la línia de temps,
    que torna al pols 0.
  - Amb seqüències del dau, a la mida de cada pas al SI: la meitat de moviments, aproximadament, i
    menys canvis de sentit (p. ex. App20 a 1280: de 7,2 a 4,2 moviments per tirada).
- **Verificació** (Playwright, al SI, 1830×1000, 1280×800 i 390×844): App18 manté el registre en fer
  Play; App19 i App20 amb 24 files i Registro 4-5; tres tirades del dau a cada app i mida, cada nota
  es veu quan sona i la vista no tremola. `npm test` (1723) i `npm run smoke` (42/42) en verd.
- **Barres de desplaçament, comprovació a mà (21/12/2026).** L'Albert ho ha mirat a Safari i Firefox:
  - Dins de les apps gairebé mai no hi ha scroll amb l'app tal com s'obre. Només n'hi ha al plànol
    dels pasos 15 i 16 i a la llista d'escales del 26, que tenen barra visible a propòsit, i al paso 13
    en pantalles petites. Els pasos 6 i 20 no en tenen.
  - El que sí fa scroll és la pàgina del SI, i la seva barra (la del navegador) sortia en desplaçar el
    text. **Decisió de l'Albert:** fina (6 px) i en menta, i només mentre es desplaça, igual a Mac i a
    Windows. `sistema/css/tokens.css` (espai reservat amb `scrollbar-gutter: stable`, perquè la
    pàgina no es mogui entre pasos) i `sistema/js/slides.js` (`html.is-scrolling` fins a 0,9 s després
    de l'últim scroll).
  - Verificació: a Chromium la barra no es veu, surt en desplaçar i marxa després (captures). A WebKit
    la classe funciona igual, però les captures no pinten barres. L'Albert ho ha comprovat a Safari i
    Firefox (21/12/2026): surt en menta en fer scroll.

