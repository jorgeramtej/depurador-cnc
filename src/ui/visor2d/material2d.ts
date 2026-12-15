/**
 * La pieza mecanizada en el dibujo 2D. `prepararMaterial` hace lo caro (lazos de la sección, imagen de la
 * planta) y solo cuando cambia la pieza; `dibujarMaterial` es lo que se repite en cada fotograma.
 *
 * - Torno (plano ZX): sección de lo que queda, en media sección por encima del eje: relleno suave y contorno.
 * - Fresa, planta XY: imagen sombreada por profundidad (más profundo, más oscuro; agujero pasante = fondo).
 * - Fresa, alzado XZ: perfil superior del material visto de frente y, si hay herramienta, el corte por su Y.
 */
import type { PiezaFresa } from '../../material/fresa';
import type { PuntoZR } from '../../material/torno';
import type { EstadoPieza } from '../../material/pieza';
import { parsearColor, perfilEnY, perfilSuperior, pixelesProfundidad, type Rgb } from '../material/geometria';
import type { ColoresTema } from './dibujar';
import type { PlanoEscena } from './escena';

export type MaterialDibujo =
  | { tipo: 'torno'; contorno: PuntoZR[][] }
  | { tipo: 'fresa'; plano: 'XY' | 'XZ'; pieza: PiezaFresa; imagen: CanvasImageSource | null; perfil: Float32Array | null };

const GRIS_ALTO: Rgb = [228, 233, 238];
const GRIS_BAJO: Rgb = [95, 112, 131];

/** ¿Vale este estado de la pieza para dibujar en este plano? (el torno solo en ZX, la fresa en XY y XZ). */
export const encajaEnPlano = (e: EstadoPieza, plano: PlanoEscena): boolean => (e.tipo === 'torno') === (plano === 'ZX');

export function prepararMaterial(e: EstadoPieza, plano: PlanoEscena, c: ColoresTema): MaterialDibujo | null {
  if (!encajaEnPlano(e, plano)) return null;
  if (e.tipo === 'torno') return { tipo: 'torno', contorno: e.pieza.contorno() };
  if (plano === 'ZX') return null;
  if (plano === 'XZ') return { tipo: 'fresa', plano, pieza: e.pieza, imagen: null, perfil: perfilSuperior(e.pieza) };
  return { tipo: 'fresa', plano, pieza: e.pieza, imagen: imagenPlanta(e.pieza, c), perfil: null };
}

function imagenPlanta(p: PiezaFresa, c: ColoresTema): CanvasImageSource | null {
  if (typeof document === 'undefined') return null;
  const lienzo = document.createElement('canvas');
  lienzo.width = p.nx;
  lienzo.height = p.ny;
  const ctx = lienzo.getContext('2d');
  if (!ctx || typeof ImageData === 'undefined') return null;
  const datos = pixelesProfundidad(p, parsearColor(c.piezaBajo) ?? GRIS_BAJO, parsearColor(c.piezaAlto) ?? GRIS_ALTO);
  ctx.putImageData(new ImageData(datos, p.nx, p.ny), 0, 0);
  return lienzo;
}

export interface OpcionesMaterial {
  tema: 'claro' | 'proyector';
  /** Alzado XZ: la Y de la herramienta (mm) para dibujar el corte por ahí. */
  corteY?: number | null;
}

/** Dibuja la pieza; X e Y pasan de mm de la escena (h, v) a píxeles. */
export function dibujarMaterial(
  ctx: CanvasRenderingContext2D, m: MaterialDibujo, X: (h: number) => number, Y: (v: number) => number, c: ColoresTema, o: OpcionesMaterial,
): void {
  const grosor = o.tema === 'proyector' ? 2.25 : 1.5;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.setLineDash([]);
  if (m.tipo === 'torno') {
    const relleno = new Path2D();
    const borde = new Path2D();
    for (const lazo of m.contorno) {
      const n = lazo.length;
      if (n < 3) continue;
      relleno.moveTo(X(lazo[0]!.z), Y(lazo[0]!.r));
      for (let k = 1; k < n; k++) relleno.lineTo(X(lazo[k]!.z), Y(lazo[k]!.r));
      relleno.closePath();
      for (let k = 0; k < n; k++) {
        const a = lazo[k]!, b = lazo[(k + 1) % n]!;
        if (a.r < 1e-9 && b.r < 1e-9) continue; // el eje ya lleva su trazo de eje
        borde.moveTo(X(a.z), Y(a.r));
        borde.lineTo(X(b.z), Y(b.r));
      }
    }
    ctx.fillStyle = c.piezaRelleno;
    ctx.fill(relleno, 'evenodd');
    ctx.strokeStyle = c.piezaBorde;
    ctx.lineWidth = grosor;
    ctx.stroke(borde);
    ctx.restore();
    return;
  }
  const p = m.pieza;
  const { min, max } = p.bruto;
  if (m.plano === 'XY') {
    if (m.imagen) {
      ctx.beginPath();
      ctx.rect(X(min.x), Y(max.y), X(max.x) - X(min.x), Y(min.y) - Y(max.y));
      ctx.clip();
      const px = p.celda * Math.abs(X(1) - X(0));
      ctx.imageSmoothingEnabled = px < 1.5;
      ctx.drawImage(m.imagen, X(min.x), Y(min.y + p.ny * p.celda), p.nx * p.celda * Math.abs(X(1) - X(0)), p.ny * p.celda * Math.abs(Y(1) - Y(0)));
    }
    ctx.restore();
    return;
  }
  // Alzado: silueta del material visto de frente y, aparte, el corte por la Y de la herramienta.
  const silueta = m.perfil ?? perfilSuperior(p);
  const perfilEscalonado = (perfil: Float32Array): Path2D => {
    const r = new Path2D();
    r.moveTo(X(min.x), Y(min.z));
    let ultima = NaN;
    for (let ix = 0; ix < p.nx; ix++) {
      const h = perfil[ix]!;
      const xa = X(Math.min(min.x + ix * p.celda, max.x)), xb = X(Math.min(min.x + (ix + 1) * p.celda, max.x));
      if (h !== ultima) { if (ix > 0) r.lineTo(xa, Y(ultima)); r.lineTo(xa, Y(h)); ultima = h; }
      if (ix === p.nx - 1) r.lineTo(xb, Y(h));
    }
    r.lineTo(X(max.x), Y(min.z));
    r.closePath();
    return r;
  };
  const sil = perfilEscalonado(silueta);
  ctx.fillStyle = c.piezaRelleno;
  ctx.fill(sil);
  ctx.strokeStyle = c.piezaBorde;
  ctx.lineWidth = grosor;
  ctx.stroke(sil);
  const corte = o.corteY !== null && o.corteY !== undefined ? perfilEnY(p, o.corteY) : null;
  if (corte) {
    const t = perfilEscalonado(corte);
    ctx.fillStyle = c.piezaCorte;
    ctx.fill(t);
    ctx.strokeStyle = c.piezaBorde;
    ctx.lineWidth = grosor;
    ctx.stroke(t);
  }
  ctx.restore();
}
