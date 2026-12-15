import type { Referencia } from '../../dialectos/esquema';
import { figuraRapidoBruto } from '../figuras/rapido-bruto';
import { ejemploSinErrores, numeroParaBloque } from '../bloques';
import { HOLGURA, segmentoCortaRectangulo, type PuntoZX } from '../geometria-zx';
import { MaterialTorno } from '../material-torno';
import { comprobarE060Fresa } from './E060-fresa';
import { rangoDelBloque } from '../mecanizado';
import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { aCotaPrograma, recorrerTramos } from '../recorrido';
import type { Diagnostico, Regla } from '../regla';

const REF_G00: Referencia = { manual: '8055T', pagina: 292, seccion: '6.1 Posicionamiento rápido (G00)' };

/**
 * Rápido (G00) que entra en el material del bruto o lo atraviesa (solo con bruto). La fresa se comprueba en E060-fresa.ts.
 *
 * El material que queda se sigue con `MaterialTorno`: parte del bruto y quita lo que cortan los
 * movimientos de trabajo (G01, G02, G03 y los tramos de trabajo de los ciclos) en el orden en que
 * se ejecutan. Un rápido se comprueba contra el material que queda en ese momento.
 * - Tramos con posición incierta (tras G53, G74, un ciclo sin simular…) y el primer movimiento,
 *   que parte de un punto desconocido: no se mira el camino, nunca se da un error sobre una
 *   posición que no se conoce (E063 explica por qué). Solo cuenta un destino seguro (X y Z en
 *   cotas absolutas) que quede dentro del material. Un corte sin destino seguro deja el material
 *   sin conocer y la regla deja de comprobar.
 * - Una vez por tramo: tras un rápido que acaba dentro del material no se avisa otra vez hasta
 *   que un movimiento deja la herramienta fuera (evita el «atraviesa» del bloque de salida).
 * - Con el eje C activo (G15) se mecaniza con herramienta motorizada: el modelo de torneado no
 *   vale y la regla deja de comprobar.
 * - Un choque en un tramo que se apoya en una duda del manual (`idsDuda`) queda pendiente (aviso).
 * Un diagnóstico por bloque.
 */
export const E060: Regla = {
  codigo: 'E060',
  titulo: 'Rápido que entra en el bruto o lo atraviesa',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    if (ctx.dialecto.tipo === 'fresa') return comprobarE060Fresa(ctx);
    const bruto = ctx.bruto;
    if (!bruto || bruto.tipo !== 'cilindro') return [];
    const material = new MaterialTorno(bruto);
    const ds: Diagnostico[] = [];
    const avisados = new Set<number>();
    /** La herramienta quedó dentro del material tras un E060: no se repite hasta que salga. */
    let dentro = false;
    for (const t of recorrerTramos(ctx)) {
      const s = t.seg;
      const desde: PuntoZX = { z: s.desde.z, x: s.desde.x };
      const hasta: PuntoZX = { z: s.hasta.z, x: s.hasta.x };
      if (t.ejeC) { material.incierto = true; continue; }
      if (s.tipo !== 'rapido') {
        if (t.partidaConocida) material.quitar(s);
        else if (t.finalConocido) material.quitarDesde(hasta);
        else material.incierto = true;
      }
      if (material.incierto || !t.finalConocido) continue;
      const rects = material.rectangulos(HOLGURA);
      const entra = rects.some((r) => segmentoCortaRectangulo(hasta, hasta, r));
      if (dentro) { if (!entra) dentro = false; continue; }
      if (s.tipo !== 'rapido' || avisados.has(s.indiceBloque)) continue;
      const choca = entra || (t.partidaConocida && rects.some((r) => segmentoCortaRectangulo(desde, hasta, r)));
      if (!choca) continue;
      dentro = entra;
      const b = ctx.programa.bloques[s.indiceBloque];
      if (!b) continue;
      avisados.add(s.indiceBloque);
      const e = t.paso.despues;
      const deCiclo = s.deCiclo;
      const sujeto = deCiclo ? `Un rápido del ciclo ${deCiclo} del bloque «${b.texto.trim()}»` : `El rápido (G00) del bloque «${b.texto.trim()}»`;
      const que = entra
        ? `${sujeto} entra en el material del bruto: termina dentro de la pieza.`
        : `${sujeto} atraviesa el material del bruto aunque termine fuera de él.`;
      const dudas = s.idsDuda && s.idsDuda.length > 0 ? s.idsDuda : undefined;
      const propuesto = entra && !deCiclo
        ? `G00 X${numeroParaBloque(aCotaPrograma(hasta.x, 'x', e))} Z${numeroParaBloque(aCotaPrograma(bruto.zCara + 2, 'z', e))}\nG01 Z${numeroParaBloque(aCotaPrograma(hasta.z, 'z', e))}`
        : undefined;
      ds.push({
        codigo: 'E060',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que,
        porque: (esFagor(ctx.dialecto) ? 'Los desplazamientos en G00 se ejecutan con el avance rápido del parámetro máquina G00FEED, en línea recta entre el punto inicial y el final (pág. 292). ' : `G00 es el posicionamiento de movimiento rápido (${paginaDe(ctx.dialecto, 'rapido')}). `) +
          'G00 no es para cortar: si su camino pasa por material, la herramienta choca contra la pieza a la velocidad máxima de la máquina, y puede romperse la plaquita o la herramienta o soltarse la pieza del plato. ' +
          'Para saber qué material queda, esta comprobación parte del bruto que has indicado y quita lo que ya han cortado los movimientos de trabajo anteriores (G01, G02, G03 y las pasadas de los ciclos).' +
          (dudas ? ` Este tramo sale de una lectura del manual que está apuntada como duda (${dudas.join(', ')} en docs/DUDAS.md), así que el choque puede no darse en la máquina.` : ''),
        como: deCiclo
          ? `Llama al ciclo ${deCiclo} desde un punto fuera del material, separado de la pieza en X y en Z, para que sus rápidos de entrada y de retroceso no pasen por material sin cortar.`
          : 'Acércate en rápido solo hasta un punto fuera del material (a unos milímetros de la cara o del diámetro) y entra en la pieza con G01, al avance de trabajo. Si solo quieres pasar de una zona a otra, rodea la pieza: primero sube en X por encima del bruto y luego muévete en Z. ' +
            'En el ejemplo, el rápido se queda 2 mm por delante de la cara del bruto y el resto se hace con G01: ajusta las cotas a tu pieza.',
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        figura: () => figuraRapidoBruto({
          bruto: { diametro: bruto.diametro, longitud: bruto.longitud, zCara: bruto.zCara, zAmarre: bruto.zAmarre },
          ...(t.partidaConocida ? { desde } : {}), hasta, material: rects, cotaX: e.cotaX,
        }),
        referencia: esFagor(ctx.dialecto) ? REF_G00 : referenciaDe(ctx.dialecto, 'rapido'),
        ...(dudas ? { pendiente: true, idDuda: dudas[0] } : {}),
      });
    }
    return ds;
  },
};
