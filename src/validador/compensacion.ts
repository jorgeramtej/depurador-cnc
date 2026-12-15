import type { Bloque } from '../nucleo/ast';
import type { PasoTraza } from '../nucleo/interprete';
import type { Dialecto } from '../dialectos/esquema';
import { codigosDelBloque } from './bloques';

/** Letras de eje del 8055T que mueven la herramienta (págs. 255-258). */
const EJES: ReadonlySet<string> = new Set(['X', 'Y', 'Z', 'U', 'V', 'W', 'A', 'B', 'C']);

/** El bloque programa algún movimiento: tiene letras de eje (aunque el tramo no se pueda dibujar) o genera tramos. */
export const programaMovimiento = (b: Bloque, paso: PasoTraza): boolean =>
  paso.segmentos.length > 0 || b.palabras.some((p) => EJES.has(p.letra));

/** G02 o G03: interpolación circular. */
export const esArco = (movimiento: string | null): boolean => movimiento === 'G02' || movimiento === 'G03';

/** Código de compensación de radio escrito por el alumno en el bloque (G41, G42 o G40), si lo hay. */
export function compensacionEscrita(b: Bloque, d: Dialecto): { nombre: 'G40' | 'G41' | 'G42'; rango: { colIni: number; colFin: number } } | null {
  const { codigos, ciclo } = codigosDelBloque(b, d);
  if (ciclo) return null;
  const c = codigos.find((x) => x.nombre === 'G40' || x.nombre === 'G41' || x.nombre === 'G42');
  return c ? { nombre: c.nombre as 'G40' | 'G41' | 'G42', rango: c.palabra.rango } : null;
}

/**
 * Bloque corregido para que el movimiento sea recto: cambia G02/G03 del propio bloque por G01 (y quita I, J, K y R,
 * que solo valen en un arco) o, si el arco viene de un bloque anterior, antepone G01.
 */
export function bloqueConTramoRecto(b: Bloque, d: Dialecto): string {
  const { codigos } = codigosDelBloque(b, d);
  const arco = codigos.find((c) => c.nombre === 'G02' || c.nombre === 'G03');
  if (!arco) return `G01 ${b.texto.trim()}`;
  const cambios = [
    { ...arco.palabra.rango, nuevo: 'G01' },
    ...b.palabras.filter((p) => 'IJKR'.includes(p.letra)).map((p) => ({ ...p.rango, nuevo: '' })),
  ].sort((x, y) => y.colIni - x.colIni);
  let t = b.texto;
  for (const c of cambios) t = `${t.slice(0, c.colIni)}${c.nuevo}${t.slice(c.colFin)}`;
  return t.replace(/\s{2,}/g, ' ').trim();
}
