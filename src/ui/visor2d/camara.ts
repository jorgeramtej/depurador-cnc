/**
 * Cámara 2D del visor: funciones puras, sin DOM.
 * H (horizontal) = Z; V (vertical) = X en radio en torno.
 * En pantalla, V crece hacia arriba e Y hacia abajo. La escala es la misma en ambos ejes.
 */

/** Caja del mundo en mm. */
export interface Caja {
  minH: number;
  maxH: number;
  minV: number;
  maxV: number;
}

/** Cámara: px por mm y punto del mundo que queda en el centro de la vista. */
export interface Camara {
  escala: number;
  origenH: number;
  origenV: number;
}

export const ESCALA_MIN = 0.01;
export const ESCALA_MAX = 2000;
/** Tamaño mínimo (mm) de cada lado de la caja al encajar. */
export const LADO_MIN_MM = 1;
/** Lado (mm) de la caja que se usa cuando la entrada no es válida. */
const LADO_POR_DEFECTO_MM = 100;

function acotarEscala(e: number): number {
  if (!Number.isFinite(e) || e <= 0) return 1;
  return Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, e));
}

/** Tamaño de vista utilizable: positivo y finito (si no, 1 px). */
function tamanoValido(px: number): number {
  return Number.isFinite(px) && px > 0 ? px : 1;
}

function finito(n: number, porDefecto = 0): number {
  return Number.isFinite(n) ? n : porDefecto;
}

/** Cámara que encaja la caja en la vista dejando `margenPx` por cada lado. */
export function encajar(c: Caja, anchoPx: number, altoPx: number, margenPx = 32): Camara {
  const valida =
    Number.isFinite(c.minH) && Number.isFinite(c.maxH) &&
    Number.isFinite(c.minV) && Number.isFinite(c.maxV) &&
    c.minH <= c.maxH && c.minV <= c.maxV;
  const caja: Caja = valida
    ? c
    : { minH: 0, maxH: LADO_POR_DEFECTO_MM, minV: 0, maxV: LADO_POR_DEFECTO_MM };

  const ancho = tamanoValido(anchoPx);
  const alto = tamanoValido(altoPx);
  const margen = Number.isFinite(margenPx) && margenPx > 0 ? margenPx : 0;

  const ladoH = Math.max(caja.maxH - caja.minH, LADO_MIN_MM);
  const ladoV = Math.max(caja.maxV - caja.minV, LADO_MIN_MM);
  const utilH = Math.max(ancho - 2 * margen, 1);
  const utilV = Math.max(alto - 2 * margen, 1);

  return {
    escala: acotarEscala(Math.min(utilH / ladoH, utilV / ladoV)),
    origenH: (caja.minH + caja.maxH) / 2,
    origenV: (caja.minV + caja.maxV) / 2,
  };
}

/** Del mundo (mm) a pantalla (px). */
export function aPantalla(
  cam: Camara, anchoPx: number, altoPx: number, h: number, v: number,
): { x: number; y: number } {
  return {
    x: tamanoValido(anchoPx) / 2 + (h - cam.origenH) * cam.escala,
    y: tamanoValido(altoPx) / 2 - (v - cam.origenV) * cam.escala,
  };
}

/** De pantalla (px) al mundo (mm): inversa de `aPantalla`. */
export function aMundo(
  cam: Camara, anchoPx: number, altoPx: number, x: number, y: number,
): { h: number; v: number } {
  return {
    h: cam.origenH + (x - tamanoValido(anchoPx) / 2) / cam.escala,
    v: cam.origenV - (y - tamanoValido(altoPx) / 2) / cam.escala,
  };
}

/** Zoom por `factor` manteniendo fijo el punto del mundo bajo el puntero. */
export function zoomEn(
  cam: Camara, factor: number, xPx: number, yPx: number, anchoPx: number, altoPx: number,
): Camara {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 1;
  const x = finito(xPx, tamanoValido(anchoPx) / 2);
  const y = finito(yPx, tamanoValido(altoPx) / 2);
  const escala = acotarEscala(cam.escala * f);
  const p = aMundo(cam, anchoPx, altoPx, x, y);
  return {
    escala,
    origenH: p.h - (x - tamanoValido(anchoPx) / 2) / escala,
    origenV: p.v + (y - tamanoValido(altoPx) / 2) / escala,
  };
}

/** Desplaza la vista: el contenido se mueve `dxPx`, `dyPx` en pantalla (arrastre). */
export function desplazar(cam: Camara, dxPx: number, dyPx: number): Camara {
  return {
    escala: cam.escala,
    origenH: cam.origenH - finito(dxPx) / cam.escala,
    origenV: cam.origenV + finito(dyPx) / cam.escala,
  };
}

/** Interpola entre dos cámaras con t en 0–1; la escala se interpola en logaritmo. */
export function encajarAnimado(desde: Camara, hasta: Camara, t: number): Camara {
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const ld = Math.log(acotarEscala(desde.escala));
  const lh = Math.log(acotarEscala(hasta.escala));
  return {
    escala: acotarEscala(Math.exp(ld + (lh - ld) * k)),
    origenH: desde.origenH + (hasta.origenH - desde.origenH) * k,
    origenV: desde.origenV + (hasta.origenV - desde.origenV) * k,
  };
}
