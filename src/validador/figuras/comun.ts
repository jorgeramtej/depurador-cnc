/*
 * Utilidades comunes de las figuras explicativas (SVG). Funciones puras: crean el árbol con
 * `document.createElementNS` y no leen nada más del entorno.
 *
 * Convenio del torno como lo dibuja el manual del 8055T: Z horizontal (positiva a la derecha) y
 * X vertical (positiva hacia arriba). Internamente X va en RADIO; la etiqueta de cada punto la
 * escribe como la escribió el alumno (diámetro si `cotaX` es 'diametro').
 *
 * Estilo: el trazo neutro es `currentColor`; el único acento es la variable CSS
 * `--figura-acento` (con valor por defecto) y el fondo de las etiquetas `--figura-fondo`.
 * Nada depende solo del color: lo importante lleva además trazo discontinuo o texto.
 */

export const NS = 'http://www.w3.org/2000/svg';
export const ANCHO = 640;
export const ALTO = 400;

export const ACENTO = 'var(--figura-acento, #c2410c)';
export const FONDO = 'var(--figura-fondo, Canvas)';

/** Zona del lienzo donde va el dibujo (el resto son márgenes y la leyenda de ejes). */
const AREA = { x0: 70, y0: 58, x1: ANCHO - 40, y1: ALTO - 96 };

/** Punto del plano ZX en unidades internas (mm, X en radio). */
export interface PuntoZX { z: number; x: number }

export type CotaX = 'diametro' | 'radio';

type Atributos = Record<string, string | number>;

export function el<K extends string>(nombre: K, atributos: Atributos = {}, texto?: string): SVGElement {
  const e = document.createElementNS(NS, nombre) as SVGElement;
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  if (texto !== undefined) e.textContent = texto;
  return e;
}

/** Número para una etiqueta: coma decimal, hasta 3 decimales, sin ceros de más. */
export function formato(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return String(Object.is(r, -0) ? 0 : r).replace('.', ',');
}

/** Etiqueta de la cota X como la escribe el alumno (diámetro: el doble del radio interno). */
export const etiquetaX = (xRadio: number, cotaX: CotaX): string => `X${formato(cotaX === 'diametro' ? xRadio * 2 : xRadio)}`;
export const etiquetaZ = (z: number): string => `Z${formato(z)}`;
export const etiquetaPunto = (p: PuntoZX, cotaX: CotaX): string => `${etiquetaX(p.x, cotaX)} ${etiquetaZ(p.z)}`;

export interface Escala {
  /** Píxeles por mm (el mismo en Z y en X: sin deformar). */
  k: number;
  px(z: number): number;
  py(x: number): number;
}

/**
 * Escala que mete los puntos en el área de dibujo conservando la proporción. Si el dibujo es
 * minúsculo (todos los puntos casi juntos) se le da un tamaño mínimo para que no se dispare la ampliación.
 */
export function crearEscala(puntos: PuntoZX[], minimoMm = 4, reserva: { izq?: number; der?: number } = {}): Escala {
  const area = { ...AREA, x0: AREA.x0 + (reserva.izq ?? 0), x1: AREA.x1 - (reserva.der ?? 0) };
  const zs = puntos.map((p) => p.z);
  const xs = puntos.map((p) => p.x);
  const zMin = Math.min(...zs), zMax = Math.max(...zs), xMin = Math.min(...xs), xMax = Math.max(...xs);
  const spanZ = Math.max(zMax - zMin, minimoMm);
  const spanX = Math.max(xMax - xMin, minimoMm);
  const k = Math.min((area.x1 - area.x0) / spanZ, (area.y1 - area.y0) / spanX);
  const ox = area.x0 + ((area.x1 - area.x0) - spanZ * k) / 2 + ((spanZ - (zMax - zMin)) / 2) * k;
  const oy = area.y0 + ((area.y1 - area.y0) - spanX * k) / 2 + ((spanX - (xMax - xMin)) / 2) * k;
  return { k, px: (z) => ox + (z - zMin) * k, py: (x) => oy + (xMax - x) * k };
}

export interface Lienzo { svg: SVGSVGElement; escala: Escala }

