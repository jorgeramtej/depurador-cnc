import type { Referencia } from '../../dialectos/esquema';
import { planosDeCiclo } from '../../dialectos/fagor-8055m/ciclos';
import { conFragmentosCambiados, ejemploSinErrores, numeroParaBloque } from '../bloques';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

const REF_PLANOS: Referencia = { manual: '8055M', pagina: 150, seccion: '9.5 Ciclos fijos de mecanizado' };
const EPS = 1e-9;

/**
 * Ciclo fijo cuyo plano de referencia no queda entre el plano de partida y la profundidad: la profundidad
 * está del mismo lado de la referencia que la partida («profundidad por encima de la referencia» o «partida
 * por debajo de la referencia», según hacia dónde se mecanice). Se compara en el eje longitudinal con los
 * modos G90/G91 con que se programó cada cota, así que vale en cualquier plano.
 *
 * El manual describe el recorrido (rápido de la partida a la referencia, mecanizado y retroceso, pág. 150)
 * pero no dice qué hace el CNC si las cotas están así, y los errores 1046 y 1049 que da son solo de la
 * cajera con islas (G66, cap. 11): por eso es un aviso pendiente (D-041) y no un error.
 * Un diagnóstico por definición de ciclo (los bloques siguientes que repiten el ciclo no lo repiten).
 */
export const E114: Regla = {
  codigo: 'E114',
  titulo: 'Ciclo con plano de referencia, profundidad o plano de partida incoherentes',
  gravedad: 'aviso',
  controles: ['fagor-8055m'],
  tipos: ['fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    const vistos = new Set<string>();
    for (const paso of ctx.traza.pasos) {
      const c = paso.despues.ciclo;
      if (!c || !mecaniza(paso) || !paso.segmentos.some((s) => s.deCiclo)) continue;
      const q = planosDeCiclo(c.codigo, paso.despues, c.parametros);
      if (!q) continue;
      const aPartida = q.partida - q.referencia;
      const aProfundidad = q.profundidad - q.referencia;
      if (Math.abs(aPartida) < EPS || Math.abs(aProfundidad) < EPS || Math.sign(aPartida) !== Math.sign(aProfundidad)) continue;
      const clave = `${c.codigo}|${q.partida}|${q.referencia}|${q.profundidad}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const cota = (v: number): string => `${q.letra}${numeroParaBloque(v)}`;
      const lado = aPartida > 0 ? 'por encima' : 'por debajo';
      // Ejemplo: se invierte la profundidad respecto al plano de referencia (solo si el bloque lleva I como número).
      const wI = b.palabras.find((p) => p.letra === 'I' && p.valor.tipo === 'numero');
      const incremental = c.modos?.I === 'incrementales';
      const nuevo = wI && wI.valor.tipo === 'numero' ? (incremental ? -wI.valor.valor : 2 * q.referencia - wI.valor.valor) : undefined;
      const propuesto = wI && nuevo !== undefined ? conFragmentosCambiados(b.texto, [{ ...wI.rango, nuevo: `I${numeroParaBloque(nuevo)}` }]).trim() : undefined;
      ds.push({
        codigo: 'E114',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El ciclo ${c.codigo} de «${b.texto.trim()}» tiene el plano de partida en ${cota(q.partida)}, el plano de referencia en ${cota(q.referencia)} y la profundidad en ${cota(q.profundidad)}: la referencia no queda entre la partida y la profundidad.`,
        porque: `En un ciclo fijo, el eje longitudinal baja en rápido desde el plano de partida hasta el de referencia, mecaniza desde ahí hasta la profundidad y retrocede (pág. 150). ` +
          `Aquí la partida y la profundidad quedan las dos ${lado} de la referencia, así que el mecanizado no sigue el sentido de la aproximación. ` +
          'El manual no dice qué hace el CNC con estas cotas (sus errores 1046 y 1049 son solo de la cajera con islas, G66), así que no se puede afirmar que dé error. ' +
          'Casi siempre es una errata de signo o una referencia puesta al otro lado de la pieza.',
        como: 'Comprueba las tres cotas: el plano de partida es donde está la herramienta al definir el ciclo, el de referencia (Z del ciclo) es una cota de aproximación a la pieza, y la profundidad (I) debe quedar al otro lado de la referencia que la partida. ' +
          (propuesto ? 'El ejemplo solo invierte la profundidad respecto a la referencia: revisa también la referencia y la posición de partida.' : ''),
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_PLANOS,
        pendiente: true,
        idDuda: 'D-041',
      });
    }
    return ds;
  },
};
