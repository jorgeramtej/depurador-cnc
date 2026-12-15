import type { Posicion } from '../nucleo/estado-modal';
import type { Segmento } from '../nucleo/trayectoria';
import { HOLGURA } from './geometria-zx';
import type { Bruto } from './regla';

/** Bruto de fresa. */
export type BrutoPrisma = Extract<Bruto, { tipo: 'prisma' }>;

/** Máximo de celdas por lado de la rejilla del modelo. */
const CELDAS_MAX = 200;

/** Primer punto donde un rápido toca material. */
export interface Choque {
  punto: Posicion;
  /** El rápido acaba dentro del material (si no, lo atraviesa y sale). */
  entra: boolean;
  /** Antes hubo un corte con una herramienta de diámetro desconocido: no se sabe cuánto material quitó, así que el choque es aproximado. */
  dudoso: boolean;
}

/**
 * Material que queda del bruto de fresa mientras se ejecuta el programa, para saber si un rápido
 * entra en él (E060). Modelo (mapa de alturas, documentado en el informe de la tarea 3.5):
 *
 * - El bruto se divide en una rejilla XY (celdas de 1 mm o más, como mucho 200 por lado) y cada celda
 *   guarda la cota Z hasta la que llega el material: al empezar, la cara superior del prisma.
 * - Un movimiento de trabajo (G01, G02, G03 y los tramos de trabajo de los ciclos) que pasa por una
 *   celda a una cota inferior a la que tiene baja la celda hasta esa cota: la herramienta llegó desde
 *   arriba y ya no queda material por encima de ella. Se quitan también las celdas a menos de un
 *   radio de herramienta más una celda: el modelo da por quitado más material del real, así que no
 *   da falsos choques (a cambio, algún roce con una pared puede no verse). Es un modelo de 2,5 ejes:
 *   no sabe de socavones ni de fresado lateral bajo material.
 * - Un rápido choca si, en algún punto de su recta, la herramienta (el centro, sin radio) queda por
 *   debajo de la cota del material de esa celda.
 * - Si el diámetro de la herramienta es desconocido, desde ese corte todo choque es `dudoso` (aviso,
 *   no error) y sin umbral de distancia: no se sabe cuánto material se quitó a los lados, así que
 *   la comprobación es aproximada. No es una duda de la máquina: falta el diámetro en la tabla.
 * - Un corte con posición desconocida deja el modelo `incierto` y E060 deja de comprobar.
 */
export class MaterialFresa {
  private readonly celda: number;
  private readonly nx: number;
  private readonly ny: number;
  private readonly cotas: Float64Array;
  /** Primer corte hecho con una herramienta sin diámetro (`herramienta`: su número, si se conoce). */
  sinDiametro: { herramienta: number | null } | undefined;
  /** Un corte con posición desconocida: ya no se sabe qué material queda. */
  incierto = false;

  constructor(private readonly b: BrutoPrisma) {
    const dx = b.max.x - b.min.x, dy = b.max.y - b.min.y;
    this.celda = Math.max(1, Math.max(dx, dy) / CELDAS_MAX);
    this.nx = Math.max(1, Math.ceil(dx / this.celda - 1e-9));
    this.ny = Math.max(1, Math.ceil(dy / this.celda - 1e-9));
    this.cotas = new Float64Array(this.nx * this.ny).fill(b.max.z);
  }

  /** Cota Z hasta la que llega el material en la celda de (x, y), o null si está fuera del bruto en XY. */
  alturaEn(x: number, y: number): number | null {
    const i = this.indice(x, y);
    return i < 0 ? null : this.cotas[i]!;
  }

  /** ¿Queda material en ese punto? (la herramienta, por debajo de la cota de su celda y dentro del bruto). */
  hayMaterialEn(p: Posicion): boolean {
    const i = this.indice(p.x, p.y);
    return i >= 0 && p.z < this.cotas[i]! - HOLGURA && p.z > this.b.min.z + HOLGURA;
  }

  /** Quita el material que corta un movimiento de trabajo. `radio`: el de la herramienta, si se conoce. */
  cortar(s: Segmento, radio: number | undefined): void {
    for (const p of this.puntos(s)) this.cortarEn(p, radio, s.herramienta);
  }

  /** Corta en un solo punto (movimiento de trabajo cuyo principio se desconoce: solo vale su destino). */
  cortarEn(p: Posicion, radio: number | undefined, herramienta: number | null = null): void {
    const i = this.indice(p.x, p.y);
    if (i < 0 || p.z >= this.cotas[i]! - HOLGURA) return;
    const z = Math.max(p.z, this.b.min.z);
    const r = (radio ?? 0) + this.celda;
    this.recorrerCeldas(p, r, (k) => { if (z < this.cotas[k]!) this.cotas[k] = z; });
    if (radio === undefined) this.sinDiametro ??= { herramienta };
  }