/** SVG vacío con `viewBox`, título y descripción en español y la leyenda de ejes. */
export function crearLienzo(titulo: string, descripcion: string, cotaX: CotaX, escala: Escala, leyendaExtra?: string, ejes?: { horizontal: string; vertical: string }): Lienzo {
  const svg = document.createElementNS(NS, 'svg') as SVGSVGElement;
  svg.setAttribute('viewBox', `0 0 ${ANCHO} ${ALTO}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('xmlns', NS);
  svg.setAttribute('font-family', 'system-ui, sans-serif');
  svg.setAttribute('font-size', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.appendChild(el('title', {}, titulo));
  svg.appendChild(el('desc', {}, descripcion));
  svg.appendChild(leyendaDeEjes(cotaX, leyendaExtra, ejes));
  return { svg, escala };
}

function leyendaDeEjes(cotaX: CotaX, extra?: string, ejes?: { horizontal: string; vertical: string }): SVGElement {
  const g = el('g', { 'data-papel': 'leyenda-ejes' });
  const y = ALTO - 22;
  const flecha = (x1: number, y1: number, x2: number, y2: number): SVGElement => el('path', { d: `M${x1} ${y1}L${x2} ${y2}` });
  g.appendChild(flecha(20, y, 56, y));
  g.appendChild(el('path', { d: `M50 ${y - 5}L56 ${y}L50 ${y + 5}` }));
  g.appendChild(flecha(20, y, 20, y - 36));
  g.appendChild(el('path', { d: `M15 ${y - 30}L20 ${y - 36}L25 ${y - 30}` }));
  g.appendChild(texto(62, y + 5, ejes ? `+${ejes.horizontal}` : '+Z', { 'data-papel': 'eje-z' }));
  g.appendChild(texto(26, y - 34, ejes ? `+${ejes.vertical}` : '+X', { 'data-papel': 'eje-x' }));
  g.appendChild(texto(100, y + 5, ejes ? `${ejes.horizontal} a la derecha, ${ejes.vertical} hacia arriba.` : cotaX === 'diametro' ? 'Z a la derecha, X hacia arriba. X en diámetros, como en el programa.' : 'Z a la derecha, X hacia arriba. X en radios, como en el programa.', { 'font-size': 12 }, false));
  if (extra) g.appendChild(texto(100, y - 12, extra, { 'font-size': 12 }, false));
  return g;
}

/** Texto con un halo del color del fondo para que se lea sobre el dibujo. */
export function texto(x: number, y: number, contenido: string, extra: Atributos = {}, halo = true): SVGElement {
  return el('text', {
    x, y, fill: 'currentColor', stroke: 'none',
    ...(halo ? { style: `paint-order:stroke;stroke:${FONDO};stroke-width:4px;stroke-linejoin:round` } : {}),
    ...extra,
  }, contenido);
}

/** Marca un punto del dibujo: círculo con `data-papel` y la cota programada (`data-z`, `data-x`). */
export function marcador(lienzo: Lienzo, papel: string, p: PuntoZX, opciones: { relleno?: 'neutro' | 'acento' | 'vacio'; radio?: number; discontinuo?: boolean } = {}): SVGElement {
  const { escala } = lienzo;
  const rel = opciones.relleno ?? 'neutro';
  const c = el('circle', {
    cx: round(escala.px(p.z)), cy: round(escala.py(p.x)), r: opciones.radio ?? 5,
    'data-papel': papel, 'data-z': p.z, 'data-x': p.x,
    ...(rel === 'acento' ? { style: `fill:${ACENTO};stroke:${ACENTO}` } : rel === 'neutro' ? { fill: 'currentColor' } : { style: `stroke:${ACENTO}` }),
    ...(opciones.discontinuo ? { 'stroke-dasharray': '3 2' } : {}),
    'stroke-width': 2,
  });
  lienzo.svg.appendChild(c);
  return c;
}

export const round = (n: number): number => Math.round(n * 100) / 100;

export function linea(lienzo: Lienzo, papel: string, a: PuntoZX, b: PuntoZX, opciones: { acento?: boolean; guiones?: string; grosor?: number } = {}): SVGElement {
  const { escala } = lienzo;
  const l = el('line', {
    x1: round(escala.px(a.z)), y1: round(escala.py(a.x)), x2: round(escala.px(b.z)), y2: round(escala.py(b.x)),
    'data-papel': papel,
    ...(opciones.guiones ? { 'stroke-dasharray': opciones.guiones } : {}),
    ...(opciones.grosor ? { 'stroke-width': opciones.grosor } : {}),
    ...(opciones.acento ? { style: `stroke:${ACENTO}` } : {}),
  });
  lienzo.svg.appendChild(l);
  return l;
}

/** Polilínea del plano ZX (para arcos muestreados: no deforma con ninguna escala uniforme). */
export function camino(lienzo: Lienzo, papel: string, puntos: PuntoZX[], opciones: { acento?: boolean; guiones?: string; grosor?: number } = {}): SVGElement {
  const { escala } = lienzo;
  const d = puntos.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(escala.px(p.z))} ${round(escala.py(p.x))}`).join('');
  const e = el('path', {
    d, 'data-papel': papel,
    ...(opciones.guiones ? { 'stroke-dasharray': opciones.guiones } : {}),
    ...(opciones.grosor ? { 'stroke-width': opciones.grosor } : {}),
    ...(opciones.acento ? { style: `stroke:${ACENTO}` } : {}),
  });
  lienzo.svg.appendChild(e);
  return e;
}

