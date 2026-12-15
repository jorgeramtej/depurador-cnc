import type { Dialecto, Referencia } from '../../dialectos/esquema';
import { codigosDelBloque } from '../bloques';
import { contrasteDeCodigo } from '../contraste';
import { esFagor } from '../paginas';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

/** Referencia del código o ciclo que nombra el texto de la incidencia (`G61 (…) no se simula`), si lo hay. */
function referenciaDe(detalle: string, d: Dialecto): Referencia | undefined {
  const nombre = /\b([GM]\d{2,3})\b/.exec(detalle)?.[1];
  if (!nombre) return undefined;
  return d.codigos.get(nombre)?.referencia ?? d.ciclos.get(nombre)?.referencia;
}

/**
 * Lo que la herramienta no simula. Solo los `noSimulado`: los `pendienteValidar`
 * (lecturas del manual pendientes de validar, con duda D-0xx) son el E112 de la tarea 1.17.
 */
export const E110: Regla = {
  codigo: 'E110',
  titulo: 'Código válido que la herramienta no simula',
  gravedad: 'consejo',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['noSimulado'], (inc, paso) => {
      const referencia = referenciaDe(inc.detalle, ctx.dialecto);
      // Haas: `G90 G00 X…` es la forma de Fagor (G90 acompaña a otro código G); `G90 X… Z… F…`, el ciclo Haas bien escrito.
      const nombre = /\b(G\d{2,3})\b/.exec(inc.detalle)?.[1];
      const acompanado = codigosDelBloque(ctx.programa.bloques[paso.indiceBloque], ctx.dialecto).codigos.filter((c) => c.nombre.startsWith('G')).length > 1;
      const contraste = !esFagor(ctx.dialecto) && nombre && acompanado ? contrasteDeCodigo(ctx.dialecto, nombre) : '';
      return {
        codigo: 'E110',
        gravedad: 'consejo',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: inc.detalle,
        porque: 'Esto no significa que tu programa esté mal: el programa puede estar perfectamente bien. Significa que esta herramienta no simula esa parte, así que el dibujo y la simulación no la muestran (o la muestran a medias) ' +
          'y puede que no coincidan con lo que haría la máquina.' + (contraste ? ` ${contraste}` : ''),
        como: 'Si el programa es correcto, no tienes que cambiar nada. Lo que no se simula, compruébalo por tu cuenta (a mano o con el simulador del propio control) antes de lanzarlo en la máquina.',
        ...(referencia ? { referencia } : {}),
      };
    });
  },
};
