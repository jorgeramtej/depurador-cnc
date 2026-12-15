import type { Segmento } from '../nucleo/trayectoria';
import { arcoDelTramo, encoger, type PuntoZX, type RectanguloZX } from './geometria-zx';
import type { Bruto } from './regla';

/** Bruto de torno. */
export type BrutoCilindro = Extract<Bruto, { tipo: 'cilindro' }>;
type Cilindro = BrutoCilindro;

/** Bruto del torno en el plano ZX, en unidades internas (mm, X en radio): de zCara − longitud a zCara, radio diametro/2. */
export function rectanguloBruto(b: Cilindro): RectanguloZX {
  const r = b.diametro / 2;
  return { zMin: b.zCara - b.longitud, zMax: b.zCara, xMin: -r, xMax: r };
}

/** Ancho de las franjas en Z del modelo de material, en mm. */
const ANCHO_FRANJA = 0.5;

/**
 * Material que queda del bruto de torno mientras se ejecuta el programa, para saber si un
 * rápido entra en él (E060). Modelo (documentado en el informe de la tarea 1.18):
 *
 * - Solo cuenta el bruto por delante del plato (Z ≥ zAmarre): lo que está dentro del plato es
 *   cosa de E062.
 * - Torneado exterior: cuando la herramienta corta pasando por (z, r), con r = |X| en radio,
 *   ya no queda material con Z ≥ z y radio ≥ r (la herramienta llegó desde fuera y desde la
 *   cara). Así el refrentado hasta X0 en Z0 quita todo lo que hay delante de Z0, y un
 *   cilindrado a radio 23 hasta Z-30 quita lo que está por encima de 23 hasta Z-30.
 * - El material que queda en cada Z es un radio R(z) que solo puede bajar. Se guarda por
 *   franjas de 0,5 mm, y en cada franja se usa el radio cortado hasta su borde de mayor Z:
 *   el modelo nunca cree que queda material donde ya se cortó (no da falsos positivos) y a
 *   cambio puede dar por cortado hasta medio milímetro de más (algún choque rozando un
 *   escalón puede no verse). Ranuras y mecanizado interior quedan del lado prudente: se
 *   da por quitado más material del real.
 */
export class MaterialTorno {
  private readonly zIni: number;
  private readonly zFin: number;
  /** Radio de material que queda en cada franja [zIni + i·ancho, zIni + (i+1)·ancho]. */
  private readonly radios: number[];
  /** Un corte con posición desconocida: ya no se sabe qué material queda. */
  incierto = false;

  constructor(b: Cilindro) {
    const r = rectanguloBruto(b);
    this.zIni = Math.max(r.zMin, b.zAmarre);
    this.zFin = r.zMax;
    const n = this.zFin > this.zIni ? Math.ceil((this.zFin - this.zIni) / ANCHO_FRANJA - 1e-9) : 0;
    this.radios = new Array<number>(n).fill(r.xMax);
  }

  private bordeSuperior(i: number): number {
    return Math.min(this.zFin, this.zIni + (i + 1) * ANCHO_FRANJA);
  }

  /** Quita el material con Z ≥ p.z y radio ≥ |p.x|. */
  quitarDesde(p: PuntoZX): void {
    const r = Math.abs(p.x);
    for (let i = 0; i < this.radios.length; i++) {
      if (this.bordeSuperior(i) >= p.z && r < this.radios[i]) this.radios[i] = r;
    }
  }

  /** Quita el material que barre un tramo de corte (recta o arco). */
  quitar(s: Segmento): void {
    const arco = arcoDelTramo(s);
    if (!arco) {
      this.quitarRecta({ z: s.desde.z, x: s.desde.x }, { z: s.hasta.z, x: s.hasta.x });
      return;
    }
    // El arco se recorre en cuerdas cortas (de 1° como mucho).
    const radio = Math.hypot(arco.desde.z - arco.centro.z, arco.desde.x - arco.centro.x);
    const a0 = Math.atan2(arco.desde.x - arco.centro.x, arco.desde.z - arco.centro.z);
    const a1 = Math.atan2(arco.hasta.x - arco.centro.x, arco.hasta.z - arco.centro.z);
    const dosPi = 2 * Math.PI;
    let barrido = arco.sentido === 'antihorario' ? (((a1 - a0) % dosPi) + dosPi) % dosPi : (((a0 - a1) % dosPi) + dosPi) % dosPi;
    if (barrido < 1e-12) barrido = dosPi;
    const signo = arco.sentido === 'antihorario' ? 1 : -1;
    const pasos = Math.max(1, Math.ceil(barrido / (Math.PI / 180)));
    let anterior: PuntoZX = arco.desde;
    for (let k = 1; k <= pasos; k++) {
      const ang = a0 + signo * barrido * (k / pasos);
      const p = k === pasos ? arco.hasta : { z: arco.centro.z + radio * Math.cos(ang), x: arco.centro.x + radio * Math.sin(ang) };
      this.quitarRecta(anterior, p);
      anterior = p;
    }
  }

  /** Para cada franja, el menor |X| de la parte de la recta con Z ≤ borde superior de la franja. */
  private quitarRecta(a: PuntoZX, b: PuntoZX): void {
    for (let i = 0; i < this.radios.length; i++) {
      const zb = this.bordeSuperior(i);
      const m = menorRadioHasta(a, b, zb);
      if (m !== null && m < this.radios[i]) this.radios[i] = m;
    }
  }

  /**
   * Rectángulos del material que queda (franjas contiguas de igual radio unidas), con la
   * holgura `margen` metida hacia dentro en X y en los extremos en Z del bruto, pero no entre
   * franjas: así no quedan rendijas por las que se cuele un rápido.
   */
  rectangulos(margen: number): RectanguloZX[] {
    const salida: RectanguloZX[] = [];
    let i = 0;
    while (i < this.radios.length) {
      let j = i;
      while (j + 1 < this.radios.length && this.radios[j + 1] === this.radios[i]) j++;
      const r = this.radios[i];
      if (r > margen) {
        const zMin = this.zIni + i * ANCHO_FRANJA;
        const zMax = this.bordeSuperior(j);
        const rect = encoger({ zMin, zMax, xMin: -r, xMax: r }, margen);
        salida.push({ ...rect, zMin: i === 0 ? rect.zMin : zMin, zMax: j === this.radios.length - 1 ? rect.zMax : zMax });
      }
      i = j + 1;
    }
    return salida;
  }
}

/** Menor |x| de la parte del segmento a-b con z ≤ zb; null si ninguna parte cumple. */
function menorRadioHasta(a: PuntoZX, b: PuntoZX, zb: number): number | null {
  let p = a;
  let q = b;
  if (p.z > zb && q.z > zb) return null;
  if (p.z > zb || q.z > zb) {
    // Se recorta la parte con z > zb.
    const t = (zb - p.z) / (q.z - p.z);
    const corte = { z: zb, x: p.x + t * (q.x - p.x) };
    if (p.z > zb) p = corte; else q = corte;
  }
  if ((p.x <= 0 && q.x >= 0) || (p.x >= 0 && q.x <= 0)) return 0;
  return Math.min(Math.abs(p.x), Math.abs(q.x));
}
