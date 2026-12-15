import { ACENTO, camino, colocarEtiquetas, crearEscala, crearLienzo, el, etiquetaPunto, etiquetaX, formato, linea, marcador, round, type CotaX, type EtiquetaPorColocar, type PuntoZX } from './comun';
import type { RectanguloZX } from '../geometria-zx';

export interface DatosRapidoBruto {
  /** Bruto cilíndrico: Ø, longitud, Z de la cara frontal y Z donde empieza el plato. */
  bruto: { diametro: number; longitud: number; zCara: number; zAmarre: number };
  /** Principio del rápido, si se conoce (coordenadas internas: mm, X en radio). */
  desde?: PuntoZX;
  /** Final del rápido. */
  hasta: PuntoZX;
  /** Material que queda en ese momento (si no se da, todo el bruto). */
  material?: RectanguloZX[];
  cotaX?: CotaX;
}

interface Intervalo { t0: number; t1: number }

/** Parte del segmento a-b dentro del rectángulo (recorte de Liang-Barsky), o null. */
function recorte(a: PuntoZX, b: PuntoZX, r: RectanguloZX): Intervalo | null {
  const dz = b.z - a.z, dx = b.x - a.x;
  let t0 = 0, t1 = 1;
  const bordes: [number, number][] = [[-dz, a.z - r.zMin], [dz, r.zMax - a.z], [-dx, a.x - r.xMin], [dx, r.xMax - a.x]];
  for (const [p, q] of bordes) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return t0 <= t1 ? { t0, t1 } : null;
}

/** Puntos donde el rápido entra en el material y sale de él (los intervalos contiguos se unen). */
export function interseccionesConMaterial(desde: PuntoZX, hasta: PuntoZX, rects: RectanguloZX[]): PuntoZX[] {
  const ints = rects.map((r) => recorte(desde, hasta, r)).filter((i): i is Intervalo => i !== null).sort((a, b) => a.t0 - b.t0);
  const unidos: Intervalo[] = [];
  for (const i of ints) {
    const ultimo = unidos[unidos.length - 1];
    if (ultimo && i.t0 <= ultimo.t1 + 1e-6) ultimo.t1 = Math.max(ultimo.t1, i.t1);
    else unidos.push({ ...i });
  }
  const en = (t: number): PuntoZX => ({ z: desde.z + (hasta.z - desde.z) * t, x: desde.x + (hasta.x - desde.x) * t });
  const salida: PuntoZX[] = [];
  for (const i of unidos) {
    if (i.t0 > 1e-9) salida.push(en(i.t0));
    if (i.t1 < 1 - 1e-9) salida.push(en(i.t1));
  }
  return salida;
}

/**
 * E060: un rápido (G00) entra en el material o lo atraviesa. Dibuja el bruto en el plano ZX, la
 * zona del plato, el rápido y los puntos donde entra y sale del material (resaltados).
 */
