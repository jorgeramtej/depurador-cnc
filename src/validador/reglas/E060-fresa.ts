import { ejemploSinErrores, numeroParaBloque } from '../bloques';
import { figuraRapidoBrutoFresa } from '../figuras/rapido-bruto-fresa';
import { MaterialFresa } from '../material-fresa';
import { rangoDelBloque } from '../mecanizado';
import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { aCotaPrograma, recorrerTramos } from '../recorrido';
import type { ContextoValidacion, Diagnostico } from '../regla';

/**
 * E060 en la fresa: rápido (G00) que entra en el material del prisma o lo atraviesa.
 * Sigue el material con `MaterialFresa` (mapa de alturas): parte del prisma y quita lo que cortan
 * los movimientos de trabajo. Mismas cautelas que en el torno: un tramo de posición incierta solo
 * cuenta por su destino seguro, una vez por tramo, y un corte sin destino seguro deja de comprobar.
 * Si un corte anterior lo hizo una herramienta sin diámetro en la tabla, el choque es un aviso (sin
 * umbral de distancia): no se sabe cuánto material quitó a los lados, así que la comprobación es
 * aproximada. No se atribuye a una duda de la máquina: lo que falta es el diámetro.
 */
export function comprobarE060Fresa(ctx: ContextoValidacion): Diagnostico[] {
  const bruto = ctx.bruto;
  if (!bruto || bruto.tipo !== 'prisma') return [];
  const material = new MaterialFresa(bruto);
  const ds: Diagnostico[] = [];
  const avisados = new Set<number>();
  let dentro = false;
  const radioDe = (n: number | null): number | undefined => {
    const d = ctx.herramientas.find((h) => h.numero === n)?.diametro;
    return d !== undefined && d > 0 ? d / 2 : undefined;
  };
  for (const t of recorrerTramos(ctx)) {
    const s = t.seg;
    if (s.tipo !== 'rapido') {
      if (t.partidaConocida) material.cortar(s, radioDe(s.herramienta));
      else if (t.finalConocido) material.cortarEn(s.hasta, radioDe(s.herramienta));
      else material.incierto = true;
    }
    if (material.incierto || !t.finalConocido) continue;
    const entra = material.hayMaterialEn(s.hasta);
    if (dentro) { if (!entra) dentro = false; continue; }
    if (s.tipo !== 'rapido' || avisados.has(s.indiceBloque)) continue;
    const choque = material.primerChoque(t.partidaConocida ? s.desde : undefined, s.hasta);
    if (!choque) continue;
    dentro = entra;
    const b = ctx.programa.bloques[s.indiceBloque];
    if (!b) continue;
    avisados.add(s.indiceBloque);
    const e = t.paso.despues;
    const d = ctx.dialecto;
    const sujeto = s.deCiclo ? `Un rápido del ciclo ${s.deCiclo} del bloque «${b.texto.trim()}»` : `El rápido (G00) del bloque «${b.texto.trim()}»`;
    const que = entra
      ? `${sujeto} entra en el material del bruto: termina dentro de la pieza.`
      : `${sujeto} atraviesa el material del bruto aunque termine fuera de él.`;
    const dudas = s.idsDuda && s.idsDuda.length > 0 ? s.idsDuda : undefined;
    const propuesto = entra && !s.deCiclo
      ? `G00 X${numeroParaBloque(aCotaPrograma(s.hasta.x, 'x', e))} Y${numeroParaBloque(aCotaPrograma(s.hasta.y, 'y', e))} Z${numeroParaBloque(aCotaPrograma(bruto.max.z + 2, 'z', e))}\nG01 Z${numeroParaBloque(aCotaPrograma(s.hasta.z, 'z', e))}`
      : undefined;
    const aviso = choque.dudoso;
    const pendiente = dudas !== undefined;
    const nT = material.sinDiametro?.herramienta;
    const tSin = nT != null ? `T${nT}` : 'la herramienta que cortó';
    ds.push({
      codigo: 'E060',
      gravedad: aviso || pendiente ? 'aviso' : 'error',
      rango: rangoDelBloque(b),
      indiceBloque: b.indice,
      que,
      porque: (esFagor(d) ? `Los desplazamientos en G00 se ejecutan con el avance rápido del parámetro máquina G00FEED, en línea recta entre el punto inicial y el final (${paginaDe(d, 'rapido')}). ` : `G00 es el posicionamiento de movimiento rápido (${paginaDe(d, 'rapido')}). `) +
        'G00 no es para cortar: si su camino pasa por material, la fresa choca contra la pieza a la velocidad máxima de la máquina y puede romperse la herramienta, dañarse la pieza o desplazarse el amarre. ' +
        'Para saber qué material queda, esta comprobación parte del prisma que has indicado como bruto y quita lo que ya han cortado los movimientos de trabajo anteriores (G01, G02, G03 y las pasadas de los ciclos).' +
        (aviso ? ` Esta comprobación es aproximada porque el diámetro de ${tSin} no está en la tabla de herramientas: no se sabe cuánto material quitó a los lados y puede que el rápido pase por un hueco ya mecanizado.` : '') +
        (dudas ? ` Este tramo sale de una lectura del manual que está apuntada como duda (${dudas.join(', ')} en docs/DUDAS.md), así que el choque puede no darse en la máquina.` : ''),
      como: (s.deCiclo
        ? `Llama al ciclo ${s.deCiclo} desde un punto fuera del material, por encima de la cara superior, para que sus rápidos de entrada y de retroceso no pasen por material sin cortar.`
        : 'Acércate en rápido solo hasta un punto por encima del material (a unos milímetros de la cara superior) y entra en la pieza con G01, al avance de trabajo. Si solo quieres pasar de una zona a otra, sube primero en Z por encima del bruto y luego muévete en X e Y. ' +
          'En el ejemplo, el rápido se queda 2 mm por encima de la cara superior del bruto y el resto se hace con G01: ajusta las cotas a tu pieza.') +
        (aviso ? ` Para que la comprobación sea exacta, añade el diámetro de ${tSin} en la tabla de herramientas.` : ''),
      ...(propuesto && ejemploSinErrores(propuesto, d) ? { ejemplo: propuesto } : {}),
      figura: () => figuraRapidoBrutoFresa({
        min: bruto.min, max: bruto.max, ...(t.partidaConocida ? { desde: s.desde } : {}), hasta: s.hasta,
        choque: choque.punto, material: material.perfilX(choque.punto.y),
      }),
      referencia: referenciaDe(d, 'rapido'),
      ...(pendiente ? { pendiente: true, idDuda: dudas[0]! } : {}),
    });
  }
  return ds;
}
