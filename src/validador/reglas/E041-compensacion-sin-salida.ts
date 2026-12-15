import type { Referencia } from '../../dialectos/esquema';
import { ejemploSinErrores } from '../bloques';
import { bloqueConTramoRecto, compensacionEscrita, esArco, programaMovimiento } from '../compensacion';
import { rangoDelBloque } from '../mecanizado';
import { compensacionEnArcoHaas, esFresaHaas, finConCompensacionHaas } from '../compensacion-haas';
import type { Diagnostico, Regla } from '../regla';

/** 8.4 Anulación de compensación de radio de herramienta (pág. 345); ejemplo de la pág. 349. */
const REF_ANULACION: Referencia = { manual: '8055T', pagina: 345, seccion: '8.4 Anulación de compensación de radio de herramienta' };

/**
 * Compensación de radio anulada (G40) mal.
 *
 * - En un arco (error): «Si se programa G40 estando activas las funciones G02 o G03, el CNC visualizará el
 *   error correspondiente» (pág. 345).
 * - Sin movimiento de salida (aviso): «la cancelación de la compensación de radio (G40), solamente puede
 *   efectuarse en un bloque en que esté programado un movimiento rectilíneo (G00 o G01)» (pág. 345). El
 *   manual no dice qué muestra el CNC si no lo hay, así que es un aviso y no se afirma ningún error.
 *
 * Solo cuando hay una compensación activa que anular; una vez por tramo (la siguiente solo tras activarla de nuevo).
 * G40 que anula un ciclo fijo (G66, G68, G69, G81-G86, G83…; pág. 338) no lo escribe el alumno: no se avisa.
 */
export const E041: Regla = {
  codigo: 'E041',
  titulo: 'Compensación de radio anulada sin movimiento de salida, o en un arco',
  gravedad: 'error',
  notaGravedad: 'error (en arco) / aviso (sin movimiento)',
  controles: ['fagor-8055t', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    // Fresa Haas: G40 en un arco y fin de programa con la compensación activa (alarmas de la pág. 252).
    if (esFresaHaas(ctx)) return [...compensacionEnArcoHaas(ctx, 'E041'), ...finConCompensacionHaas(ctx)];
    const ds: Diagnostico[] = [];
    const dados = new Set<string>();
    // ¿Hubo un movimiento con la compensación activa desde que se activó? Si no, E040 ya avisó de ese tramo.
    let seMovio = false;
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      if (paso.antes.compRadio === 'ninguna') {
        seMovio = paso.despues.compRadio !== 'ninguna' && programaMovimiento(b, paso);
        continue;
      }
      const escrita = compensacionEscrita(b, ctx.dialecto);
      if (!escrita || escrita.nombre !== 'G40') {
        if (programaMovimiento(b, paso)) seMovio = true;
        continue;
      }
      const arco = esArco(paso.despues.movimiento);
      if (!arco && programaMovimiento(b, paso)) continue;
      // G41 seguido de G40 sin ningún movimiento en medio: es el fallo de E040, no se avisa dos veces.
      if (!arco && !seMovio) continue;
      const clave = `${arco ? 'arco' : 'salida'}|${b.indice}`;
      if (dados.has(clave)) continue;
      dados.add(clave);
      if (arco) {
        const propuesto = bloqueConTramoRecto(b, ctx.dialecto);
        ds.push({
          codigo: 'E041',
          gravedad: 'error',
          rango: rangoDelBloque(b),
          indiceBloque: b.indice,
          que: `El bloque «${b.texto.trim()}» anula la compensación de radio (G40) con ${paso.despues.movimiento} activa, es decir, en un arco.`,
          porque: 'La compensación de radio solo se anula en un movimiento rectilíneo (G00 o G01). Si se programa G40 estando activas G02 o G03, el CNC muestra el error correspondiente (pág. 345). ' +
            'El manual anula la compensación en el bloque de salida «G40 G00 X240 Z220 ; Anula compensación» (pág. 349).',
          como: 'Termina el arco con la compensación todavía activa y anúlala en un bloque aparte con un tramo recto (G00 o G01) que aleje la herramienta del contorno. En el ejemplo, el arco de tu bloque se ha sustituido por un tramo recto: pon las cotas de tu salida.',
          ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
          referencia: REF_ANULACION,
        });
        continue;
      }
      const propuesto = 'G40 G00 X100 Z100';
      ds.push({
        codigo: 'E041',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» anula la compensación de radio (G40) sin ningún movimiento.`,
        porque: 'El manual dice que la anulación de la compensación de radio (G40) solamente puede efectuarse en un bloque en que esté programado un movimiento rectilíneo, G00 o G01 (pág. 345). ' +
          'Su ejemplo la anula en el bloque de salida: «G40 G00 X240 Z220 ; Anula compensación» (pág. 349). Tu bloque no mueve ningún eje. El manual no dice qué muestra el CNC en ese caso.',
        como: 'Escribe G40 en el mismo bloque que el movimiento de salida (G00 o G01) que aleja la herramienta del contorno. Las cotas del ejemplo son solo orientativas.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_ANULACION,
      });
    }
    return ds;
  },
};
