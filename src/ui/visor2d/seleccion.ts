/**
 * Selección cruzada entre el editor, los diagnósticos y la trayectoria: funciones puras, sin DOM.
 * Todo se expresa en índices de bloque (`Bloque.indice`): un ciclo resalta todos los tramos que
 * genera y el cuerpo de una subrutina, todas sus ejecuciones, porque cada tramo lleva el índice
 * del bloque que lo genera.
 */
import type { Bloque, Programa } from '../../nucleo/ast';
import type { Diagnostico, Gravedad } from '../../validador/regla';
import { aMundo, aPantalla, encajar as encajarCaja, type Caja, type Camara } from './camara';
import type { Escena, TramoEscena } from './escena';

/** Tolerancia del clic con ratón (px). */
export const TOLERANCIA_RATON = 12;
/** Tolerancia con dedo o lápiz (px): la yema tapa más que un puntero. */
export const TOLERANCIA_TACTIL = 24;
/** Margen (px) que debe quedar entre un tramo resaltado y el borde para darlo por visible. */
export const MARGEN_VISIBLE = 8;
/** Margen (px) al encajar tramos resaltados que estaban fuera de la vista. */
export const MARGEN_RESALTADO = 40;

/** Tolerancia de acierto según el tipo de puntero de los eventos de puntero. */
export function toleranciaPuntero(tipo: string): number {
  return tipo === 'touch' || tipo === 'pen' ? TOLERANCIA_TACTIL : TOLERANCIA_RATON;
}

/** Distancia (px) de un punto a un segmento. */
function distanciaASegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / largo2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Tramo dibujado más cercano al punto de pantalla (xPx, yPx), si está a `toleranciaPx` o menos.
 * La distancia se mide a la polilínea de la escena (en un arco, a sus puntos, no a la cuerda). Los
 * tramos «desde una posición desconocida» no se tienen en cuenta: solo se dibuja un trozo
 * punteado, no su recorrido. En un empate gana el que se dibuja encima (el posterior).
 */
export function tramoMasCercano(
  escena: Escena, cam: Camara, anchoPx: number, altoPx: number, xPx: number, yPx: number, toleranciaPx = TOLERANCIA_RATON,
): TramoEscena | null {
  if (!Number.isFinite(xPx) || !Number.isFinite(yPx) || !Number.isFinite(toleranciaPx) || toleranciaPx < 0) return null;
  const holgura = toleranciaPx / cam.escala;
  const m = aMundo(cam, anchoPx, altoPx, xPx, yPx);
  let mejor: TramoEscena | null = null;
  let mejorDist = Infinity;
  for (const t of escena.tramos) {
    if (t.desdeDesconocido) continue;
    const k = t.caja;
    if (m.h < k.minH - holgura || m.h > k.maxH + holgura || m.v < k.minV - holgura || m.v > k.maxV + holgura) continue;
    let d = Infinity;
    let previo = aPantalla(cam, anchoPx, altoPx, t.puntos[0]!.h, t.puntos[0]!.v);
    if (t.puntos.length === 1) d = Math.hypot(xPx - previo.x, yPx - previo.y);
    for (let i = 1; i < t.puntos.length; i++) {
      const p = aPantalla(cam, anchoPx, altoPx, t.puntos[i]!.h, t.puntos[i]!.v);
      const di = distanciaASegmento(xPx, yPx, previo.x, previo.y, p.x, p.y);
      if (di < d) d = di;
      previo = p;
    }
    if (d <= toleranciaPx && d <= mejorDist) { mejor = t; mejorDist = d; }
  }
  return mejor;
}

/**
 * Bloque de una línea del programa. Las líneas vacías, las de solo comentario y las que no
 * existen no tienen bloque (null).
 */
export function bloqueDeLinea(programa: Programa, linea: number): Bloque | null {
  if (!Number.isInteger(linea) || linea < 1) return null;
  const b = programa.bloques.find((x) => x.linea === linea);
  if (!b) return null;
  return b.sentencia !== undefined || b.palabras.length > 0 ? b : null;
}

/** Bloques que se resaltan: el del diagnóstico elegido o el de la línea del cursor del editor. */
export function bloquesResaltados(
  seleccion: { diagnostico?: Diagnostico; lineaCursor?: number }, programa: Programa,
): Set<number> {
  const salida = new Set<number>();
  const d = seleccion.diagnostico;
  // Un diagnóstico cuyo bloque ya no existe (se reanalizó) no resalta nada.
  if (d && Number.isInteger(d.indiceBloque) && d.indiceBloque >= 0 && d.indiceBloque < programa.bloques.length) salida.add(d.indiceBloque);
  if (seleccion.lineaCursor !== undefined) {
    const b = bloqueDeLinea(programa, seleccion.lineaCursor);
    if (b) salida.add(b.indice);
  }
  return salida;
}

