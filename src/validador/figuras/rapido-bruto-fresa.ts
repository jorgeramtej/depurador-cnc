import { ACENTO, colocarEtiquetas, camino, crearEscala, crearLienzo, el, formato, linea, marcador, round, type EtiquetaPorColocar, type PuntoZX } from './comun';
import type { RectanguloZX } from '../geometria-zx';
import type { Posicion } from '../../nucleo/estado-modal';

export interface DatosRapidoBrutoFresa {
  /** Esquinas del bruto prismático en coordenadas de pieza. */
  min: Posicion;
  max: Posicion;
  desde?: Posicion;
  hasta: Posicion;
  /** Punto donde el rápido toca el material. */
  choque: Posicion;
  /** Corte del material que queda en el plano Y del choque (vista XZ; `zMin..zMax` es X y `xMin..xMax` es Z). */
  material: RectanguloZX[];
}

/** Proyección en la vista XZ de las figuras: X va en horizontal (campo `z`) y Z en vertical (campo `x`). */
const vistaXZ = (p: Posicion): PuntoZX => ({ z: p.x, x: p.z });
const nombre = (p: PuntoZX): string => `X${formato(p.z)} Z${formato(p.x)}`;

/**
 * E060 en la fresa: un rápido (G00) entra en el material del bruto o lo atraviesa. Dibuja el corte del bruto
 * en el plano XZ a la Y del choque (X en horizontal, Z hacia arriba), el material que queda en ese momento,
 * el rápido proyectado y el punto donde toca el material.
 */
export function figuraRapidoBrutoFresa(d: DatosRapidoBrutoFresa): SVGSVGElement {
  const bruto: RectanguloZX = { zMin: d.min.x, zMax: d.max.x, xMin: d.min.z, xMax: d.max.z };
  const desde = d.desde ? vistaXZ(d.desde) : undefined;
  const hasta = vistaXZ(d.hasta);
  const choque = vistaXZ(d.choque);
  const esquinas = (m: RectanguloZX): PuntoZX[] => [{ z: m.zMin, x: m.xMin }, { z: m.zMax, x: m.xMax }];
  const escala = crearEscala([...esquinas(bruto), ...(desde ? [desde] : []), hasta], 4);
  const lienzo = crearLienzo(
    'Rápido que entra en el bruto',
    `Corte del bruto en el plano XZ a Y${formato(d.choque.y)}: prisma de X${formato(d.min.x)} a X${formato(d.max.x)} y de Z${formato(d.min.z)} a Z${formato(d.max.z)}. ` +
      `El rápido (G00) ${desde ? `va de ${nombre(desde)} ` : 'llega '}a ${nombre(hasta)} y toca el material en ${nombre(choque)}.`,
    'radio', escala, `Corte a Y${formato(d.choque.y)}; el rápido se proyecta en este plano.`, { horizontal: 'X', vertical: 'Z' },
  );
  const { svg } = lienzo;
  const rect = (papel: string, m: RectanguloZX, atributos: Record<string, string | number>): void => {
    const x = escala.px(m.zMin), y = escala.py(m.xMax);
    svg.appendChild(el('rect', { x: round(x), y: round(y), width: round(escala.px(m.zMax) - x), height: round(escala.py(m.xMin) - y), 'data-papel': papel, ...atributos }));
  };
  rect('bruto', bruto, { 'stroke-dasharray': '8 4' });
  for (const m of d.material) rect('material', m, { fill: 'currentColor', 'fill-opacity': 0.22, stroke: 'none' });
  if (desde) {
    camino(lienzo, 'rapido', [desde, hasta], { acento: true, guiones: '9 5', grosor: 2.5 });
    marcador(lienzo, 'inicio-rapido', desde, { relleno: 'neutro', radio: 4 });
  }
  marcador(lienzo, 'final-rapido', hasta, { relleno: 'neutro', radio: 4 });
  marcador(lienzo, 'interseccion', choque, { relleno: 'acento', radio: 7 });
  linea(lienzo, 'cara-superior', { z: d.min.x, x: d.max.z }, { z: d.max.x, x: d.max.z }, { grosor: 1, guiones: '2 3' });
  const acento = { style: `fill:${ACENTO};paint-order:stroke;stroke:var(--figura-fondo, Canvas);stroke-width:4px`, 'font-weight': 'bold' };
  const etiquetas: EtiquetaPorColocar[] = [
    { papel: 'etiqueta-interseccion', p: choque, texto: `Choca en ${nombre(choque)}`, extra: acento, preferidas: [[14, 26, 'start'], [-14, 26, 'end']] },
    ...(desde ? [{ papel: 'etiqueta-inicio-rapido', p: desde, texto: `Rápido desde ${nombre(desde)}`, preferidas: [[10, -10, 'start'], [-10, -10, 'end']] } as EtiquetaPorColocar] : []),
    { papel: 'etiqueta-final-rapido', p: hasta, texto: `G00 a ${nombre(hasta)}`, preferidas: [[-10, 22, 'end'], [10, 22, 'start']] },
    { papel: 'etiqueta-bruto', p: { z: bruto.zMax, x: bruto.xMax }, texto: `Bruto hasta Z${formato(d.max.z)}`, preferidas: [[-6, -8, 'end'], [-6, 20, 'end']] },
  ];
  colocarEtiquetas(lienzo, etiquetas, [...(desde ? [desde] : []), hasta, choque]);
  return svg;
}