  /** Primer punto del rápido que toca material, o null. `desde` desconocido: solo se mira el destino. */
  primerChoque(desde: Posicion | undefined, hasta: Posicion): Choque | null {
    const ps = desde ? this.puntos({ desde, hasta } as Segmento) : [hasta];
    const entra = this.hayMaterialEn(hasta);
    for (const p of ps) {
      if (!this.hayMaterialEn(p)) continue;
      return { punto: p, entra, dudoso: this.sinDiametro !== undefined };
    }
    return null;
  }

  /** Perfil del material en el corte y = `y`, vista XZ: rectángulos con `zMin..zMax` en X y `xMin..xMax` en Z (el convenio de las figuras). */
  perfilX(y: number): { zMin: number; zMax: number; xMin: number; xMax: number }[] {
    const fila = Math.min(this.ny - 1, Math.max(0, Math.floor((y - this.b.min.y) / this.celda)));
    const salida: { zMin: number; zMax: number; xMin: number; xMax: number }[] = [];
    let i = 0;
    while (i < this.nx) {
      const top = this.cotas[fila * this.nx + i]!;
      let j = i + 1;
      while (j < this.nx && this.cotas[fila * this.nx + j] === top) j++;
      if (top > this.b.min.z) {
        salida.push({ zMin: this.b.min.x + i * this.celda, zMax: Math.min(this.b.max.x, this.b.min.x + j * this.celda), xMin: this.b.min.z, xMax: top });
      }
      i = j;
    }
    return salida;
  }

  private indice(x: number, y: number): number {
    const b = this.b;
    if (x < b.min.x - HOLGURA || x > b.max.x + HOLGURA || y < b.min.y - HOLGURA || y > b.max.y + HOLGURA) return -1;
    const ix = Math.min(this.nx - 1, Math.max(0, Math.floor((x - b.min.x) / this.celda)));
    const iy = Math.min(this.ny - 1, Math.max(0, Math.floor((y - b.min.y) / this.celda)));
    return iy * this.nx + ix;
  }

  private recorrerCeldas(p: Posicion, r: number, f: (k: number) => void): void {
    const b = this.b;
    const i0 = Math.max(0, Math.floor((p.x - r - b.min.x) / this.celda)), i1 = Math.min(this.nx - 1, Math.floor((p.x + r - b.min.x) / this.celda));
    const j0 = Math.max(0, Math.floor((p.y - r - b.min.y) / this.celda)), j1 = Math.min(this.ny - 1, Math.floor((p.y + r - b.min.y) / this.celda));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * this.nx + i);
  }

  /** Puntos del tramo (recta o arco) cada media celda, con el principio y el final. */
  private puntos(s: Segmento): Posicion[] {
    const largo = Math.hypot(s.hasta.x - s.desde.x, s.hasta.y - s.desde.y, s.hasta.z - s.desde.z);
    if (s.tipo === 'arco' && s.centro && s.sentido) {
      const [a, b, c] = s.plano === 'ZX' ? (['z', 'x', 'y'] as const) : s.plano === 'YZ' ? (['y', 'z', 'x'] as const) : (['x', 'y', 'z'] as const);
      const r = Math.hypot(s.desde[a] - s.centro[a], s.desde[b] - s.centro[b]);
      const a0 = Math.atan2(s.desde[b] - s.centro[b], s.desde[a] - s.centro[a]);
      const a1 = Math.atan2(s.hasta[b] - s.centro[b], s.hasta[a] - s.centro[a]);
      const dos = 2 * Math.PI;
      const mod = (v: number): number => ((v % dos) + dos) % dos;
      let barrido = s.sentido === 'antihorario' ? mod(a1 - a0) : mod(a0 - a1);
      if (barrido < 1e-9 && largo < 1e-9) barrido = dos;
      const n = Math.min(4000, Math.max(2, Math.ceil((r * barrido) / (this.celda / 2))));
      const signo = s.sentido === 'antihorario' ? 1 : -1;
      const salida: Posicion[] = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, ang = a0 + signo * barrido * t;
        const p = { x: 0, y: 0, z: 0 };
        p[a] = s.centro[a] + r * Math.cos(ang);
        p[b] = s.centro[b] + r * Math.sin(ang);
        p[c] = s.desde[c] + (s.hasta[c] - s.desde[c]) * t;
        salida.push(p);
      }
      salida[n] = { ...s.hasta };
      return salida;
    }
    const n = Math.min(4000, Math.max(1, Math.ceil(largo / (this.celda / 2))));
    return Array.from({ length: n + 1 }, (_, k) => ({
      x: s.desde.x + ((s.hasta.x - s.desde.x) * k) / n,
      y: s.desde.y + ((s.hasta.y - s.desde.y) * k) / n,
      z: s.desde.z + ((s.hasta.z - s.desde.z) * k) / n,
    }));
  }
}
