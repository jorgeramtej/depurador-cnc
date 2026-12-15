/**
 * Geometría de la pieza mecanizada para dibujarla en 2D y 3D. Pura: sin DOM ni three.js (este módulo va
 * en el paquete principal y se prueba sin WebGL), como escena3d.ts.
 *
 * Coordenadas de las mallas (las de la vista 3D, ver escena3d.ts):
 * - Torno: la Z de la máquina va al eje X de three.js (el eje de giro) y el radio a (Y, Z) con el ángulo θ:
 *   (z, r·cos θ, r·sin θ).
 * - Fresa: X de la máquina → X, Z (arriba) → Y y la Y de la máquina → −Z (se aleja de quien mira, como en planta).
 * Todas las caras salen orientadas con la normal hacia fuera del material (sentido antihorario visto desde fuera).
 */
import type { PiezaFresa } from '../../material/fresa';
import type { PiezaTorno, PolilineaRevolucion } from '../../material/torno';

export type Rgb = readonly [number, number, number];

export interface Malla {
  /** x, y, z de cada vértice. */
  posiciones: Float32Array;
  /** Normal unitaria de cada vértice. */
  normales: Float32Array;
  /** r, g, b (0 a 1) de cada vértice, si la malla los lleva. */
  colores?: Float32Array;
  indices: Uint32Array;
}

export const triangulosDe = (m: Malla): number => m.indices.length / 3;

// ------------------------------------------------------------------ constructor de mallas

class ExcesoDeTriangulos extends Error {}

class Constructor {
  private pos: Float32Array;
  private nor: Float32Array;
  private col: Float32Array | null;
  private idx: Uint32Array;
  private nv = 0;
  private ni = 0;

  constructor(private readonly conColor: boolean, private readonly limite = Infinity, capacidad = 4096) {
    this.pos = new Float32Array(capacidad * 3);
    this.nor = new Float32Array(capacidad * 3);
    this.col = conColor ? new Float32Array(capacidad * 3) : null;
    this.idx = new Uint32Array(capacidad * 3);
  }

  vertice(x: number, y: number, z: number, nx: number, ny: number, nz: number, c?: Rgb): number {
    if ((this.nv + 1) * 3 > this.pos.length) {
      const n = this.pos.length * 2;
      this.pos = crecer(this.pos, n);
      this.nor = crecer(this.nor, n);
      if (this.col) this.col = crecer(this.col, n);
    }
    const o = this.nv * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
    if (this.col) { const k = c ?? [1, 1, 1]; this.col[o] = k[0]; this.col[o + 1] = k[1]; this.col[o + 2] = k[2]; }
    return this.nv++;
  }

  /** Triángulo a, b, c; si su normal geométrica no sigue a `guia`, se invierte. Los degenerados no se añaden. */
  triangulo(a: number, b: number, c: number, guia: readonly [number, number, number]): void {
    const p = this.pos;
    const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!;
    const ux = p[b * 3]! - ax, uy = p[b * 3 + 1]! - ay, uz = p[b * 3 + 2]! - az;
    const vx = p[c * 3]! - ax, vy = p[c * 3 + 1]! - ay, vz = p[c * 3 + 2]! - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-18) return;
    if ((this.ni / 3 + 1) > this.limite) throw new ExcesoDeTriangulos();
    if (this.ni + 3 > this.idx.length) this.idx = crecerEnteros(this.idx, this.idx.length * 2);
    const bien = cx * guia[0] + cy * guia[1] + cz * guia[2] >= 0;
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = bien ? b : c;
    this.idx[this.ni++] = bien ? c : b;
  }

  /** Cuadrilátero a, b, c, d (en orden alrededor). */
  cuadrilatero(a: number, b: number, c: number, d: number, guia: readonly [number, number, number]): void {
    this.triangulo(a, b, c, guia);
    this.triangulo(a, c, d, guia);
  }

  malla(): Malla {
    const m: Malla = {
      posiciones: this.pos.slice(0, this.nv * 3),
      normales: this.nor.slice(0, this.nv * 3),
      indices: this.idx.slice(0, this.ni),
    };
    if (this.col) m.colores = this.col.slice(0, this.nv * 3);
    return m;
  }
}

function crecer(a: Float32Array, n: number): Float32Array { const b = new Float32Array(n); b.set(a); return b; }
function crecerEnteros(a: Uint32Array, n: number): Uint32Array { const b = new Uint32Array(n); b.set(a); return b; }

// ------------------------------------------------------------------ sólido de revolución (torno)

