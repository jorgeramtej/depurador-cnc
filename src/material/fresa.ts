import type { Posicion } from '../nucleo/estado-modal';
import type { Segmento } from '../nucleo/trayectoria';
import type { BrutoPrisma } from '../validador/material-fresa';
import { puntosDelTramo } from './trayectos';

/*
 * Material de la fresa: mapa de alturas del bruto prisma. Cada celda del plano XY guarda la
 * cota Z hasta la que llega el material (al principio, la cara superior). Unidades internas: mm.
 *
 * - Celda: max(0,2 mm, lado mayor / 400). La cota de una celda es la de su centro.
 * - `quitar(tramo, radio)`: la herramienta es un disco de fondo PLANO (también la broca: sin
 *   punta cónica) cuyo borde inferior va a la Z programada. Para cada celda de la banda que
 *   barre, se calcula exactamente a qué Z llega el disco sobre ella a lo largo de la recta
 *   (la Z va interpolada), sin muestrear disco a disco. Los arcos (en G17, G18 y G19) y las
 *   hélices se discretizan en cuerdas de flecha ≤ celda/4 (entre 0,01 y 0,05 mm).
 * - Solo baja las alturas, y nunca por debajo de min.z: una celda a min.z es un agujero
 *   pasante (vacía). Los tramos rápidos no quitan nada.
 */

/** Celda mínima en mm y número máximo de celdas por lado mayor. */
export const CELDA_MINIMA = 0.2;
export const CELDAS_POR_LADO = 400;

export class PiezaFresa {
  readonly bruto: BrutoPrisma;
  readonly celda: number;
  readonly nx: number;
  readonly ny: number;
  /** Cota Z del material de cada celda, por filas: índice = iy · nx + ix. */
  readonly cotas: Float32Array;
  /** Cambia cada vez que un tramo cambia el material; la vista rehace la malla si cambia. */
  version = 0;

  constructor(bruto: BrutoPrisma, origen?: PiezaFresa) {
    this.bruto = bruto;
    if (origen) {
      this.celda = origen.celda;
      this.nx = origen.nx;
      this.ny = origen.ny;
      this.cotas = origen.cotas.slice();
      this.version = origen.version;
      return;
    }
    const dx = bruto.max.x - bruto.min.x, dy = bruto.max.y - bruto.min.y;
    this.celda = Math.max(CELDA_MINIMA, Math.max(dx, dy) / CELDAS_POR_LADO);
    this.nx = Math.max(1, Math.ceil(dx / this.celda - 1e-9));
    this.ny = Math.max(1, Math.ceil(dy / this.celda - 1e-9));
    this.cotas = new Float32Array(this.nx * this.ny).fill(bruto.max.z);
  }

  clonar(): PiezaFresa { return new PiezaFresa(this.bruto, this); }
  /** Copia para guardar el estado en un paso. */
  instantanea(): PiezaFresa { return this.clonar(); }

  /** Cota del material en (x, y), o null si está fuera del bruto en XY. */
  alturaEn(x: number, y: number): number | null {
    const ix = Math.floor((x - this.bruto.min.x) / this.celda), iy = Math.floor((y - this.bruto.min.y) / this.celda);
    if (ix < 0 || iy < 0 || ix >= this.nx || iy >= this.ny) return null;
    return this.cotas[iy * this.nx + ix]!;
  }

  /** ¿Queda material en la celda (cota por encima de min.z)? */
  hayMaterial(ix: number, iy: number): boolean {
    return this.cotas[iy * this.nx + ix]! > this.bruto.min.z + 1e-6;
  }

  /** Centro de la celda (ix, iy) en XY. */
  centro(ix: number, iy: number): { x: number; y: number } {
    return { x: this.bruto.min.x + (ix + 0.5) * this.celda, y: this.bruto.min.y + (iy + 0.5) * this.celda };
  }

