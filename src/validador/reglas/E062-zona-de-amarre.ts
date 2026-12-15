import { conFragmentosCambiados, ejemploSinErrores, numeroParaBloque } from '../bloques';
import { extremosTramo, HOLGURA } from '../geometria-zx';
import { rangoDelBloque } from '../mecanizado';
import { aCotaPrograma, tramosPorPaso } from '../recorrido';
import type { Diagnostico, Regla } from '../regla';
import { numeroEs } from '../../comun/formato';

/** Distancia al plato que se propone en el ejemplo, en mm (orientativa). */
const MARGEN_EJEMPLO = 2;

/**
 * Movimiento dentro de la zona de amarre del plato (torno, solo con bruto). La herramienta no
 * conoce el tamaño del plato ni de las garras: toma como zona de amarre todo lo que queda por
 * detrás de `zAmarre` (Z < zAmarre), a cualquier X. Cuentan todos los movimientos (rápidos y de
 * trabajo, rectas y arcos).
 * - Tramos con posición incierta: se omiten. Si el punto de partida no se conoce (primer
 *   movimiento), solo se mira el punto final.
 * - Una vez por tramo: se rearma cuando un paso termina otra vez fuera de la zona.
 * - Un tramo que se apoya en una duda del manual (`idsDuda`) queda pendiente (aviso).
 */
export const E062: Regla = {
  codigo: 'E062',
  titulo: 'Movimiento dentro de la zona de amarre del plato',
  gravedad: 'error',
  controles: ['fagor-8055t'],
  tipos: ['torno'],
  comprobar(ctx) {
    const bruto = ctx.bruto;
    if (!bruto || bruto.tipo !== 'cilindro') return [];
    const limite = bruto.zAmarre - HOLGURA;
    const ds: Diagnostico[] = [];
    let enTramo = false;
    for (const [paso, tramos] of tramosPorPaso(ctx)) {
      let final: number | undefined;
      let peor: { z: number; dudas?: readonly string[] } | undefined;
      for (const t of tramos) {
        if (t.seg.posicionIncierta) continue;
        let zMin: number;
        if (t.partidaConocida) zMin = extremosTramo(t.seg).zMin;
        else if (t.finalConocido) zMin = t.seg.hasta.z;
        else continue;
        final = t.seg.hasta.z;
        if (zMin < limite && (!peor || zMin < peor.z)) peor = { z: zMin, ...(t.seg.idsDuda?.length ? { dudas: t.seg.idsDuda } : {}) };
      }
      // El tramo acaba cuando un paso termina otra vez fuera de la zona: se rearma para el siguiente.
      const sale = final !== undefined && final >= limite;
      if (!peor || enTramo) { if (sale) enTramo = false; continue; }
      enTramo = !sale;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const e = paso.despues;
      const zPlato = `Z${numeroParaBloque(aCotaPrograma(bruto.zAmarre, 'z', e))}`;
      const palabraZ = b.palabras.find((p) => p.letra === 'Z');
      const esRecta = tramos.length === 1 && tramos[0].seg.tipo !== 'arco' && !tramos[0].seg.deCiclo;
      const nuevaZ = `Z${numeroParaBloque(aCotaPrograma(bruto.zAmarre + MARGEN_EJEMPLO, 'z', e))}`;
      const propuesto = palabraZ && esRecta && e.cotas === 'absolutas'
        ? conFragmentosCambiados(b.texto, [{ colIni: palabraZ.rango.colIni, colFin: palabraZ.rango.colFin, nuevo: nuevaZ }]).trim()
        : undefined;
      ds.push({
        codigo: 'E062',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» lleva la herramienta hasta Z${numeroParaBloque(aCotaPrograma(peor.z, 'z', e))}, por detrás de ${zPlato}, donde empieza el plato según los datos de tu bruto.`,
        porque: `Según los datos del bruto, el plato sujeta la pieza desde ${zPlato} hacia atrás. Una herramienta que entra en esa zona choca con las garras o con el plato, que giran con el cabezal: es uno de los choques más peligrosos del torno. ` +
          'Esta comprobación no conoce el tamaño de tu plato ni de las garras, así que toma como zona de amarre todo lo que queda por detrás de esa Z, a cualquier X.' +
          (peor.dudas ? ` Este tramo sale de una lectura del manual que está apuntada como duda (${peor.dudas.join(', ')} en docs/DUDAS.md).` : ''),
        como: `Haz que la herramienta se quede siempre por delante del plato, con unos milímetros de margen (en el ejemplo, ${numeroEs(MARGEN_EJEMPLO)} mm). Si necesitas mecanizar más largo, saca más la pieza del plato y cambia los datos del bruto.`,
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        ...(peor.dudas ? { pendiente: true, idDuda: peor.dudas[0] } : {}),
      });
    }
    return ds;
  },
};