/** Sectores del giro por defecto. */
export const SECTORES = 64;
/** Entre dos tramos consecutivos de la silueta con menos de estos grados de diferencia, la normal es continua. */
const GRADOS_SUAVE = 32;
const COS_SUAVE = Math.cos((GRADOS_SUAVE * Math.PI) / 180);

export interface OpcionesRevolucion {
  sectores?: number;
  /** Quita el cuarto de la pieza que mira a la cámara (ángulos de 0° a 90°) para enseñar el interior. */
  corte?: boolean;
}

/**
 * Sólido de revolución de las polilíneas (z, r) de `PiezaTorno.revolucion()`: el material queda a la izquierda
 * de cada polilínea y la normal exterior a su derecha. Cada tramo tiene sus propios vértices: las aristas vivas
 * (escalones, tapas) no se suavizan; entre tramos casi alineados (arcos) la normal es continua. En el giro la
 * normal es suave. Las tapas salen solas: son tramos de Z constante. Con `corte`, solo los ángulos de 90° a 360°
 * (θ medido de Y a Z), y hace falta además `mallaSeccion` para cerrar las dos caras planas.
 */
export function solidoRevolucion(lineas: readonly PolilineaRevolucion[], opciones: OpcionesRevolucion = {}): Malla {
  const n = Math.max(8, 4 * Math.round((opciones.sectores ?? SECTORES) / 4));
  const k0 = opciones.corte ? n / 4 : 0;
  const b = new Constructor(false);
  for (const l of lineas) {
    const p = l.puntos;
    const m = p.length;
    if (m < 2) continue;
    const tramos = l.cerrada ? m : m - 1;
    // Normal exterior (nz, nr) de cada tramo; null si es degenerado.
    const normales: ([number, number] | null)[] = [];
    for (let i = 0; i < tramos; i++) {
      const a = p[i]!, c = p[(i + 1) % m]!;
      const dz = c.z - a.z, dr = c.r - a.r;
      const largo = Math.hypot(dz, dr);
      normales.push(largo < 1e-12 ? null : [dr / largo, -dz / largo]);
    }
    for (let i = 0; i < tramos; i++) {
      const ni = normales[i];
      if (!ni) continue;
      const a = p[i]!, c = p[(i + 1) % m]!;
      if (a.r < 1e-9 && c.r < 1e-9) continue;
      const previo = i > 0 ? normales[i - 1] : l.cerrada ? normales[tramos - 1] : null;
      const siguiente = i < tramos - 1 ? normales[i + 1] : l.cerrada ? normales[0] : null;
      const na = mezclar(ni, previo ?? null);
      const nc = mezclar(ni, siguiente ?? null);
      let anterior: [number, number] | null = null;
      for (let k = k0; k <= n; k++) {
        const ang = (k / n) * Math.PI * 2;
        const cs = k === n ? 1 : Math.cos(ang), sn = k === n ? 0 : Math.sin(ang);
        const va = b.vertice(a.z, a.r * cs, a.r * sn, na[0], na[1] * cs, na[1] * sn);
        const vc = b.vertice(c.z, c.r * cs, c.r * sn, nc[0], nc[1] * cs, nc[1] * sn);
        if (anterior) {
          const guia: [number, number, number] = [ni[0], ni[1] * Math.cos(ang - Math.PI / n), ni[1] * Math.sin(ang - Math.PI / n)];
          b.cuadrilatero(anterior[0], anterior[1], vc, va, guia);
        }
        anterior = [va, vc];
      }
    }
  }
  return b.malla();
}

/** Normal del vértice entre dos tramos: la media si casi son la misma superficie; si no, la del propio tramo. */
function mezclar(propia: readonly [number, number], vecina: readonly [number, number] | null): [number, number] {
  if (!vecina) return [propia[0], propia[1]];
  const punto = propia[0] * vecina[0] + propia[1] * vecina[1];
  if (punto < COS_SUAVE) return [propia[0], propia[1]];
  const z = propia[0] + vecina[0], r = propia[1] + vecina[1];
  const l = Math.hypot(z, r);
  return l < 1e-12 ? [propia[0], propia[1]] : [z / l, r / l];
}

/** Rectángulo de la sección (z, r) con material. */
export interface RectanguloSeccion { z0: number; z1: number; r0: number; r1: number }

/**
 * Sección de la pieza por un plano que pasa por el eje, como rectángulos: las rodajas contiguas iguales se
 * unen en bandas y cada intervalo de radio con material de una banda es un rectángulo (el interior de los
 * taladros y mandrinados queda sin cubrir).
 */
