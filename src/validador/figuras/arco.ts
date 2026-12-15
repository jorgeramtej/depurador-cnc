import type { Posicion } from '../../nucleo/estado-modal';
import {
  ACENTO, ALTO, ANCHO, camino, crearEscala, crearLienzo, el, etiquetaPunto, FONDO, formato, linea, marcador, muestrearArco, round, texto,
  type CotaX, type PuntoZX,
} from './comun';

export interface DatosFiguraArco {
  /** Punto de partida programado (coordenadas internas: mm, X en radio). */
  desde: Posicion;
  /** Punto final programado, que no cae en la circunferencia. */
  hasta: Posicion;
  /** Centro: punto de partida + (I, K). */
  centro: Posicion;
  radioInicio: number;
  radioFin: number;
  /** G02 = horario, G03 = antihorario (8055T, pág. 294). Por defecto antihorario. */
  sentido?: 'horario' | 'antihorario';
  /** Cómo escribió X el alumno: decide la etiqueta de las cotas. Por defecto radio. */
  cotaX?: CotaX;
}

const zx = (p: Posicion): PuntoZX => ({ z: p.z, x: p.x });

/**
 * E011: el punto final de un arco no está a la misma distancia del centro que el de partida.
 * Dibuja el centro, el arco que debería recorrerse (circunferencia por el punto de partida, a
 * trazos), el punto donde tendría que acabar (el más cercano de esa circunferencia) y el final
 * incoherente programado, con la diferencia de radios en mm.
 */
