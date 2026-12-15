import type { Bloque } from '../nucleo/ast';
import type { PasoTraza } from '../nucleo/interprete';
import type { Rango } from '../nucleo/tipos';

/**
 * ¿El paso mecaniza? Sí si alguno de sus tramos es de trabajo (lineal o arco, también los de
 * un ciclo fijo). Un rápido (G00) no es mecanizado: va a su propio avance (8055T, pág. 280).
 */
export const mecaniza = (paso: PasoTraza): boolean => paso.segmentos.some((s) => s.tipo === 'lineal' || s.tipo === 'arco');

/** Rango que subraya el bloque entero. */
export const rangoDelBloque = (b: Bloque): Rango => ({ linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) });
