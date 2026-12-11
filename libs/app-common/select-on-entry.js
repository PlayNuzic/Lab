// Clic per entrar a una casella: se'n selecciona tot el valor, i el que
// s'escriu el substitueix. Sense això, Safari hi deixa el cursor on s'ha
// clicat i el número nou s'afegeix al que hi havia, i els camps numèrics
// (BPM, fracció, Lg…) no seleccionaven res a cap navegador. El doble clic
// també ho selecciona tot (a Safari, el doble clic a «-8» només n'agafa el
// «8»). Un segon clic dins de la casella activa hi posa el cursor, per
// corregir-ne un tros. Val per a tots els <input> de text o número
// editables; el text editable de les seqüències de polsos
// (contenteditable: App2, App4B, App5) no hi entra.
// S'activa per a totes les apps des de renderApp (template.js).

const isField = t => t?.tagName === 'INPUT' && !t.readOnly && !t.disabled
  && (t.type === 'text' || t.type === 'number');

const installed = new WeakMap();

/** Activa la regla al document, una sola vegada. Torna la funció que la treu. */
export function selectOnEntry(doc = document) {
  if (installed.has(doc)) return installed.get(doc);
  let entering = null;   // la casella on entra el clic
  const down = e => {
    entering = isField(e.target) && doc.activeElement !== e.target ? e.target : null;
  };
  // En deixar anar el botó, el navegador hi posaria el cursor: es manté tot seleccionat.
  const up = e => {
    const field = entering;
    entering = null;
    if (field && e.target === field && doc.activeElement === field) {
      e.preventDefault();
      field.select();
    }
  };
  const dbl = e => { if (isField(e.target)) e.target.select(); };
  doc.addEventListener('mousedown', down, true);
  doc.addEventListener('mouseup', up, true);
  doc.addEventListener('dblclick', dbl, true);
  const remove = () => {
    doc.removeEventListener('mousedown', down, true);
    doc.removeEventListener('mouseup', up, true);
    doc.removeEventListener('dblclick', dbl, true);
    installed.delete(doc);
  };
  installed.set(doc, remove);
  return remove;
}