/**
 * Texto junto a un punto del dibujo (desplazamiento en píxeles). El anclaje se da en `extra['text-anchor']`
 * ('start' por defecto); si el texto se saldría del lienzo se cambia de lado o se desplaza para que quepa.
 */
export function etiqueta(lienzo: Lienzo, papel: string, p: PuntoZX, contenido: string, dx = 9, dy = -9, extra: Atributos = {}): SVGElement {
  const ancho = contenido.length * (extra['font-weight'] === 'bold' ? 8.2 : 7.4);
  let anclaje = String(extra['text-anchor'] ?? 'start');
  const x0 = lienzo.escala.px(p.z);
  let x = x0 + dx;
  if (anclaje === 'end' && x - ancho < 8) { anclaje = 'start'; x = x0 - dx; }
  else if (anclaje === 'start' && x + ancho > ANCHO - 8) { anclaje = 'end'; x = x0 - dx; }
  if (anclaje === 'middle') x = Math.min(Math.max(x, ancho / 2 + 8), ANCHO - ancho / 2 - 8);
  const t = texto(round(x), round(lienzo.escala.py(p.x) + dy), contenido, { 'data-papel': papel, ...extra, 'text-anchor': anclaje });
  lienzo.svg.appendChild(t);
  return t;
}

/** Puntos de un arco (centro, radio, ángulos en el plano ZX) en el sentido dado. */
export function muestrearArco(centro: PuntoZX, radio: number, desde: PuntoZX, hasta: PuntoZX, sentido: 'horario' | 'antihorario', pasos = 48): PuntoZX[] {
  const a0 = Math.atan2(desde.x - centro.x, desde.z - centro.z);
  const a1 = Math.atan2(hasta.x - centro.x, hasta.z - centro.z);
  const dos = 2 * Math.PI;
  const mod = (v: number): number => ((v % dos) + dos) % dos;
  let barrido = sentido === 'antihorario' ? mod(a1 - a0) : mod(a0 - a1);
  if (barrido < 1e-9) barrido = 0;
  const signo = sentido === 'antihorario' ? 1 : -1;
  const salida: PuntoZX[] = [];
  for (let i = 0; i <= pasos; i++) {
    const a = a0 + signo * barrido * (i / pasos);
    salida.push({ z: centro.z + radio * Math.cos(a), x: centro.x + radio * Math.sin(a) });
  }
  return salida;
}

/** Etiqueta que colocar junto a un punto, con sus posiciones preferidas (desplazamiento en px y anclaje). */
export interface EtiquetaPorColocar {
  papel: string;
  p: PuntoZX;
  texto: string;
  extra?: Atributos;
  preferidas: readonly (readonly [number, number, 'start' | 'end' | 'middle'])[];
}

interface CajaTexto { x0: number; x1: number; y0: number; y1: number }

/** Ancho estimado de un texto de 14 px (el mismo cálculo que la figura del arco y sus tests). */
const anchoTexto = (t: string, extra: Atributos = {}): number => t.length * (extra['font-weight'] === 'bold' ? 8.2 : 7.4);

function cajaTexto(x: number, y: number, anclaje: 'start' | 'end' | 'middle', w: number): CajaTexto {
  const x0 = anclaje === 'start' ? x : anclaje === 'end' ? x - w : x - w / 2;
  return { x0, x1: x0 + w, y0: y - 13, y1: y + 4 };
}

/** Posiciones de reserva alrededor del punto, de más cerca a más lejos. */
const RESERVA: readonly (readonly [number, number, 'start' | 'end' | 'middle'])[] = [10, 24, 40, 58].flatMap((d) => [
  [d, -d * 0.6, 'start'], [-d, -d * 0.6, 'end'], [d, d * 0.6 + 12, 'start'], [-d, d * 0.6 + 12, 'end'],
  [0, -d - 4, 'middle'], [0, d + 16, 'middle'],
] as const);

