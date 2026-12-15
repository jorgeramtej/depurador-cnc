import { ejemploSinErrores } from '../bloques';
import { manualDe, paginaDe, referenciaDe } from '../paginas';
import { rangoDeIncidencia, type Diagnostico, type Regla } from '../regla';

/**
 * El programa mueve ejes antes de programar G00 o G01. En el 8055T (págs. 292-293) y en el 8055M (pág. 81), al encender (y tras M02, M30,
 * emergencia o reset), el CNC asume G00 o G01 según el parámetro máquina IMOVE; el manual no da
 * un valor estándar (D-008). Por eso es un aviso pendiente de validar, nunca un error.
 */
export const E013: Regla = {
  codigo: 'E013',
  titulo: 'Movimiento sin G00 ni G01 programado',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    // Solo el primer movimiento: los siguientes hasta que se programe G00/G01 son la misma falta.
    const ds: Diagnostico[] = [];
    let avisado = false;
    for (const paso of ctx.traza.pasos) {
      const inc = paso.incidencias.find((i) => i.tipo === 'movimientoIndefinido');
      if (inc && !avisado) {
        avisado = true;
        const b = ctx.programa.bloques[paso.indiceBloque];
        const texto = b?.texto.trim() ?? '';
        const propuesto = `G00 ${texto}`;
        ds.push({
          codigo: 'E013',
          gravedad: 'aviso',
          rango: rangoDeIncidencia(ctx, inc, paso),
          indiceBloque: paso.indiceBloque,
          que: `El bloque «${texto}» mueve los ejes, pero antes no has programado G00 ni G01: no está claro si el movimiento es rápido o con avance.`,
          porque: `Al encender el CNC, y también tras M02, M30, una emergencia o un reset, el ${manualDe(ctx.dialecto)} asume G00 o G01 según cómo esté personalizado el parámetro máquina general IMOVE (${paginaDe(ctx.dialecto, 'movimientoInicial')}). ` +
            'El manual no dice cuál es el valor habitual, así que el mismo bloque puede ir en rápido en una máquina y en avance de trabajo en otra. Por eso esta herramienta no dibuja ese tramo.',
          como: 'Escribe G00 (rápido) o G01 (avance de trabajo, con su F) en el primer movimiento del programa. G00 y G01 son modales: los siguientes bloques sin G seguirán con la misma.',
          ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
          referencia: referenciaDe(ctx.dialecto, 'movimientoInicial'),
          pendiente: true,
          idDuda: 'D-008',
        });
      }
      if (paso.despues.movimiento !== null) avisado = false;
    }
    return ds;
  },
};
