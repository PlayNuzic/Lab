# SESSION_STATE

## Tasca activa (no és codi del Lab)

**Mapa arquitectònic global de Nuzic/PlayNuzic** (encàrrec de direcció, 2026-09-21).
No toca cap fitxer del repo. L'estat de represa, les fases i els dossiers de recerca
viuen FORA del repo (és públic): `~/Documents/Nuzic/Mapa Nuzic/ESTAT.md` — llegeix-lo
primer i continua per la primera fase no tancada.
Estat a 05/10/2026: publicat al servidor de Nuzic; els canvis es fan a la còpia del seu repositori (procediment a ESTAT.md, «Publicar canvis»). Pendent de més comentaris de l'Albert.

## Codi del Lab

Tasca activa: **Canvis de la reunió del SI del 20/11** (2026-12-10), en curs. Acta que es
va omplint, amb les decisions de l'Albert i el pla per fases:
`docs/session-history/2026-12-10-canvis-reunio-si.md`. Fase 0 feta (App30, barres,
avisos «la app / el texto sigue abajo», «Haz scroll», App20 a 2 registres). Fase 1 feta:
editor alineat amb el plànol (mòdul `libs/app-common/aligned-editor`) a App12, App15, App25,
App25B, App20 i App34. Després: App34/35 amb l'editor just sota el plànol (App35 alineat) i
editors de línia temporal alineats (App13, App28-31) i el dau que omple fins al final amb menys
silencis que notes (`libs/random/sequence.js`, a nou apps), i els Pfr d'App28/29 es posen amb
un clic a la fila (sense casella oberta), i el clic que entra a una casella en selecciona el
valor (totes les apps). Fase 2 feta (11/12/2026): la «s» dels silencis al plànol a totes les
apps i el dau amb silencis a App18, App19, App32 i App33. Fase 3 feta (14/12/2026): App25 i
App25B (notes fora de l'escala més clares, avís i «(6)» en canviar d'escala, App25B sense notes
amuntegades). Després (14/12/2026): avís «Siguiente paso» al SI, «Haz scroll» al plànol (App19,
App20) i errors de l'editor d'App20 del paso 16, també arreglats a App34, App35 i App15. L'scroll
ja no canvia mai de paso (tampoc entre parallax): només la nav o ← →. Fase 4 feta
(17/12/2026): noms de les notes a l'esquerra dels números a totes les línies sonores
(`libs/app-common/note-names.js`; `nuzicNoteNames(false)` a la consola els amaga), amb ♯ o ♭ segons
l'escala i la transposició, com a la Nova App. Fase 5 feta (18/12/2026): teclat de piano
(`libs/app-common/piano-keyboard.js`) a App10 i App18 (vertical, a l'esquerra dels noms) i a App23
i App24 (horitzontal, sota el pentagrama, amb l'escala il·luminada). Totes les fases del pla fetes.
Després (21/12/2026): App18 manté el registre en fer Play, App19 a 2 registres i seguiment vertical
més suau en fer Play a App19 i App20 (`planFollowScroll`, libs/plano-modular).

Tasca anterior, també oberta: **Retocs a les apps del SI** (2026-09-30), en curs. Acta que es va
omplint: `docs/session-history/2026-09-30-retocs-apps-si.md`. Fet: App9 (paso 3),
pastilla de BPM visible; App11A (paso 2), tempo aleatori 80-150; App11 (paso 5), botó de reset i tips; tooltips en català → castellà (App14, 15, 20, 30, 31); paso 2 sense sortida per scroll; previsualitzacions que sonaven al pols 0 (Safari) i so en treure notes (App12, 25, 25B) — validat a Safari (2026-10-05); errors del test P2-02: dues notes al mateix pols (App11), caselles separadores que agafaven el focus (App12-15) i avís «Ajustado» d'App14 (2026-11-13).

Última tasca completada: **Arnès de Claude Code** (2026-09-29), tancada del tot: Lab
(https://github.com/PlayNuzic/Lab/pull/1, i `9eb3905` des del Mac per un `.DS_Store` a
`.claude/skills/`) i Alberton-projects
(https://github.com/Alberton-projects/alberton_devices-for-live/pull/1,
https://github.com/Alberton-projects/alberton_mcp-for-live/pull/1), totes fusionades amb la
CI en verd. Acta: `docs/session-history/2026-09-29-arnes-p1-hooks.md`.

Anterior: **Pre-test del test d'usuari: guia, Zoom, Google Forms (script),
segments de Clarity, guions v5 per passos i guió del pre-test PP-01** (2026-09-23), sense
canvis de codi. Acta:
`docs/session-history/2026-09-23-pretest-zoom-forms-clarity.md`. La mateixa acta segueix la
mostra del test, en curs: P1-01 (05/10) i P2-01 (15/10), kit v6.3; pendents a la seva secció «Pendent».
Anteriors, amb codi: el mateix dia, imatges lligades a frases
(`docs/session-history/2026-09-23-imatges-lligades-a-frases.md`) i intro, coda i presets
unificats (`docs/session-history/2026-09-23-intro-coda-i-presets-unificats.md`); el
2026-09-21, imatge com a frase (`docs/session-history/2026-09-21-imatge-com-a-frase.md`) i
coda amb CTA (`docs/session-history/2026-09-21-coda-cta-enllacos.md`). Test d'usuari v3
(2026-09-15): `docs/session-history/2026-09-15-test-usuari-v3-embut-continuacio.md`.

## Pendent

Tancats el 2026-08-31 amb la prova a l'altre ordinador: ratolí amb
cremallera i tàctil ("prou bé"), paso 2 i el seu títol, `mida: 1` de l'app
del paso 2 (es manté), App11 al 700 (els plànols queden semblants: App11 no
té editor), coda tal com està. Fets després: "sucesión" → "secuencia" a
`Apps/` i `libs/` (51 llocs, 29 fitxers: títols d'app, catàleg
Apps/index.html, comentaris) i paso 11 sense app (fora `apps`/`aspect` de
la matriu i l'entrada app-reveal del PRESET).

Pendents del motor de so (auditoria 2026-07-06), decidits el 2026-08-31:
- **A-03 + T-04** (ear-training, dorment): es deixa com està.
- **A-10** (`align: 'cycle'`): **RETIRAT** — cap app el passava (les 9-35 van
  per `updateTransport` amb `'nextPulse'`) i tenia dues semàntiques
  divergents entre fils. Qualsevol `align` que no sigui `'immediate'` cau a
  `'nextPulse'`. Nivell 1, diff aprovat per l'usuari.
- **A-05 risc 2** (comptabilitat melòdica): revisat, **no tocar**. L'únic
  efecte és que, després d'un final natural + `play()` immediat + canvi de
  tempo dins la primera finestra, es tallen notes residuals de la seqüència
  anterior que encara no havien començat — cas estretíssim i defensable;
  arreglar-ho vol etiquetar veus per sessió al hot path del SamplerPool.
- **A-08** (instruments melòdics post context 'closed'): **no tocar ara**.
  El rítmic ja es recupera i `setInstrument()` ja re-alinea piano/flauta
  quan torna a cridar-se; el forat és només si l'app no el torna a cridar.
  'closed' només el provoca un WebView Android (escriptori mai; iOS fa
  suspended/interrupted, gestionat): no es pot provar, i el fix toca el
  camí de reproducció de 16 apps. Reobrir si un dispositiu real mostra
  "Play visible però mut".