/** Tramos que genera alguno de los bloques, en orden de ejecución (puede no haber ninguno). */
export function tramosDeBloques(escena: Escena, bloques: ReadonlySet<number>): TramoEscena[] {
  return bloques.size === 0 ? [] : escena.tramos.filter((t) => bloques.has(t.indiceBloque));
}

/** Caja que contiene los tramos (sin los puntos de convenio de los desconocidos); null si no hay. */
export function cajaDeTramos(tramos: readonly TramoEscena[]): Caja | null {
  let c: Caja | null = null;
  for (const t of tramos) {
    const k = t.caja;
    if (![k.minH, k.maxH, k.minV, k.maxV].every(Number.isFinite)) continue;
    c = c
      ? { minH: Math.min(c.minH, k.minH), maxH: Math.max(c.maxH, k.maxH), minV: Math.min(c.minV, k.minV), maxV: Math.max(c.maxV, k.maxV) }
      : { ...k };
  }
  return c;
}

/** ¿La caja cabe entera en la vista, dejando `margenPx` en los bordes? */
export function estaVisible(caja: Caja, cam: Camara, anchoPx: number, altoPx: number, margenPx = MARGEN_VISIBLE): boolean {
  const a = aPantalla(cam, anchoPx, altoPx, caja.minH, caja.maxV);
  const b = aPantalla(cam, anchoPx, altoPx, caja.maxH, caja.minV);
  return a.x >= margenPx && a.y >= margenPx && b.x <= anchoPx - margenPx && b.y <= altoPx - margenPx;
}

/**
 * Cámara que deja a la vista la caja, o null si ya se ve. Conserva la escala actual (no
 * acerca de más a un tramo corto) y solo la reduce si la caja no cabe.
 */
export function camaraParaMostrar(
  cam: Camara, caja: Caja, anchoPx: number, altoPx: number, margenPx = MARGEN_RESALTADO,
): Camara | null {
  if (estaVisible(caja, cam, anchoPx, altoPx)) return null;
  const ajustada = encajarCaja(caja, anchoPx, altoPx, margenPx);
  return { escala: Math.min(cam.escala, ajustada.escala), origenH: ajustada.origenH, origenV: ajustada.origenV };
}

/**
 * Índice del tramo al que se llega con las flechas desde `actual` (−1 o fuera de rango: ninguno
 * elegido). Va en orden de ejecución y salta los demás tramos del mismo bloque, para que cada
 * pulsación cambie la línea. Si no hay más, se queda donde está. −1 si no hay tramos.
 */
export function siguienteTramo(escena: Escena, actual: number, sentido: 1 | -1, hastaPaso: number | null): number {
  const n = escena.tramos.length;
  const valido = (i: number) => i >= 0 && i < n && (hastaPaso === null || escena.tramos[i]!.indicePaso <= hastaPaso);
  const enRango = Number.isInteger(actual) && actual >= 0 && actual < n;
  const bloqueActual = enRango ? escena.tramos[actual]!.indiceBloque : null;
  for (let i = enRango ? actual + sentido : sentido === 1 ? 0 : n - 1; i >= 0 && i < n; i += sentido) {
    if (!valido(i)) continue;
    if (bloqueActual !== null && escena.tramos[i]!.indiceBloque === bloqueActual) continue;
    return i;
  }
  if (enRango && valido(actual)) return actual;
  for (let i = sentido === 1 ? 0 : n - 1; i >= 0 && i < n; i += sentido) if (valido(i)) return i;
  return -1;
}

/** Texto para el aria-live: «Línea 5: G01 X40 Z-20». */
export function textoAnuncio(bloque: Bloque): string {
  const compacto = (t: string) => t.trim().replace(/\s+/g, ' ');
  // Sin el comentario del final de línea («; refrentado»): se oye el bloque, no la nota.
  const sinNota = compacto(bloque.texto.replace(/;.*$/, ''));
  return `Línea ${bloque.linea}: ${sinNota || compacto(bloque.texto)}`;
}

const ORDEN_GRAVEDAD: Record<Gravedad, number> = { error: 0, aviso: 1, consejo: 2 };

/**
 * Índice (en `ds`) del primer diagnóstico del bloque tal como lo ordena la lista: por gravedad,
 * luego por línea y columna. null si el bloque no tiene ninguno.
 */
export function primerDiagnosticoDeBloque(ds: readonly Diagnostico[], bloque: number): number | null {
  let mejor: number | null = null;
  ds.forEach((d, i) => {
    if (d.indiceBloque !== bloque) return;
    if (mejor === null) { mejor = i; return; }
    const m = ds[mejor]!;
    const antes = ORDEN_GRAVEDAD[d.gravedad] - ORDEN_GRAVEDAD[m.gravedad] || d.rango.linea - m.rango.linea || d.rango.colIni - m.rango.colIni;
    if (antes < 0) mejor = i;
  });
  return mejor;
}
