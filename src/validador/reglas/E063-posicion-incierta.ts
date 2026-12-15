import { codigosDelBloque } from '../bloques';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

const COMPROBACIONES_TORNO = 'rápidos que entran en el bruto (E060, salvo un destino seguro dentro del material), X por debajo de 0 (E061), zona del plato (E062) y cambio de herramienta sin retirada (E101)';
const COMPROBACIONES_FRESA = 'rápidos que entran en el bruto (E060, salvo un destino seguro dentro del material)';

/**
 * Código nuevo (tabla de incidencias del marco): desde este bloque la herramienta no sabe dónde
 * está algún eje (G53, G74, un ciclo sin simular que acaba en su punto de aproximación…). Es un
 * consejo: no es un fallo del programa, pero explica por qué se saltan las comprobaciones de
 * posición (en el torno E060, E061, E062 y E101; en la fresa, E060) hasta que un movimiento absoluto vuelve a fijar el eje.
 * La referencia es la del código que la provoca (p. ej. G74, pág. 264), si se encuentra.
 */
export const E063: Regla = {
  codigo: 'E063',
  titulo: 'Posición incierta: se omiten comprobaciones de posición',
  gravedad: 'consejo',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['posicionIncierta'], (inc, paso) => {
      const b = ctx.programa.bloques[paso.indiceBloque];
      let referencia;
      if (b) {
        const { codigos, ciclo } = codigosDelBloque(b, ctx.dialecto);
        referencia = codigos.find((c) => c.def?.suprimeMovimiento)?.def?.referencia ?? ciclo?.referencia;
      }
      return {
        codigo: 'E063',
        gravedad: 'consejo',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: `Tras el bloque «${b?.texto.trim() ?? ''}», la simulación deja de saber dónde está la herramienta en algún eje.`,
        porque: `${inc.detalle} Esto no es un fallo de tu programa: ese código lleva la máquina a un punto que la simulación no puede calcular (depende de la máquina o de valores que no están en el programa). ` +
          `Mientras tanto, el depurador se salta las comprobaciones que dependen del camino de la herramienta: ${ctx.dialecto.tipo === 'fresa' ? COMPROBACIONES_FRESA : COMPROBACIONES_TORNO}.`,
        // En el torno Haas G90 es un ciclo de torneado (pág. 419), no el modo absoluto: allí se usa X y Z en lugar de U y W (pág. 219).
        como: `Después de este bloque, programa un movimiento en cotas absolutas de los ejes afectados, por ejemplo a tu punto de aproximación, antes de seguir mecanizando. ${
          ctx.dialecto.id === 'haas-torno' ? 'En el torno Haas las absolutas se escriben con X y Z (no con U y W, que son incrementales).' : 'Escríbelas con G90 activo.'
        } Así se pueden volver a comprobar los movimientos siguientes.`,
        ...(referencia ? { referencia } : {}),
      };
    });
  },
};