export function bandasSeccion(pieza: PiezaTorno): RectanguloSeccion[] {
  const salida: RectanguloSeccion[] = [];
  const n = pieza.nRodajas;
  let i = 0;
  while (i < n) {
    const r = pieza.rodaja(i);
    let j = i + 1;
    while (j < n && iguales(pieza.rodaja(j), r)) j++;
    for (let k = 0; k + 1 < r.length; k += 2) {
      if (r[k + 1]! - r[k]! > 1e-9) salida.push({ z0: pieza.zBorde(i), z1: pieza.zBorde(j), r0: r[k]!, r1: r[k + 1]! });
    }
    i = j;
  }
  return salida;
}

function iguales(a: readonly number[], b: readonly number[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
  return true;
}

/**
 * Las dos caras planas del corte de un cuarto (planos θ = 90° y θ = 0°/360°), a partir de la sección. Sus
 * normales miran al cuarto que se ha quitado: +Y en el plano de 90° y +Z en el de 0°.
 */
export function mallaSeccion(rects: readonly RectanguloSeccion[]): Malla {
  const b = new Constructor(false);
  for (const q of rects) {
    // Plano θ = 90°: (z, 0, r), normal +Y.
    b.cuadrilatero(
      b.vertice(q.z0, 0, q.r0, 0, 1, 0), b.vertice(q.z1, 0, q.r0, 0, 1, 0),
      b.vertice(q.z1, 0, q.r1, 0, 1, 0), b.vertice(q.z0, 0, q.r1, 0, 1, 0), [0, 1, 0]);
    // Plano θ = 0°: (z, r, 0), normal +Z.
    b.cuadrilatero(
      b.vertice(q.z0, q.r0, 0, 0, 0, 1), b.vertice(q.z1, q.r0, 0, 0, 0, 1),
      b.vertice(q.z1, q.r1, 0, 0, 0, 1), b.vertice(q.z0, q.r1, 0, 0, 0, 1), [0, 0, 1]);
  }
  return b.malla();
}

// ------------------------------------------------------------------ mapa de alturas (fresa)

export const PRESUPUESTO_TRIANGULOS = 500_000;

/** Intervalo de cotas Z con material: de la celda más baja con material a la cara superior. */
export function rangoProfundidad(p: PiezaFresa): { bajo: number; alto: number } {
  const zMin = p.bruto.min.z + 1e-6;
  let bajo = p.bruto.max.z;
  for (let i = 0; i < p.cotas.length; i++) { const c = p.cotas[i]!; if (c > zMin && c < bajo) bajo = c; }
  return { bajo, alto: p.bruto.max.z };
}

/** Posición del color de una cota en la rampa: 1 = cara superior, 0 = la cota más profunda con material. */
export function fraccionProfundidad(cota: number, rango: { bajo: number; alto: number }): number {
  const d = rango.alto - rango.bajo;
  return d > 1e-9 ? Math.min(1, Math.max(0, (cota - rango.bajo) / d)) : 1;
}

export const mezclarColor = (bajo: Rgb, alto: Rgb, f: number): Rgb => [
  bajo[0] + (alto[0] - bajo[0]) * f, bajo[1] + (alto[1] - bajo[1]) * f, bajo[2] + (alto[2] - bajo[2]) * f,
];

export interface OpcionesMallaFresa {
  presupuesto?: number;
  /** Colores de la cota más baja y de la cara superior (0 a 1). Sin ellos la malla no lleva colores. */
  rampa?: { bajo: Rgb; alto: Rgb };
}

export interface ResultadoMallaFresa {
  malla: Malla;
  triangulos: number;
  /** Celdas por lado de la malla (1 = la resolución del modelo; más = bajada para no pasar del presupuesto). */
  reduccion: number;
}

interface Rejilla { nx: number; ny: number; celda: number; nivel: Float32Array }

/**
 * Malla del mapa de alturas: un techo por celda con material, paredes verticales entre celdas de distinta
 * altura (y con el exterior), y la base; sin techo ni base en las celdas vacías (agujeros pasantes). Las celdas
 * vecinas de la misma altura se unen en rectángulos (greedy) y las paredes en tiras, de modo que las
 * superficies planas son pocos triángulos. Si aun así supera `presupuesto`, baja la resolución de la malla
 * (la altura de un bloque es la mayor de sus celdas) hasta que quepa.
 */
export function mallaFresa(pieza: PiezaFresa, opciones: OpcionesMallaFresa = {}): ResultadoMallaFresa {
  const presupuesto = opciones.presupuesto ?? PRESUPUESTO_TRIANGULOS;
  const zMin = pieza.bruto.min.z;
  const base: Rejilla = { nx: pieza.nx, ny: pieza.ny, celda: pieza.celda, nivel: new Float32Array(pieza.cotas.length) };
  for (let i = 0; i < pieza.cotas.length; i++) { const c = pieza.cotas[i]!; base.nivel[i] = c > zMin + 1e-6 ? c : zMin; }
  const rango = rangoProfundidad(pieza);
  for (let s = 1; s <= 64; s++) {
    const r = s === 1 ? base : reducir(base, s, zMin);
    try {
      const malla = construirFresa(pieza, r, zMin, rango, opciones.rampa, s === 64 ? Infinity : presupuesto);
      return { malla, triangulos: triangulosDe(malla), reduccion: s };
    } catch (e) {
      if (!(e instanceof ExcesoDeTriangulos)) throw e;
    }
  }
  throw new Error('Malla de fresa: no cabe en el presupuesto');
}

function reducir(r: Rejilla, s: number, zMin: number): Rejilla {
  const nx = Math.ceil(r.nx / s), ny = Math.ceil(r.ny / s);
  const nivel = new Float32Array(nx * ny).fill(zMin);
  for (let j = 0; j < r.ny; j++) {
    for (let i = 0; i < r.nx; i++) {
      const k = Math.floor(j / s) * nx + Math.floor(i / s);
      const v = r.nivel[j * r.nx + i]!;
      if (v > nivel[k]!) nivel[k] = v;
    }
  }
  return { nx, ny, celda: r.celda * s, nivel };
}

function construirFresa(
  pieza: PiezaFresa, r: Rejilla, zMin: number, rango: { bajo: number; alto: number },
  rampa: OpcionesMallaFresa['rampa'], limite: number,
): Malla {
  const { nx, ny, celda, nivel } = r;
  const { min, max } = pieza.bruto;
  const b = new Constructor(!!rampa, limite * 1, 4096);
  const X = (i: number) => Math.min(min.x + i * celda, max.x);
  const Y = (j: number) => Math.min(min.y + j * celda, max.y);
  const color = (cota: number): Rgb | undefined => (rampa ? mezclarColor(rampa.bajo, rampa.alto, fraccionProfundidad(cota, rango)) : undefined);
  const hay = (i: number, j: number) => nivel[j * nx + i]! > zMin;

  /** Rectángulo horizontal a la cota z con la normal arriba o abajo. */
  const horizontal = (ia: number, ib: number, ja: number, jb: number, z: number, arriba: boolean, c: Rgb | undefined) => {
    const ny_ = arriba ? 1 : -1;
    b.cuadrilatero(
      b.vertice(X(ia), z, -Y(ja), 0, ny_, 0, c), b.vertice(X(ib), z, -Y(ja), 0, ny_, 0, c),
      b.vertice(X(ib), z, -Y(jb), 0, ny_, 0, c), b.vertice(X(ia), z, -Y(jb), 0, ny_, 0, c), [0, ny_, 0]);
  };

  // Techos y base: rectángulos de celdas con la misma clave (la cota; para la base, solo «hay material»).
  const visitado = new Uint8Array(nx * ny);
  const rectangulos = (clave: (i: number, j: number) => number, emitir: (ia: number, ib: number, ja: number, jb: number, k: number) => void) => {
    visitado.fill(0);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (visitado[j * nx + i] || !hay(i, j)) continue;
        const k = clave(i, j);
        let w = 1;
        while (i + w < nx && !visitado[j * nx + i + w] && hay(i + w, j) && clave(i + w, j) === k) w++;
        let h = 1;
        crece: while (j + h < ny) {
          for (let q = 0; q < w; q++) if (visitado[(j + h) * nx + i + q] || !hay(i + q, j + h) || clave(i + q, j + h) !== k) break crece;
          h++;
        }
        for (let q = 0; q < h; q++) visitado.fill(1, (j + q) * nx + i, (j + q) * nx + i + w);
        emitir(i, i + w, j, j + h, k);
      }
    }
  };
  rectangulos((i, j) => nivel[j * nx + i]!, (ia, ib, ja, jb, z) => horizontal(ia, ib, ja, jb, z, true, color(z)));
  rectangulos(() => 0, (ia, ib, ja, jb) => horizontal(ia, ib, ja, jb, zMin, false, color(rango.bajo)));

  // Paredes: en cada línea de la rejilla, entre la celda de un lado y la del otro (o el exterior, a la cota de la base).
  const nivelEn = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? zMin : nivel[j * nx + i]!);
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j < ny;) {
      const la = nivelEn(i - 1, j), lb = nivelEn(i, j);
      if (la === lb) { j++; continue; }
      let jf = j + 1;
      while (jf < ny && nivelEn(i - 1, jf) === la && nivelEn(i, jf) === lb) jf++;
      const bajo = Math.min(la, lb), alto = Math.max(la, lb);
      const nxn = la > lb ? 1 : -1; // mira hacia el lado más bajo
      const c = color((bajo + alto) / 2);
      const x = X(i);
      b.cuadrilatero(
        b.vertice(x, bajo, -Y(j), nxn, 0, 0, c), b.vertice(x, bajo, -Y(jf), nxn, 0, 0, c),
        b.vertice(x, alto, -Y(jf), nxn, 0, 0, c), b.vertice(x, alto, -Y(j), nxn, 0, 0, c), [nxn, 0, 0]);
      j = jf;
    }
  }
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i < nx;) {
      const la = nivelEn(i, j - 1), lb = nivelEn(i, j);
      if (la === lb) { i++; continue; }
      let ifin = i + 1;
      while (ifin < nx && nivelEn(ifin, j - 1) === la && nivelEn(ifin, j) === lb) ifin++;
      const bajo = Math.min(la, lb), alto = Math.max(la, lb);
      // La Y de la máquina crece hacia −Z de three.js: si el lado de menor Y es el alto, la pared mira a +Y (−Z).
      const nzn = la > lb ? -1 : 1;
      const c = color((bajo + alto) / 2);
      const y = -Y(j);
      b.cuadrilatero(
        b.vertice(X(i), bajo, y, 0, 0, nzn, c), b.vertice(X(ifin), bajo, y, 0, 0, nzn, c),
        b.vertice(X(ifin), alto, y, 0, 0, nzn, c), b.vertice(X(i), alto, y, 0, 0, nzn, c), [0, 0, nzn]);
      i = ifin;
    }
  }
  return b.malla();
}