export function figuraRapidoBruto(datos: DatosRapidoBruto): SVGSVGElement {
  const cotaX = datos.cotaX ?? 'radio';
  const b = datos.bruto;
  const r = b.diametro / 2;
  const zMin = b.zCara - b.longitud;
  const bruto: RectanguloZX = { zMin, zMax: b.zCara, xMin: -r, xMax: r };
  const zPlatoIni = Math.min(zMin, b.zAmarre) - 0.2 * b.longitud;
  const plato: RectanguloZX = { zMin: zPlatoIni, zMax: b.zAmarre, xMin: -r * 1.5, xMax: r * 1.5 };
  const material = datos.material && datos.material.length > 0 ? datos.material : [bruto];
  const puntos = datos.desde ? interseccionesConMaterial(datos.desde, datos.hasta, material) : [];
  // Final dentro del material (sin principio conocido, o rápido que acaba dentro): ese punto es el que choca.
  const finalDentro = material.some((m) => datos.hasta.z >= m.zMin && datos.hasta.z <= m.zMax && datos.hasta.x >= m.xMin && datos.hasta.x <= m.xMax);
  const resaltados = puntos.length > 0 ? puntos : finalDentro ? [datos.hasta] : [];

  const esquinas = (m: RectanguloZX): PuntoZX[] => [{ z: m.zMin, x: m.xMin }, { z: m.zMax, x: m.xMax }];
  const escala = crearEscala([...esquinas(bruto), ...esquinas(plato), ...(datos.desde ? [datos.desde] : []), datos.hasta]);
  const lienzo = crearLienzo(
    'Rápido que entra en el bruto',
    `Corte del bruto en el plano ZX: cilindro de diámetro ${formato(b.diametro)} mm, de Z${formato(zMin)} a Z${formato(b.zCara)}, y el plato desde Z${formato(b.zAmarre)}. ` +
      `El rápido (G00) ${datos.desde ? `va de ${etiquetaPunto(datos.desde, cotaX)} ` : 'llega '}a ${etiquetaPunto(datos.hasta, cotaX)} y pasa por el material${resaltados.length ? ` en ${resaltados.map((p) => etiquetaPunto(p, cotaX)).join(' y ')}` : ''}.`,
    cotaX, escala,
  );
  const { svg } = lienzo;
  const rect = (papel: string, m: RectanguloZX, atributos: Record<string, string | number>): void => {
    const x = escala.px(m.zMin), y = escala.py(m.xMax);
    svg.appendChild(el('rect', { x: round(x), y: round(y), width: round(escala.px(m.zMax) - x), height: round(escala.py(m.xMin) - y), 'data-papel': papel, ...atributos }));
  };
  rect('plato', plato, { 'fill-opacity': 0.12, fill: 'currentColor', 'stroke-dasharray': '2 3' });
  rect('bruto', bruto, { 'stroke-dasharray': '8 4' });
  if (datos.material && datos.material.length > 0) for (const m of material) rect('material', m, { fill: 'currentColor', 'fill-opacity': 0.22, stroke: 'none' });
  else rect('material', bruto, { fill: 'currentColor', 'fill-opacity': 0.22, stroke: 'none' });
  linea(lienzo, 'eje-giro', { z: plato.zMin, x: 0 }, { z: bruto.zMax + Math.max(b.longitud, 10) * 0.15, x: 0 }, { guiones: '14 3 2 3', grosor: 1 });

  if (datos.desde) {
    camino(lienzo, 'rapido', [datos.desde, datos.hasta], { acento: true, guiones: '9 5', grosor: 2.5 });
    marcador(lienzo, 'inicio-rapido', datos.desde, { relleno: 'neutro', radio: 4 });
  }
  marcador(lienzo, 'final-rapido', datos.hasta, { relleno: 'neutro', radio: 4 });
  for (const p of resaltados) marcador(lienzo, 'interseccion', p, { relleno: 'acento', radio: 7 });

  // Etiquetas al final, sin pisarse (todo suele caer junto a la esquina del bruto): las del choque y del
  // rápido primero, que son las que explican el fallo; las del bruto y el plato, donde quede sitio.
  const acento = { style: `fill:${ACENTO};paint-order:stroke;stroke:var(--figura-fondo, Canvas);stroke-width:4px`, 'font-weight': 'bold' };
  const etiquetas: EtiquetaPorColocar[] = [
    ...resaltados.map((p, i): EtiquetaPorColocar => ({
      papel: 'etiqueta-interseccion', p, texto: `Choca en ${etiquetaX(Math.round(p.x * 10) / 10, cotaX)} Z${formato(Math.round(p.z * 10) / 10)}`, extra: acento,
      preferidas: [[14, 26 + i * 18, 'start'], [-14, 26 + i * 18, 'end']],
    })),
    ...(datos.desde ? [{ papel: 'etiqueta-inicio-rapido', p: datos.desde, texto: `Rápido desde ${etiquetaPunto(datos.desde, cotaX)}`, preferidas: [[10, -10, 'start'], [-10, -10, 'end']] } as EtiquetaPorColocar] : []),
    { papel: 'etiqueta-final-rapido', p: datos.hasta, texto: `G00 a ${etiquetaPunto(datos.hasta, cotaX)}`, preferidas: [[-10, 22, 'end'], [10, 22, 'start']] },
    { papel: 'etiqueta-bruto', p: { z: bruto.zMax, x: bruto.xMax }, texto: `Bruto Ø${formato(b.diametro)}`, preferidas: [[-6, -8, 'end'], [-6, 20, 'end']] },
    { papel: 'etiqueta-plato', p: { z: plato.zMin, x: plato.xMax }, texto: 'Zona de amarre (plato)', preferidas: [[4, -8, 'start'], [4, 20, 'start']] },
  ];
  colocarEtiquetas(lienzo, etiquetas, [...(datos.desde ? [datos.desde] : []), datos.hasta, ...resaltados]);
  return svg;
}