  /** Quita el material que barre una fresa (o broca) de ese radio por el tramo. Devuelve si cambió algo. */
  quitar(tramo: Segmento, radio: number): boolean {
    if (tramo.tipo === 'rapido' || !(radio > 0)) return false;
    const tol = Math.min(0.05, Math.max(0.01, this.celda / 4));
    const pts = puntosDelTramo(tramo, 'XY', tol);
    let cambio = false;
    if (pts.length === 1) pts.push(pts[0]!);
    for (let k = 0; k + 1 < pts.length; k++) cambio = this.cuerda(pts[k]!, pts[k + 1]!, radio) || cambio;
    if (cambio) this.version++;
    return cambio;
  }

  /** Disco que recorre la recta p0-p1 (con la Z interpolada). */
  private cuerda(p0: Posicion, p1: Posicion, r: number): boolean {
    const { min, max } = this.bruto;
    const zBajo = Math.min(p0.z, p1.z);
    if (zBajo >= max.z) return false;
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const l2 = dx * dx + dy * dy;
    const l = Math.sqrt(l2);
    const r2 = r * r;
    const y0 = Math.min(p0.y, p1.y) - r, y1 = Math.max(p0.y, p1.y) + r;
    const iy0 = Math.max(0, Math.ceil((y0 - min.y) / this.celda - 0.5));
    const iy1 = Math.min(this.ny - 1, Math.floor((y1 - min.y) / this.celda - 0.5));
    // Esquinas del rectángulo de la banda (para sacar el intervalo en X de cada fila).
    const nx = l > 1e-12 ? -dy / l : 0, ny = l > 1e-12 ? dx / l : 0;
    const esq: [number, number][] = l > 1e-12
      ? [[p0.x + nx * r, p0.y + ny * r], [p1.x + nx * r, p1.y + ny * r], [p1.x - nx * r, p1.y - ny * r], [p0.x - nx * r, p0.y - ny * r]]
      : [];
    const zMin = min.z;
    let cambio = false;
    for (let iy = iy0; iy <= iy1; iy++) {
      const yc = min.y + (iy + 0.5) * this.celda;
      let xa = Infinity, xb = -Infinity;
      for (const p of [p0, p1]) {
        const h = r2 - (yc - p.y) * (yc - p.y);
        if (h >= 0) { const s = Math.sqrt(h); xa = Math.min(xa, p.x - s); xb = Math.max(xb, p.x + s); }
      }
      for (let e = 0; e < esq.length; e++) {
        const [ax, ay] = esq[e]!, [bx, by] = esq[(e + 1) % esq.length]!;
        if ((ay - yc) * (by - yc) > 0) continue;
        if (Math.abs(by - ay) < 1e-12) { xa = Math.min(xa, ax, bx); xb = Math.max(xb, ax, bx); continue; }
        const x = ax + ((yc - ay) / (by - ay)) * (bx - ax);
        xa = Math.min(xa, x); xb = Math.max(xb, x);
      }
      if (xa > xb) continue;
      const ix0 = Math.max(0, Math.ceil((xa - min.x) / this.celda - 0.5));
      const ix1 = Math.min(this.nx - 1, Math.floor((xb - min.x) / this.celda - 0.5));
      for (let ix = ix0; ix <= ix1; ix++) {
        const xc = min.x + (ix + 0.5) * this.celda;
        const fx = xc - p0.x, fy = yc - p0.y;
        let z: number;
        if (l2 < 1e-18) {
          if (fx * fx + fy * fy > r2) continue;
          z = zBajo;
        } else {
          const ts = (fx * dx + fy * dy) / l2;
          const perp2 = fx * fx + fy * fy - ts * ts * l2;
          if (perp2 > r2) continue;
          const mitad = Math.sqrt((r2 - perp2) / l2);
          const ta = Math.max(0, ts - mitad), tb = Math.min(1, ts + mitad);
          if (ta > tb) continue;
          z = Math.min(p0.z + ta * (p1.z - p0.z), p0.z + tb * (p1.z - p0.z));
        }
        z = Math.fround(z < zMin ? zMin : z);
        const i = iy * this.nx + ix;
        if (z < this.cotas[i]!) { this.cotas[i] = z; cambio = true; }
      }
    }
    return cambio;
  }
}