export function figuraArco(datos: DatosFiguraArco): SVGSVGElement {
  const cotaX = datos.cotaX ?? 'radio';
  const sentido = datos.sentido ?? 'antihorario';
  const c = zx(datos.centro);
  const inicio = zx(datos.desde);
  const fin = zx(datos.hasta);
  const R = datos.radioInicio;
  let dz = fin.z - c.z, dx = fin.x - c.x;
  let d = Math.hypot(dz, dx);
  if (d < 1e-9) { dz = inicio.z - c.z; dx = inicio.x - c.x; d = Math.hypot(dz, dx) || 1; }
  const esperado: PuntoZX = { z: c.z + (dz * R) / d, x: c.x + (dx * R) / d };
  const diferencia = Math.abs(datos.radioFin - datos.radioInicio);

  const arco = muestrearArco(c, R, inicio, esperado, sentido);
  // Hacia qué lado del centro caen los puntos: las etiquetas se ponen fuera del círculo, en una columna reservada de ese lado.
  const fuera = (p: PuntoZX): { ux: number; uy: number } => {
    const n = Math.hypot(p.z - c.z, p.x - c.x) || 1;
    return { ux: (p.z - c.z) / n, uy: -(p.x - c.x) / n }; // en pantalla, X positiva es hacia arriba
  };
  const lateral = [inicio, esperado, fin].some((p) => Math.abs(fuera(p).ux) > 0.3);
  const ladoIzq = fuera(fin).ux + fuera(inicio).ux <= 0;
  const reserva = lateral ? (ladoIzq ? { izq: 170 } : { der: 190 }) : { izq: 170 };
  const escala = crearEscala([c, inicio, fin, esperado, ...arco], 4, reserva);
  const lienzo = crearLienzo(
    'Arco con el punto final fuera de la circunferencia',
    `El arco empieza en ${etiquetaPunto(inicio, cotaX)} y su centro es ${etiquetaPunto(c, cotaX)}, a ${formato(R)} mm del inicio. ` +
      `El punto final programado, ${etiquetaPunto(fin, cotaX)}, está a ${formato(datos.radioFin)} mm del centro: ${formato(diferencia)} mm de diferencia. ` +
      `El punto donde debería acabar para estar en la circunferencia es ${etiquetaPunto(esperado, cotaX)}. Sentido: ${sentido === 'horario' ? 'horario (G02)' : 'antihorario (G03)'}.`,
    cotaX, escala,
    `Arco ${sentido === 'horario' ? 'horario (G02)' : 'antihorario (G03)'}`,
  );
  const { svg } = lienzo;

  // Radios: del centro al inicio y del centro al final programado.
  linea(lienzo, 'radio-inicio', c, inicio, { grosor: 1, guiones: '1 3' });
  linea(lienzo, 'radio-final', c, fin, { grosor: 1, guiones: '1 3', acento: true });
  // Circunferencia por el punto de partida (a trazos), hasta el punto donde debería acabar.
  camino(lienzo, 'circunferencia', arco, { guiones: '8 5' });

  // Diferencia radial: tramo sólido del punto esperado al final programado.
  linea(lienzo, 'diferencia', esperado, fin, { acento: true, grosor: 3 });

  marcador(lienzo, 'centro', c, { relleno: 'vacio', radio: 4 });
  marcador(lienzo, 'inicio', inicio, { relleno: 'neutro' });
  marcador(lienzo, 'final-esperado', esperado, { relleno: 'vacio', radio: 6, discontinuo: true });
  marcador(lienzo, 'final-incoherente', fin, { relleno: 'acento', radio: 6 });

  // Etiquetas, cada una junto a su punto (fuera del círculo); si no caben juntas se apartan y se unen con una línea guía.
  const acento = { style: `fill:${ACENTO};paint-order:stroke;stroke:var(--figura-fondo, Canvas);stroke-width:4px`, 'font-weight': 'bold' };
  interface Etiq { papel: string; punto: string; p: PuntoZX; t: string; x: number; y: number; anclaje: 'start' | 'end' | 'middle'; extra: Record<string, string | number> }
  const ancho = (e: { t: string; extra: Record<string, string | number> }): number => e.t.length * (e.extra['font-weight'] === 'bold' ? 8.2 : 7.4);
  const caja = (e: Etiq): { x0: number; x1: number; y0: number; y1: number } => {
    const w = ancho(e);
    const x0 = e.anclaje === 'start' ? e.x : e.anclaje === 'end' ? e.x - w : e.x - w / 2;
    return { x0, x1: x0 + w, y0: e.y - 13, y1: e.y + 4 };
  };
  const nueva = (papel: string, punto: string, p: PuntoZX, t: string, extra: Record<string, string | number> = {}): Etiq => {
    const u = fuera(p);
    const sx = escala.px(p.z), sy = escala.py(p.x);
    const lado = Math.abs(u.ux) > 0.3;
    return {
      papel, punto, p, t, extra,
      x: sx + (lado ? Math.sign(u.ux) * 34 : u.ux * 34), y: sy + u.uy * 34 + (lado ? 5 : u.uy > 0 ? 14 : -6),
      anclaje: lado ? (u.ux > 0 ? 'start' : 'end') : 'middle',
    };
  };
  const etiquetas: Etiq[] = [
    nueva('etiqueta-inicio', 'inicio', inicio, `Inicio ${etiquetaPunto(inicio, cotaX)}`),
    nueva('etiqueta-final-esperado', 'final-esperado', esperado, `Debería acabar aquí ${etiquetaPunto(esperado, cotaX)}`),
    nueva('etiqueta-final-incoherente', 'final-incoherente', fin, `Final programado ${etiquetaPunto(fin, cotaX)}`, acento),
    nueva('etiqueta-diferencia', 'final-incoherente', fin, `Diferencia: ${formato(diferencia)} mm`, acento),
  ];
  const centroEtiq: Etiq = {
    papel: 'etiqueta-centro', punto: 'centro', p: c, t: `Centro (I, K) ${etiquetaPunto(c, cotaX)}`, extra: {},
    x: escala.px(c.z), y: escala.py(c.x) + 26, anclaje: 'middle',
  };
  const todas = [...etiquetas, centroEtiq];
  const choca = (a: Etiq, b: Etiq): boolean => {
    const p = caja(a), q = caja(b);
    return p.x0 < q.x1 + 4 && q.x0 < p.x1 + 4 && p.y0 < q.y1 + 2 && q.y0 < p.y1 + 2;
  };
  for (let pasada = 0; pasada < 60; pasada++) {
    let movido = false;
    const orden = [...todas].sort((a, b) => a.y - b.y);
    for (let i = 0; i < orden.length; i++) for (let j = i + 1; j < orden.length; j++) {
      if (choca(orden[i], orden[j])) { orden[j].y += 18; movido = true; }
    }
    if (!movido) break;
  }
  // Primero todas las líneas guía y después los textos, cada uno sobre un fondo: así ninguna línea
  // (guía, radio ni circunferencia) cruza una etiqueta.
  for (const e of todas) {
    const px = escala.px(e.p.z), py = escala.py(e.p.x);
    const c0 = caja(e);
    const gx = Math.min(Math.max(px, c0.x0 - 3), c0.x1 + 3), gy = Math.min(Math.max(py, c0.y0), c0.y1);
    const lejos = Math.hypot(gx - px, gy - py) > 16;
    if (lejos) {
      // Línea guía del punto al borde más cercano de su etiqueta.
      const ex = e.anclaje === 'middle' ? gx : e.anclaje === 'start' ? e.x - 3 : e.x + 3;
      svg.appendChild(el('line', { x1: round(px), y1: round(py), x2: round(ex), y2: round(e.anclaje === 'middle' ? (py < e.y ? e.y - 14 : e.y + 5) : e.y - 5), 'data-papel': 'guia', 'data-etiqueta': e.papel, 'stroke-width': 1 }));
    }
  }
  // Detalle ampliado: si la diferencia se ve muy pequeña, una caja con los dos finales a otra escala.
  if (diferencia * escala.k < 40 && diferencia > 0) {
    const mz = (esperado.z + fin.z) / 2, mx = (esperado.x + fin.x) / 2;
    const kz = 56 / diferencia;
    const W = 210, H = 134;
    // Sitio de la caja: el preferido (lado libre, lejos de las etiquetas) y, si pisa alguna etiqueta, otra esquina.
    const bxPref = lateral && !ladoIzq ? ANCHO - 10 - W : 10;
    const mediaY = todas.reduce((s2, e) => s2 + e.y, 0) / todas.length;
    const byPref = mediaY > 200 ? 10 : 188;
    const bxOtro = bxPref === 10 ? ANCHO - 10 - W : 10;
    const byOtro = byPref === 10 ? 188 : 10;
    const pisa = (x: number, y: number): boolean => todas.some((e) => {
      const q = caja(e);
      return q.x0 - 3 < x + W && x < q.x1 + 3 && q.y0 - 3 < y + H && y < q.y1 + 3;
    });
    const puntos = [inicio, c, fin, esperado].map((q) => ({ x: escala.px(q.z), y: escala.py(q.x) }));
    const libre = (x: number, y: number): boolean => !pisa(x, y) && puntos.every((q) => q.x < x - 10 || q.x > x + W + 10 || q.y < y - 10 || q.y > y + H + 10);
    // Primero las cuatro esquinas; si no, cualquier sitio por encima de la leyenda de ejes (que ocupa los últimos 60 px).
    const candidatos: number[][] = [[bxPref, byPref], [bxPref, byOtro], [bxOtro, byPref], [bxOtro, byOtro]];
    for (let y = 10; y <= ALTO - 62 - H; y += 2) for (let x = 10; x <= ANCHO - 10 - W; x += 5) candidatos.push([x, y]);
    const sitio = candidatos.find(([x, y]) => libre(x!, y!)) ?? [bxPref, byPref];
    const [bx, by] = sitio as [number, number];
    const cx = bx + W / 2, cy = by + 62;
    const dz = (z: number): number => round(cx + (z - mz) * kz);
    const dx = (x: number): number => round(cy - (x - mx) * kz);
    const g = el('g', { 'data-papel': 'detalle-ampliado', 'data-aumento': round(kz / escala.k) });
    g.appendChild(el('rect', { x: bx, y: by, width: W, height: H, rx: 4, 'stroke-width': 1.5, style: 'fill:var(--figura-fondo, Canvas)' }));
    // Circunferencia en el detalle: perpendicular al radio, por el punto esperado.
    const rz = esperado.z - c.z, rx = esperado.x - c.x, rn = Math.hypot(rz, rx) || 1;
    const tz = -rx / rn, tx = rz / rn; // tangente
    g.appendChild(el('line', { x1: dz(esperado.z - tz * 30 / kz), y1: dx(esperado.x - tx * 30 / kz), x2: dz(esperado.z + tz * 30 / kz), y2: dx(esperado.x + tx * 30 / kz), 'stroke-dasharray': '8 5', 'data-papel': 'detalle-circunferencia' }));
    g.appendChild(el('line', { x1: dz(esperado.z), y1: dx(esperado.x), x2: dz(fin.z), y2: dx(fin.x), 'stroke-width': 3, style: `stroke:${ACENTO}`, 'data-papel': 'detalle-diferencia' }));
    g.appendChild(el('circle', { cx: dz(esperado.z), cy: dx(esperado.x), r: 5, 'stroke-width': 2, 'stroke-dasharray': '3 2', style: `stroke:${ACENTO}`, 'data-papel': 'detalle-esperado' }));
    g.appendChild(el('circle', { cx: dz(fin.z), cy: dx(fin.x), r: 5, 'stroke-width': 2, style: `fill:${ACENTO};stroke:${ACENTO}`, 'data-papel': 'detalle-final' }));
    const ey = dx(esperado.x), fy = dx(fin.x);
    const esperadoArriba = ey <= fy;
    g.appendChild(texto(dz(esperado.z), esperadoArriba ? ey - 12 : ey + 22, 'Debería acabar', { 'text-anchor': 'middle', 'data-papel': 'detalle-etiqueta-esperado' }));
    g.appendChild(texto(dz(fin.z), esperadoArriba ? fy + 22 : fy - 12, 'Programado', { 'text-anchor': 'middle', 'data-papel': 'detalle-etiqueta-final', ...acento }));
    g.appendChild(texto(bx + 8, by + H - 8, `Ampliado ×${Math.round(kz / escala.k)}: ${formato(diferencia)} mm`, { 'font-size': 12, 'data-papel': 'detalle-titulo' }));
    // Marca en el dibujo principal de la zona ampliada.
    svg.appendChild(el('circle', { cx: round(escala.px(mz)), cy: round(escala.py(mx)), r: 14, 'stroke-width': 1, 'stroke-dasharray': '2 3', 'data-papel': 'zona-ampliada' }));
    svg.appendChild(g);
  }

  // Las etiquetas, lo último: encima de las líneas y del detalle, cada una sobre su fondo.
  for (const e of todas) {
    const c0 = caja(e);
    svg.appendChild(el('rect', {
      x: round(c0.x0 - 2), y: round(c0.y0 - 1), width: round(c0.x1 - c0.x0 + 4), height: round(c0.y1 - c0.y0 + 3), rx: 2,
      fill: FONDO, 'fill-opacity': 0.88, stroke: 'none', 'data-papel': 'fondo-etiqueta', 'data-etiqueta': e.papel,
    }));
    svg.appendChild(texto(round(e.x), round(e.y), e.t, { 'data-papel': e.papel, 'data-punto': e.punto, 'text-anchor': e.anclaje, ...e.extra }));
  }

  return svg;
}