// ------------------------------------------------------------------ 2D de la fresa

/**
 * Imagen RGBA de la planta: un píxel por celda, con la fila 0 arriba (la Y de la máquina más alta) y la
 * columna 0 a la izquierda (X menor). Cuanto más profunda la cota, más oscuro (`bajo`); la cara superior va en
 * `alto`. Una celda sin material (agujero pasante) es transparente: se ve el fondo del lienzo.
 */
export function pixelesProfundidad(p: PiezaFresa, bajo: Rgb, alto: Rgb): Uint8ClampedArray<ArrayBuffer> {
  const datos = new Uint8ClampedArray(new ArrayBuffer(p.nx * p.ny * 4));
  const zMin = p.bruto.min.z + 1e-6;
  const rango = rangoProfundidad(p);
  for (let iy = 0; iy < p.ny; iy++) {
    const fila = p.ny - 1 - iy;
    for (let ix = 0; ix < p.nx; ix++) {
      const c = p.cotas[iy * p.nx + ix]!;
      if (c <= zMin) continue;
      const k = mezclarColor(bajo, alto, fraccionProfundidad(c, rango));
      const o = (fila * p.nx + ix) * 4;
      datos[o] = Math.round(k[0]); datos[o + 1] = Math.round(k[1]); datos[o + 2] = Math.round(k[2]); datos[o + 3] = 255;
    }
  }
  return datos;
}

