import { codigosDelBloque } from '../bloques';
import { resumenDeDuda } from '../dudas';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

/**
 * La simulación aplica la mejor lectura del manual en un detalle que el manual no resuelve (incidencia
 * `pendienteValidar`; la duda está en docs/DUDAS.md). Casi siempre es el dibujo de un ciclo (expansores de
 * ciclos), y entonces el texto habla del dibujo y la referencia es la del ciclo; fuera de los ciclos (p. ej.
 * un GOTO al final de un RPT, D-028) el texto es general y la referencia es la que el intérprete pone en la
 * incidencia (el «Dónde» de la duda). No dice que el programa esté mal: avisa de que la simulación puede no
 * coincidir con la máquina en ese detalle. Un diagnóstico por bloque y por duda (así el bucle o los varios
 * tramos del ciclo no lo repiten).
 */
export const E112: Regla = {
  codigo: 'E112',
  titulo: 'Detalle pendiente de validar en la máquina',
  gravedad: 'aviso',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['pendienteValidar'], (inc, paso) => {
      const b = ctx.programa.bloques[paso.indiceBloque];
      const duda = inc.idDuda;
      if (!b || !duda) return null;
      const ciclo = codigosDelBloque(b, ctx.dialecto).ciclo;
      const texto = b.texto.trim();
      const referencia = ciclo?.referencia ?? inc.referencia;
      return {
        codigo: 'E112',
        gravedad: 'aviso',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: ciclo
          ? `El dibujo del bloque «${texto}» sigue la mejor lectura del manual en un detalle que el manual no resuelve (${duda}).`
          : `El bloque «${texto}» se simula con la mejor lectura del manual en un detalle que el manual no resuelve (${duda}).`,
        porque: ciclo
          ? `Esto no significa que tu programa esté mal. Para dibujar esta parte, la herramienta aplica la lectura más razonable del manual, pero ${resumenDeDuda(duda)}. ` +
            `Por eso el dibujo de este bloque puede no coincidir con lo que haría la máquina en ese detalle. La duda está apuntada como ${duda} en docs/DUDAS.md.`
          : `Esto no significa que tu programa esté mal. Para simular este bloque, la herramienta aplica la lectura más razonable del manual, pero ${resumenDeDuda(duda)}. ` +
            `Por eso lo que hace la simulación en este bloque puede no coincidir con lo que haría la máquina. La duda está apuntada como ${duda} en docs/DUDAS.md.`,
        como: 'Pregunta a tu profesor o comprueba este bloque en la simulación del propio control de la máquina antes de lanzarlo.',
        ...(referencia ? { referencia } : {}),
        pendiente: true,
        idDuda: duda,
      };
    });
  },
};
