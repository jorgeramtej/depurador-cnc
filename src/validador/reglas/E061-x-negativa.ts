import type { Referencia } from '../../dialectos/esquema';
import { conFragmentosCambiados, ejemploSinErrores, numeroParaBloque } from '../bloques';
import { extremosTramo, HOLGURA } from '../geometria-zx';
import { rangoDelBloque } from '../mecanizado';
import { aCotaPrograma, tramosPorPaso } from '../recorrido';
import type { Diagnostico, Herramienta, Regla } from '../regla';
import { numeroEs } from '../../comun/formato';

/** Radio de punta (> 0) de la herramienta en la tabla del alumno, si lo tiene. */
function radioDePunta(tabla: readonly Herramienta[], numero: number | null): number | undefined {
  const r = numero === null ? undefined : tabla.find((h) => h.numero === numero)?.radioPunta;
  return r !== undefined && r > 0 ? r : undefined;
}

const REF_COTAS: Referencia = { manual: '8055T', pagina: 291, seccion: '6. Control de trayectoria' };

/**
 * Movimiento con X por debajo de 0 en el torno (aviso): la herramienta pasa al otro lado del eje
 * de giro. No necesita bruto. Se miran rectas y arcos (punto más bajo del arco).
 * - Con el eje C activo (G15) no se aplica: el manual usa X negativa al mecanizar la cara frontal
 *   con el eje C (ejemplo de la pág. 315).
 * - Tramos con posición incierta: se omiten. Si el punto de partida no se conoce (primer
 *   movimiento), solo se mira el punto final.
 * - Tolerancia (ruling del controlador): si la tabla de herramientas da el radio de punta de la
 *   herramienta del tramo, se admite X hasta −radioPunta (en radio interno): pasar el centro lo
 *   justo al refrentar para no dejar un saliente. Sin tabla o sin radio, cualquier X < 0 avisa.
 * - Una vez por tramo: se rearma cuando un paso termina otra vez dentro de lo admitido.
 * - Un tramo que se apoya en una duda del manual (`idsDuda`) queda pendiente (aviso).
 */
export const E061: Regla = {
  codigo: 'E061',
  titulo: 'Movimiento con X por debajo de 0 (torno)',
  gravedad: 'aviso',
  controles: ['fagor-8055t'],
  tipos: ['torno'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let enTramo = false;
    for (const [paso, tramos] of tramosPorPaso(ctx)) {
      let sale: boolean | undefined;
      let peor: { x: number; radio?: number; herramienta: number | null; dudas?: readonly string[] } | undefined;
      for (const t of tramos) {
        if (t.ejeC || t.seg.posicionIncierta) continue;
        let xMin: number;
        if (t.partidaConocida) xMin = extremosTramo(t.seg).xMin;
        else if (t.finalConocido) xMin = t.seg.hasta.x;
        else continue;
        const radio = radioDePunta(ctx.herramientas, t.seg.herramienta);
        const limite = -(radio ?? 0) - HOLGURA;
        sale = t.seg.hasta.x >= limite;
        if (xMin < limite && (!peor || xMin < peor.x)) {
          peor = { x: xMin, herramienta: t.seg.herramienta, ...(radio !== undefined ? { radio } : {}), ...(t.seg.idsDuda?.length ? { dudas: t.seg.idsDuda } : {}) };
        }
      }
      // El tramo acaba cuando un paso termina otra vez dentro de lo admitido: se rearma para el siguiente.
      if (!peor || enTramo) { if (sale === true) enTramo = false; continue; }
      enTramo = sale !== true;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const e = paso.despues;
      const enDiametro = e.cotaX === 'diametro';
      const palabraX = b.palabras.find((p) => p.letra === 'X');
      const esRecta = tramos.length === 1 && tramos[0].seg.tipo !== 'arco' && !tramos[0].seg.deCiclo;
      const propuesto = palabraX && esRecta && e.cotas === 'absolutas'
        ? conFragmentosCambiados(b.texto, [{ colIni: palabraX.rango.colIni, colFin: palabraX.rango.colFin, nuevo: `X${numeroParaBloque(aCotaPrograma(-(peor.radio ?? 0), 'x', e))}` }]).trim()
        : undefined;
      ds.push({
        codigo: 'E061',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» lleva la herramienta hasta X${numeroParaBloque(aCotaPrograma(peor.x, 'x', e))}, por debajo de X0: al otro lado del eje de giro de la pieza.`,
        porque: `En el torno, X es la distancia al eje de giro de la pieza (en ${enDiametro ? 'diámetro' : 'radio'}, según el parámetro máquina DFORMAT, pág. 291), y X0 es el propio eje. ` +
          'Con X negativa la herramienta cruza al otro lado del eje: allí la pieza gira hacia el filo en sentido contrario, así que la herramienta trabaja del revés, roza con la parte que no corta y se puede romper. ' +
          'El manual no prohíbe las X negativas (se usan, por ejemplo, al mecanizar la cara frontal con el eje C, pág. 315), por eso es un aviso: comprueba que es lo que querías.' +
          (peor.radio !== undefined
            ? ` Tu tabla de herramientas da a T${peor.herramienta} un radio de punta de ${numeroEs(peor.radio)} mm, y aquí la punta pasa ${numeroEs(-peor.x)} mm del centro (en radio): más que ese radio.`
            : ' Como no hay radio de punta de esta herramienta en la tabla de herramientas, se avisa de cualquier X por debajo de 0.') +
          (peor.dudas ? ` Este tramo sale de una lectura del manual que está apuntada como duda (${peor.dudas.join(', ')} en docs/DUDAS.md).` : ''),
        como: 'Comprueba que bajar de X0 es a propósito: por ejemplo, al refrentar para no dejar un pequeño saliente en el centro, y entonces como mucho el radio de la punta. ' +
          'Si no lo es, puede ser un error de signo que manda la herramienta al otro lado del centro: corrige la cota. ' +
          (peor.radio !== undefined ? 'En el ejemplo, la X se queda en el radio de la punta.' : 'En el ejemplo, la X se queda en el centro; si das el radio de punta en la tabla de herramientas, se admite pasar el centro hasta ese radio.'),
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_COTAS,
        ...(peor.dudas ? { pendiente: true, idDuda: peor.dudas[0] } : {}),
      });
    }
    return ds;
  },
};
