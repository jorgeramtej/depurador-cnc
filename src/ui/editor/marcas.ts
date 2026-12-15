import { Text } from '@codemirror/state';
import type { Diagnostic } from '@codemirror/lint';
import type { Rango } from '../../nucleo/tipos';
import type { Diagnostico, Gravedad } from '../../validador/regla';

/**
 * Documento de CodeMirror a partir del texto del programa. CodeMirror separa las líneas
 * por `\r\n`, `\r` o `\n` y no guarda los separadores: una línea CRLF queda sin su `\r`.
 */
export const textoDelEditor = (fuente: string): Text => Text.of(fuente.split(/\r\n|\r|\n/));

/**
 * Convierte un `Rango` del diagnóstico (línea base 1, columnas base 0, `colFin` exclusivo)
 * en posiciones absolutas del documento de CodeMirror. Recorta a la línea, así que un rango
 * que incluía el `\r` de una línea CRLF termina en el final visible de la línea. Un rango
 * vacío o invertido se amplía a la línea entera para que el subrayado se vea.
 */
export function rangoAPosiciones(doc: Text, r: Rango): { from: number; to: number } {
  const n = Math.min(Math.max(1, Math.trunc(r.linea) || 1), doc.lines);
  const linea = doc.line(n);
  const largo = linea.length;
  const ini = Math.min(Math.max(0, r.colIni), largo);
  const fin = Math.min(Math.max(0, r.colFin), largo);
  if (fin <= ini) return { from: linea.from, to: linea.to };
  return { from: linea.from + ini, to: linea.from + fin };
}

const SEVERIDAD: Record<Gravedad, Diagnostic['severity']> = { error: 'error', aviso: 'warning', consejo: 'info' };

/** Diagnósticos del validador → diagnósticos de `@codemirror/lint` (subrayado y marca en el margen). */
export function diagnosticosACodeMirror(doc: Text, ds: Diagnostico[]): Diagnostic[] {
  return ds.map((d) => ({
    ...rangoAPosiciones(doc, d.rango),
    severity: SEVERIDAD[d.gravedad],
    source: d.codigo,
    message: `${d.codigo}: ${d.que}`,
  }));
}