/**
 * Coloca las etiquetas sin que se pisen entre sí, ni pisen los puntos dados, ni se salgan del lienzo
 * (ni de la leyenda de ejes de abajo). Prueba primero las posiciones preferidas de cada etiqueta, luego
 * otras alrededor de su punto; si ninguna vale, la baja hasta que quepa (como la figura del arco).
 * Dibuja al final: línea guía si la etiqueta queda lejos, fondo de papel y el texto con halo.
 */
export function colocarEtiquetas(lienzo: Lienzo, etiquetas: readonly EtiquetaPorColocar[], puntos: readonly PuntoZX[] = []): void {
  const { escala, svg } = lienzo;
  const ocupadas: CajaTexto[] = [];
  const marcas = puntos.map((q) => ({ x: escala.px(q.z), y: escala.py(q.x) }));
  const choca = (c: CajaTexto): boolean =>
    ocupadas.some((o) => c.x0 < o.x1 + 4 && o.x0 < c.x1 + 4 && c.y0 < o.y1 + 2 && o.y0 < c.y1 + 2)
    || marcas.some((m) => m.x > c.x0 - 7 && m.x < c.x1 + 7 && m.y > c.y0 - 7 && m.y < c.y1 + 7);
  const dentro = (c: CajaTexto): boolean => c.x0 >= 4 && c.x1 <= ANCHO - 4 && c.y0 >= 4 && c.y1 <= ALTO - 64;
  const colocadas: { e: EtiquetaPorColocar; x: number; y: number; anclaje: 'start' | 'end' | 'middle'; caja: CajaTexto }[] = [];
  for (const e of etiquetas) {
    const px = escala.px(e.p.z), py = escala.py(e.p.x);
    const w = anchoTexto(e.texto, e.extra);
    let elegida: { x: number; y: number; anclaje: 'start' | 'end' | 'middle'; caja: CajaTexto } | null = null;
    for (const [dx, dy, anclaje] of [...e.preferidas, ...RESERVA]) {
      const x = px + dx, y = py + dy;
      const caja = cajaTexto(x, y, anclaje, w);
      if (dentro(caja) && !choca(caja)) { elegida = { x, y, anclaje, caja }; break; }
    }
    if (!elegida) {
      const [dx, dy, anclaje] = e.preferidas[0] ?? [10, -10, 'start'];
      let x = px + dx, y = py + dy;
      x = Math.min(Math.max(x, anclaje === 'end' ? w + 4 : anclaje === 'middle' ? w / 2 + 4 : 4), anclaje === 'start' ? ANCHO - 4 - w : anclaje === 'middle' ? ANCHO - 4 - w / 2 : ANCHO - 4);
      let caja = cajaTexto(x, y, anclaje, w);
      for (let i = 0; i < 40 && choca(caja); i++) { y += 18; caja = cajaTexto(x, y, anclaje, w); }
      elegida = { x, y, anclaje, caja };
    }
    ocupadas.push(elegida.caja);
    colocadas.push({ e, ...elegida });
  }
  // Primero las guías, después fondos y textos: ninguna línea cruza una etiqueta.
  for (const c of colocadas) {
    const px = escala.px(c.e.p.z), py = escala.py(c.e.p.x);
    const gx = Math.min(Math.max(px, c.caja.x0), c.caja.x1), gy = Math.min(Math.max(py, c.caja.y0), c.caja.y1);
    if (Math.hypot(gx - px, gy - py) > 30) svg.appendChild(el('line', { x1: round(px), y1: round(py), x2: round(gx), y2: round(gy), 'data-papel': 'guia', 'data-etiqueta': c.e.papel, 'stroke-width': 1 }));
  }
  for (const c of colocadas) {
    svg.appendChild(el('rect', {
      x: round(c.caja.x0 - 2), y: round(c.caja.y0 - 1), width: round(c.caja.x1 - c.caja.x0 + 4), height: round(c.caja.y1 - c.caja.y0 + 3), rx: 2,
      fill: FONDO, 'fill-opacity': 0.88, stroke: 'none', 'data-papel': 'fondo-etiqueta', 'data-etiqueta': c.e.papel,
    }));
    svg.appendChild(texto(round(c.x), round(c.y), c.e.texto, { 'data-papel': c.e.papel, ...(c.e.extra ?? {}), 'text-anchor': c.anclaje }));
  }
}