/** Alzado XZ: para cada columna de X, la cota más alta de material en cualquier Y (el perfil visto de frente). */
export function perfilSuperior(p: PiezaFresa): Float32Array {
  const perfil = new Float32Array(p.nx).fill(p.bruto.min.z);
  const zMin = p.bruto.min.z + 1e-6;
  for (let iy = 0; iy < p.ny; iy++) {
    for (let ix = 0; ix < p.nx; ix++) {
      const c = p.cotas[iy * p.nx + ix]!;
      if (c > zMin && c > perfil[ix]!) perfil[ix] = c;
    }
  }
  return perfil;
}

/** Alzado XZ: el corte del material por el plano Y = y (null si cae fuera del bruto). Sin material, la cota de la base. */
export function perfilEnY(p: PiezaFresa, y: number): Float32Array | null {
  const iy = Math.floor((y - p.bruto.min.y) / p.celda);
  if (!Number.isFinite(iy) || iy < 0 || iy >= p.ny) return null;
  const perfil = new Float32Array(p.nx);
  const zMin = p.bruto.min.z;
  for (let ix = 0; ix < p.nx; ix++) { const c = p.cotas[iy * p.nx + ix]!; perfil[ix] = c > zMin + 1e-6 ? c : zMin; }
  return perfil;
}

/** Color CSS «#rgb» o «#rrggbb» a [r, g, b] (0 a 255); null si no es de esa forma. */
export function parsearColor(css: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
