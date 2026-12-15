import { Annotation, Compartment, EditorState, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { lintGutter, setDiagnostics } from '@codemirror/lint';
import type { SintaxisDialecto } from '../../nucleo/tipos';
import type { Diagnostico } from '../../validador/regla';
import { lenguajeIso, resaltadoIso } from './lenguaje-iso';
import { diagnosticosACodeMirror, rangoAPosiciones } from './marcas';

/** Línea resaltada por el diagnóstico seleccionado en la lista (null: ninguna). */
const marcarLinea = StateEffect.define<number | null>();

/** Marca los movimientos del cursor que hace el programa (no el alumno): no avisan de «cursor movido». */
const programatico = Annotation.define<boolean>();

const lineaSeleccionada = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(marcarLinea)) continue;
      if (e.value === null || e.value > tr.state.doc.lines) return Decoration.none;
      const l = tr.state.doc.line(Math.max(1, e.value));
      return Decoration.set([Decoration.line({ class: 'cm-linea-diagnostico' }).range(l.from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export interface Editor {
  vista: EditorView;
  /** Texto actual (líneas separadas por LF). */
  texto(): string;
  /** Sustituye todo el programa (cargar fichero o ejemplo). */
  ponerTexto(fuente: string): void;
  /** Cambia el coloreado al de otro control (comentarios con «;» o entre paréntesis, palabras clave…). */
  ponerSintaxis(sintaxis: SintaxisDialecto): void;
  /** Pinta los diagnósticos: subrayado y marca en el margen por gravedad. */
  ponerDiagnosticos(ds: Diagnostico[]): void;
  /** Lleva el cursor al rango, lo centra y resalta la línea. */
  irA(d: Diagnostico, enfocar?: boolean): void;
  /** Lleva el cursor al principio de la línea, la centra y la resalta (línea fuera de rango: la última). */
  irALinea(linea: number, enfocar?: boolean): void;
  quitarResalte(): void;
  /**
   * Resalta la línea sin mover el cursor del alumno (ejecución bloque a bloque); con `desplazar`, además
   * la trae a la vista si no se ve.
   */
  mostrarLinea(linea: number, desplazar?: boolean): void;
  /** Línea (desde 1) del cursor. */
  lineaCursor(): number;
  /**
   * Avisa cuando el alumno mueve el cursor a otra línea (teclado o ratón, sin cambiar el texto).
   * Los saltos que hace el programa (`irA`, `irALinea`) no avisan.
   */
  alMoverCursor(f: (linea: number) => void): void;
  /** Avisa cuando el alumno pulsa una marca de diagnóstico del margen (línea desde 1). */
  alPulsarMargen(f: (linea: number) => void): void;
}

export function crearEditor(padre: HTMLElement, fuente: string, sintaxis: SintaxisDialecto, alCambiar: (texto: string) => void): Editor {
  const lenguaje = new Compartment();
  const extensiones: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    highlightActiveLine(),
    lenguaje.of(lenguajeIso(sintaxis)),
    resaltadoIso,
    lintGutter(),
    lineaSeleccionada,
    // Sin Tab ligado: Tab sale del editor y la página se recorre con el teclado.
    keymap.of([...defaultKeymap, ...historyKeymap]),
    EditorView.contentAttributes.of({ 'aria-label': 'Programa CNC', spellcheck: 'false', autocapitalize: 'characters', autocorrect: 'off' }),
    EditorView.updateListener.of((u) => { if (u.docChanged) alCambiar(u.state.doc.toString()); }),
  ];
  let oyenteCursor: ((linea: number) => void) | null = null;
  let ultimaLinea = 1;
  extensiones.push(EditorView.updateListener.of((u) => {
    if (!u.selectionSet && !u.docChanged) return;
    const linea = u.state.doc.lineAt(u.state.selection.main.head).number;
    const delAlumno = u.selectionSet && !u.docChanged && !u.transactions.some((t) => t.annotation(programatico));
    const cambio = linea !== ultimaLinea;
    ultimaLinea = linea;
    if (delAlumno && cambio) oyenteCursor?.(linea);
  }));
  const vista = new EditorView({ parent: padre, state: EditorState.create({ doc: fuente, extensions: extensiones }) });
  let oyenteMargen: ((linea: number) => void) | null = null;
  vista.dom.addEventListener('click', (ev) => {
    const marca = (ev.target as Element | null)?.closest?.('.cm-gutter-lint .cm-gutterElement');
    if (!marca || !oyenteMargen) return;
    const bloque = vista.lineBlockAtHeight(ev.clientY - vista.documentTop);
    oyenteMargen(vista.state.doc.lineAt(bloque.from).number);
  });

  return {
    vista,
    texto: () => vista.state.doc.toString(),
    ponerTexto(f) {
      vista.dispatch({ changes: { from: 0, to: vista.state.doc.length, insert: f }, effects: marcarLinea.of(null) });
    },
    ponerSintaxis(s) {
      vista.dispatch({ effects: lenguaje.reconfigure(lenguajeIso(s)) });
    },
    ponerDiagnosticos(ds) {
      vista.dispatch(setDiagnostics(vista.state, diagnosticosACodeMirror(vista.state.doc, ds)));
    },
    irA(d, enfocar = false) {
      const { from } = rangoAPosiciones(vista.state.doc, d.rango);
      const linea = vista.state.doc.lineAt(from).number;
      vista.dispatch({
        selection: { anchor: from },
        effects: [marcarLinea.of(linea), EditorView.scrollIntoView(from, { y: 'center' })],
        annotations: programatico.of(true),
      });
      if (enfocar) vista.focus();
    },
    irALinea(linea, enfocar = false) {
      const n = Math.min(Math.max(1, Math.trunc(Number.isFinite(linea) ? linea : 1)), vista.state.doc.lines);
      const { from } = vista.state.doc.line(n);
      vista.dispatch({
        selection: { anchor: from },
        effects: [marcarLinea.of(n), EditorView.scrollIntoView(from, { y: 'center' })],
        annotations: programatico.of(true),
      });
      if (enfocar) vista.focus();
    },
    mostrarLinea(linea, desplazar = true) {
      const n = Math.min(Math.max(1, Math.trunc(Number.isFinite(linea) ? linea : 1)), vista.state.doc.lines);
      const { from } = vista.state.doc.line(n);
      vista.dispatch({
        effects: desplazar ? [marcarLinea.of(n), EditorView.scrollIntoView(from, { y: 'nearest', yMargin: 48 })] : [marcarLinea.of(n)],
        annotations: programatico.of(true),
      });
    },
    lineaCursor: () => vista.state.doc.lineAt(vista.state.selection.main.head).number,
    alMoverCursor(f) { oyenteCursor = f; },
    alPulsarMargen(f) { oyenteMargen = f; },
    quitarResalte() {
      vista.dispatch({ effects: marcarLinea.of(null) });
    },
  };
}
