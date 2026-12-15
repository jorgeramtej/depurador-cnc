import type { Segmento } from '../nucleo/trayectoria';
import type { Herramienta } from '../validador/regla';
import type { BrutoCilindro } from '../validador/material-torno';
import type { MotivoFaltaMaterial } from './falta';
import { puntosDelTramo } from './trayectos';

/*
 * Material del torno: el bruto cilindro partido en rodajas en Z, cada una con la lista
 * ordenada de intervalos de radio [r0, r1] que tienen material (al principio, [0, R]).
 * Unidades internas: mm, X en RADIO (se trabaja con |x|), plano ZX. Todo el bruto cuenta, también
 * la parte que hay dentro del plato.
 *
 * Punta teórica: la herramienta es un punto (sin radio de plaquita), así que la pieza que se
 * dibuja es la programada. El error de forma es como mucho una rodaja (0,1 mm; más ancha si
 * el bruto pasa de 400 mm de largo, porque hay 4000 rodajas como máximo).
 *
 * Qué quita cada tramo de trabajo según el `tipo` de la herramienta T (sin tabla o sin tipo
 * no se quita nada, 'sinTipo'; los ciclos de ranurar G88 y G89 del 8055T se tratan como 'ranurar'):
 * - exterior: en cada rodaja que barre, todo el radio ≥ el de la trayectoria (el menor dentro de
 *   la rodaja). Un tramo de REFRENTADO (Z constante o hacia +Z, |x| disminuye y más radial que
 *   axial) quita además hacia +Z, hasta LONGITUD_FILO, todo lo que tenga radio ≥ el de la punta
 *   (las creces de la cara). Excepción, el HOMBRO: si la herramienta llega a ese punto
 *   siguiendo el perfil (los tramos seguidos anteriores, rectos, inclinados o en arco, suman más
 *   de UMBRAL_HOMBRO hacia −Z dentro del material y este lo sigue teniendo justo detrás), es un escalón
 *   hacia dentro de un contorno descendente y el material de +Z pertenece a la pieza: no se
 *   limpia hacia +Z. Límite: un refrentado que parte justo del radio del bruto tras un
 *   avance de más de UMBRAL_HOMBRO dentro del material se toma por hombro.
 * - interior: simétrico; en cada rodaja que barre, el radio ≤ el de la trayectoria (desde 0).
 * - broca: cilindro de radio diametro/2 hasta la Z de la punta (sin cono), desde la Z mayor del
 *   tramo. Fuera del eje (X distinto de 0), sin quitar, 'fueraDeEje'. Sin diámetro, sin quitar,
 *   'sinDiametro'. También son brocas los tramos de ciclos de taladrado (G74, G81, G82 y G83)
 *   que van por X0, sea cual sea el tipo: así se tratan los G83 del 8055T y los G74, G81, G82 y
 *   G83 del torno Haas.
 * - ranurar: plaquita rectangular de `ancho`; el punto programado es su esquina IZQUIERDA (lado
 *   −Z) y ocupa [z, z+ancho]. Movimiento en X: quita el radio ≥ el de la punta en ese ancho (si
 *   sube de X partiendo de un hueco interior con material por encima, quita lo barrido
 *   [r0, r1]). Movimiento en Z (|dz| ≥ |dr|): CILINDRADO con ese ancho, salvo que sea
 *   AXIAL (ranura frontal): el tramo es de un G74 a X>0, o empieza donde no hay material en
 *   [x−ancho, x] de su rodaja de entrada (la de su Z inicial, o la de la cara si empieza fuera)
 *   y esa rodaja tiene material por encima y por debajo de esa banda. Entonces ocupa el radio
 *   [x−ancho, x] y quita las rodajas que recorre. Sin `ancho`, 'sinAncho'.
 * - roscar, o cualquier tramo axial con `pasoRosca`: perfil en V de 60° con la punta en la
 *   trayectoria, en anillos (la rosca vista en sección, sin hélice) en los múltiplos de
 *   `pasoRosca` de Z que recorre el tramo (retícula común: las pasadas coinciden aunque
 *   empiecen en Z distinta). Exterior quita el radio ≥ x + |dz|/tan 30°; interior (tipo
 *   interior, o la superficie más cercana a la punta tiene el material por encima) el
 *   simétrico: ≤ x − |dz|/tan 30°.
 * - Un tramo a X≈0 con movimiento en Z de una herramienta que no es broca: no quita,
 *   'brocaSinDescribir'. Un refrentado hasta X0 o más allá (X negativa) es normal.
 * - Los tramos `rapido` no quitan nada.
 */

/** Ancho de las rodajas en mm, y número máximo de rodajas. */
export const ANCHO_RODAJA = 0.1;
export const RODAJAS_MAX = 4000;
/** Longitud de filo: hasta dónde limpia hacia +Z un refrentado, en mm. */
export const LONGITUD_FILO = 12;
/** Un avance de cilindrado de más de estos mm dentro del material convierte el escalón siguiente en un hombro. */
export const UMBRAL_HOMBRO = 2;
/** |x| por debajo del cual se está en el eje, en mm. */
const TOLERANCIA_EJE = 0.01;
/** Flecha máxima de las cuerdas de un arco, en mm. */
const TOLERANCIA_ARCO = 0.005;
const EPS = 1e-9;
const EPS_Z = 1e-6;
/** 1 / tan 30°: pendiente del flanco de la rosca. */
const COT30 = Math.sqrt(3);

const CICLOS_RANURA = new Set(['G88', 'G89']);
const CICLOS_TALADRO = new Set(['G74', 'G81', 'G82', 'G83']);

export interface PuntoZR { z: number; r: number }
/** Intervalo de radio con material. */
export type IntervaloR = readonly [number, number];

interface PuntaZR { z: number; r: number }

interface UltimoCorte {
  herramienta: number | null;
  z: number;
  r: number;
  /** mm que lleva avanzados hacia −Z dentro del bruto desde que empezó esta serie de tramos seguidos. */
  avance: number;
}

type Rodaja = readonly number[];

export class PiezaTorno {
  readonly bruto: BrutoCilindro;
  readonly zMin: number;
  readonly zMax: number;
  /** Radio del bruto. */
  readonly radio: number;
  /** Ancho de cada rodaja en Z. */
  readonly ancho: number;
  readonly nRodajas: number;
  /** Cambia cada vez que un tramo cambia el material; la vista rehace la malla si cambia. */
  version = 0;
  /** Rodajas con copia al escribir: clonar solo copia las referencias. */
  private rodajas: Rodaja[];
  private cambios = 0;
  private ultimo: UltimoCorte | null = null;

  constructor(bruto: BrutoCilindro, origen?: PiezaTorno) {
    this.bruto = bruto;
    this.radio = bruto.diametro / 2;
    this.zMax = bruto.zCara;
    this.zMin = bruto.zCara - bruto.longitud;
    if (origen) {
      this.nRodajas = origen.nRodajas;
      this.ancho = origen.ancho;
      this.rodajas = origen.rodajas.slice();
      this.version = origen.version;
      this.ultimo = origen.ultimo ? { ...origen.ultimo } : null;
      return;
    }
    this.nRodajas = Math.max(1, Math.min(RODAJAS_MAX, Math.ceil(bruto.longitud / ANCHO_RODAJA - 1e-9)));
    this.ancho = bruto.longitud / this.nRodajas;
    const inicial: Rodaja = Object.freeze([0, this.radio]);
    this.rodajas = new Array<Rodaja>(this.nRodajas).fill(inicial);
  }

  clonar(): PiezaTorno { return new PiezaTorno(this.bruto, this); }
  /** Copia barata para guardar el estado en un paso. */
  instantanea(): PiezaTorno { return this.clonar(); }

  // ----------------------------------------------------------------- consultas

  /** Z del borde inferior de la rodaja i (i = nRodajas da la cara). */
  zBorde(i: number): number { return i >= this.nRodajas ? this.zMax : this.zMin + i * this.ancho; }

  /** Índice de la rodaja que contiene z (acotado al bruto). */
  indice(z: number): number {
    return Math.max(0, Math.min(this.nRodajas - 1, Math.floor((z - this.zMin) / this.ancho + 1e-6)));
  }

  /** Intervalos de radio con material en la rodaja i, de menor a mayor, como lista plana [r0, r1, r0, r1…]. */
  rodaja(i: number): readonly number[] { return this.rodajas[i] ?? []; }

  /** Intervalos [r0, r1] con material en la rodaja que contiene z (vacío fuera del bruto). */
  intervalosEn(z: number): IntervaloR[] {
    if (z < this.zMin - EPS_Z || z > this.zMax + EPS_Z) return [];
    const iv = this.rodajas[this.indice(z)]!;
    const salida: IntervaloR[] = [];
    for (let k = 0; k < iv.length; k += 2) salida.push([iv[k]!, iv[k + 1]!]);
    return salida;
  }

  /** Radio exterior del material en z (0 si no queda nada). */
  radioExteriorEn(z: number): number {
    const iv = this.intervalosEn(z);
    return iv.length > 0 ? iv[iv.length - 1]![1] : 0;
  }

  /**
   * Lazos cerrados (z, r) del material que queda, para pintar la sección en 2D. Rodajas
   * contiguas iguales se unen en bandas; los vértices colineales se quitan. Cada lazo va en
   * sentido antihorario con z a la derecha y r hacia arriba: el material queda a la IZQUIERDA
   * de cada arista (los huecos son lazos en sentido horario). Las aristas sobre el eje (r = 0)
   * forman parte del lazo. Con `tolerancia` > 0 se simplifica además con Douglas-Peucker.
   */
  contorno(tolerancia = 0): PuntoZR[][] {
    const lazos = this.lazos();
    return tolerancia > 0 ? lazos.map((l) => simplificarCerrado(l, tolerancia)).filter((l) => l.length >= 3) : lazos;
  }

  /**
   * Superficies para girar en 3D alrededor del eje Z: lista de polilíneas (z, r) de la frontera
   * del material, sin las aristas del eje (r = 0, que no generan superficie). Cada tramo
   * entre dos puntos es una superficie de revolución (cilindro, cono o corona plana según
   * cambien z y r), y el material queda a la IZQUIERDA del sentido de recorrido (z a la derecha,
   * r arriba), de modo que la normal exterior queda a la derecha. `cerrada` es true en las
   * polilíneas que dan la vuelta (taladros ciegos desde dentro, huecos internos): el último
   * punto enlaza con el primero. Simplificadas con tolerancia de una rodaja: una pieza normal
   * tiene unos cientos de vértices, a 64 sectores unas pocas decenas de miles como mucho.
   */
  revolucion(): PolilineaRevolucion[] {
    const salida: PolilineaRevolucion[] = [];
    for (const lazo of this.lazos()) {
      const n = lazo.length;
      const enEje = (k: number): boolean => lazo[k]!.r < EPS && lazo[(k + 1) % n]!.r < EPS;
      let ini = -1;
      for (let k = 0; k < n; k++) if (enEje(k)) { ini = (k + 1) % n; break; }
      if (ini < 0) {
        const s = simplificarCerrado(lazo, this.ancho);
        if (s.length >= 3) salida.push({ puntos: s, cerrada: true });
        continue;
      }
      // Cadenas entre aristas del eje: del vértice ini en adelante, hasta la próxima arista del eje.
      let k = ini;
      let cadena: PuntoZR[] = [];
      for (let paso = 0; paso < n; paso++) {
        cadena.push(lazo[k]!);
        if (enEje(k)) {
          if (cadena.length >= 2) salida.push({ puntos: simplificarAbierto(cadena, this.ancho), cerrada: false });
          cadena = [];
        }
        k = (k + 1) % n;
      }
      if (cadena.length >= 2) salida.push({ puntos: simplificarAbierto(cadena, this.ancho), cerrada: false });
    }
    return salida;
  }

  // ----------------------------------------------------------------- cortar

  /**
   * Quita el material que corta un tramo con la herramienta dada. Devuelve el dato que falta
   * si el tramo no puede quitar material por eso (y no quita nada), o null.
   */
  quitar(tramo: Segmento, herramienta?: Herramienta): MotivoFaltaMaterial | null {
    if (tramo.tipo === 'rapido') { this.ultimo = null; return null; }
    const antes = this.cambios;
    const falta = this.cortar(tramo, herramienta);
    if (this.cambios !== antes) this.version++;
    return falta;
  }

  private cortar(tramo: Segmento, herramienta: Herramienta | undefined): MotivoFaltaMaterial | null {
    const pts = radiosDe(puntosDelTramo(tramo, 'ZX', TOLERANCIA_ARCO, true));
    const a = pts[0]!, b = pts[pts.length - 1]!;
    let zlo = Infinity, zhi = -Infinity, rMax = 0;
    for (const p of pts) { zlo = Math.min(zlo, p.z); zhi = Math.max(zhi, p.z); rMax = Math.max(rMax, p.r); }
    const sobreEje = rMax <= TOLERANCIA_EJE;
    const hayZ = zhi - zlo > EPS_Z;
    const ciclo = tramo.deCiclo;
    const tipo = herramienta?.tipo ?? (ciclo !== undefined && CICLOS_RANURA.has(ciclo) ? 'ranurar' : undefined);
    const nTool = tramo.herramienta;

    const previo = this.ultimo;
    this.registrarUltimo(nTool, pts, zlo, zhi);

    if ((tramo.pasoRosca ?? 0) > 0 && hayZ && zhi - zlo >= Math.abs(b.r - a.r)) {
      this.roscar(pts, tramo.pasoRosca!, tipo);
      this.ultimo = null;
      return null;
    }
    const taladro = ciclo !== undefined && CICLOS_TALADRO.has(ciclo) && sobreEje && hayZ;
    if (tipo === 'broca' || taladro) {
      if (!hayZ) return null;
      if (!sobreEje) return 'fueraDeEje';
      const d = herramienta?.diametro;
      if (!(d !== undefined && d > 0)) return 'sinDiametro';
      this.quitarRango(zlo, zhi, (j) => this.restar(j, 0, d / 2));
      return null;
    }
    if (sobreEje && hayZ) return this.materialEnEje(zlo, zhi) ? 'brocaSinDescribir' : null; // en el aire no hay nada que avisar
    if (tipo === 'ranurar') {
      const ancho = herramienta?.ancho;
      if (!(ancho !== undefined && ancho > 0)) return 'sinAncho';
      this.ranurar(pts, ancho, ciclo);
      return null;
    }
    if (tipo === undefined) return this.tocaMaterial(pts) ? 'sinTipo' : null; // en el aire no hay nada que avisar
    this.punta(pts, tipo === 'interior', previo, nTool);
    return null;
  }

  /** ¿Pasa la punta por dentro del material en algún punto del recorrido? */
  private tocaMaterial(pts: PuntaZR[]): boolean {
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k]!, B = pts[k + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(B.z - A.z, B.r - A.r) / Math.max(this.ancho, 0.1)));
      for (let q = 0; q <= n; q++) {
        const z = A.z + ((B.z - A.z) * q) / n, rr = A.r + ((B.r - A.r) * q) / n;
        if (z <= this.zMin + EPS_Z || z >= this.zMax - EPS_Z) continue;
        const iv = this.rodajas[this.indice(z)]!;
        for (let i = 0; i < iv.length; i += 2) if (rr > iv[i]! + 1e-3 && rr < iv[i + 1]! - 1e-3) return true;
      }
    }
    return false;
  }

  /** Recuerda cómo acabó el tramo, para reconocer después un hombro. */
  private registrarUltimo(herramienta: number | null, pts: PuntaZR[], zlo: number, zhi: number): void {
    const a = pts[0]!, b = pts[pts.length - 1]!;
    const p = this.ultimo;
    const seguido = p !== null && p.herramienta === herramienta && Math.hypot(p.z - a.z, p.r - a.r) <= 0.01;
    const dentro = b.z < a.z - EPS_Z ? Math.max(0, Math.min(zhi, this.zMax) - Math.max(zlo, this.zMin)) : 0;
    this.ultimo = { herramienta, z: b.z, r: b.r, avance: (seguido ? p.avance : 0) + dentro };
  }

  /** ¿La herramienta llega a (z, r) siguiendo el perfil, con material de la pieza justo detrás (hacia +Z)? */
  private esHombro(previo: UltimoCorte | null, herramienta: number | null, z: number, r: number): boolean {
    if (!previo || previo.herramienta !== herramienta) return false;
    if (Math.hypot(previo.z - z, previo.r - r) > 0.01) return false;
    if (previo.avance < UMBRAL_HOMBRO) return false;
    const j = this.indice(z + this.ancho / 2);
    return this.radioExteriorRodaja(j) >= r - 0.05;
  }

  /** Torneado exterior o interior con la punta teórica. */
  private punta(pts: PuntaZR[], interior: boolean, previo: UltimoCorte | null, herramienta: number | null): void {
    let hombro: boolean | undefined;
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k]!, B = pts[k + 1]!;
      const zlo = Math.min(A.z, B.z), zhi = Math.max(A.z, B.z);
      let facing = !interior && B.r < A.r - EPS && B.z >= A.z - EPS_Z && A.r - B.r >= B.z - A.z - EPS;
      if (facing) {
        hombro ??= this.esHombro(previo, herramienta, pts[0]!.z, pts[0]!.r);
        if (hombro) facing = false;
      }
      if (zhi - zlo < EPS_Z) {
        const j = this.indice(zlo);
        if (interior) this.restar(j, 0, Math.max(A.r, B.r));
        else if (facing) this.quitarRango(zlo, zlo + LONGITUD_FILO, (i) => this.restar(i, Math.min(A.r, B.r), Infinity), true);
        else this.restar(j, Math.min(A.r, B.r), Infinity);
        continue;
      }
      const dz = B.z - A.z;
      const r = (z: number): number => A.r + ((z - A.z) / dz) * (B.r - A.r);
      this.quitarRango(zlo, zhi, (j, lo, hi) => {
        const r1 = r(lo), r2 = r(hi);
        if (interior) this.restar(j, 0, Math.max(r1, r2));
        else this.restar(j, Math.min(r1, r2), Infinity);
      });
      if (facing) this.quitarRango(zhi, zhi + LONGITUD_FILO, (j) => this.restar(j, B.r, Infinity));
    }
  }

  /** Ranurado y tronzado con plaquita de ancho `a` (esquina izquierda programada). */
  private ranurar(pts: PuntaZR[], a: number, ciclo: string | undefined): void {
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k]!, B = pts[k + 1]!;
      const zlo = Math.min(A.z, B.z), zhi = Math.max(A.z, B.z);
      const dz = zhi - zlo, dr = Math.abs(B.r - A.r);
      const rMin = Math.min(A.r, B.r);
      if (dr > dz) { // movimiento en X: la plaquita ocupa [z, z + a]
        const mitad = this.indice(zlo + a / 2);
        if (B.r > A.r && this.enHueco(mitad, A.r)) this.quitarRango(zlo, zhi + a, (j) => this.restar(j, A.r, B.r));
        else this.quitarRango(zlo, zhi + a, (j) => this.restar(j, rMin, Infinity));
        continue;
      }
      if (this.esAxial(A, a, ciclo)) {
        const lo = Math.max(0, A.r - a);
        this.quitarRango(zlo, zhi, (j) => this.restar(j, lo, A.r));
        continue;
      }
      // Cilindrado con el ancho de la plaquita: los puntos barridos por la esquina van de zlo a zhi.
      const r = (z: number): number => (dz < EPS_Z ? A.r : A.r + ((Math.min(Math.max(z, zlo), zhi) - A.z) / (B.z - A.z)) * (B.r - A.r));
      this.quitarRango(zlo, zhi + a, (j) => {
        const za = this.zBorde(j), zb = this.zBorde(j + 1);
        this.restar(j, Math.min(r(za - a), r(zb)), Infinity);
      });
    }
  }

  /** ¿Es un tramo en Z que entra en la cara con la ranura frontal? Ver la cabecera. */
  private esAxial(inicio: PuntaZR, a: number, ciclo: string | undefined): boolean {
    if (ciclo === 'G74' && inicio.r > TOLERANCIA_EJE) return true;
    const iv = this.rodajas[this.indice(Math.min(inicio.z, this.zMax - EPS_Z))]!;
    const lo = Math.max(0, inicio.r - a), hi = inicio.r;
    let solape = 0, encima = false, debajo = lo <= EPS;
    for (let k = 0; k < iv.length; k += 2) {
      solape += Math.max(0, Math.min(iv[k + 1]!, hi) - Math.max(iv[k]!, lo));
      if (iv[k + 1]! > hi + 1e-3) encima = true;
      if (iv[k]! < lo - 1e-3) debajo = true;
    }
    // Empezar por encima de la cara es empezar fuera del material.
    return (solape <= 1e-6 || inicio.z >= this.zMax - EPS_Z) && encima && debajo;
  }

  /** ¿r está en un hueco con material por encima (o justo en su borde inferior)? */
  private enHueco(j: number, r: number): boolean {
    const iv = this.rodajas[j]!;
    let encima = false;
    for (let k = 0; k < iv.length; k += 2) {
      if (iv[k]! < r - 1e-6 && iv[k + 1]! > r + 1e-6) return false;
      if (iv[k]! >= r - 1e-6) encima = true;
    }
    return encima;
  }

  /** Rosca en anillos sobre la retícula de múltiplos del paso. */
  private roscar(pts: PuntaZR[], paso: number, tipo: string | undefined): void {
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k]!, B = pts[k + 1]!;
      const dz = B.z - A.z;
      if (Math.abs(dz) < EPS_Z) continue;
      const zlo = Math.min(A.z, B.z), zhi = Math.max(A.z, B.z);
      for (let m = Math.ceil(zlo / paso - 1e-6); m <= Math.floor(zhi / paso + 1e-6); m++) {
        const zk = m * paso;
        const rt = A.r + ((zk - A.z) / dz) * (B.r - A.r);
        const interior = tipo === 'interior' ? true : tipo === 'exterior' ? false : this.superficieInterior(zk, rt);
        this.anillo(zk, rt, interior);
      }
    }
  }

  /** ¿La superficie del material más cercana a la punta tiene el material por encima (rosca interior)? */
  private superficieInterior(z: number, r: number): boolean {
    const iv = this.rodajas[this.indice(z)]!;
    let mejor = Infinity, interior = false;
    for (let k = 0; k < iv.length; k += 2) {
      const lo = iv[k]!, hi = iv[k + 1]!;
      if (lo > EPS && Math.abs(r - lo) < mejor) { mejor = Math.abs(r - lo); interior = true; }
      if (Math.abs(r - hi) <= mejor) { mejor = Math.abs(r - hi); interior = false; }
    }
    return interior;
  }

  /** Un surco en V de 60° con la punta en (zk, rt). */
  private anillo(zk: number, rt: number, interior: boolean): void {
    const alcance = (interior ? rt : this.radio - rt) / COT30;
    if (alcance <= 0) return;
    this.quitarRango(zk - alcance, zk + alcance, (j) => {
      const za = this.zBorde(j), zb = this.zBorde(j + 1);
      const d = zk >= za && zk <= zb ? 0 : Math.min(Math.abs(zk - za), Math.abs(zk - zb));
      if (interior) {
        const rc = rt - COT30 * d;
        if (rc > 0) this.restar(j, 0, rc);
      } else {
        this.restar(j, rt + COT30 * d, Infinity);
      }
    });
  }

  // ----------------------------------------------------------------- primitivas

  /** ¿Queda material sobre el eje en alguna rodaja de [zlo, zhi]? */
  private materialEnEje(zlo: number, zhi: number): boolean {
    let hay = false;
    this.quitarRango(zlo, zhi, (j) => {
      const iv = this.rodajas[j]!;
      if (iv.length > 0 && iv[0]! <= EPS && iv[1]! > 1e-3) hay = true;
    });
    return hay;
  }

  /** Radio exterior de una rodaja. */
  private radioExteriorRodaja(j: number): number {
    const iv = this.rodajas[j]!;
    return iv.length > 0 ? iv[iv.length - 1]! : 0;
  }

  /**
   * Llama a `f(j, lo, hi)` para cada rodaja que se solapa con [zlo, zhi] (lo y hi: el tramo de
   * Z que comparten). Con `desdeContenedora`, la primera es la que contiene a zlo aunque solo la
   * toque: sirve para los tramos de Z constante.
   */
  private quitarRango(zlo: number, zhi: number, f: (j: number, lo: number, hi: number) => void, desdeContenedora = false): void {
    const j0 = Math.max(0, Math.floor((zlo - this.zMin) / this.ancho + 1e-6));
    const j1 = Math.min(this.nRodajas - 1, Math.ceil((zhi - this.zMin) / this.ancho - 1e-6) - 1);
    for (let j = j0; j <= j1; j++) {
      const lo = Math.max(this.zBorde(j), zlo), hi = Math.min(this.zBorde(j + 1), zhi);
      if (hi - lo <= EPS && !desdeContenedora) continue;
      f(j, lo, hi);
    }
  }

  /** Resta [a, b] (b puede ser Infinity) de la rodaja j. Devuelve si cambió algo. */
  private restar(j: number, a: number, b: number): boolean {
    if (j < 0 || j >= this.nRodajas) return false;
    const iv = this.rodajas[j]!;
    let toca = false;
    for (let k = 0; k < iv.length; k += 2) {
      if (iv[k]! < b - EPS && iv[k + 1]! > a + EPS) { toca = true; break; }
    }
    if (!toca) return false;
    const nuevo: number[] = [];
    for (let k = 0; k < iv.length; k += 2) {
      const lo = iv[k]!, hi = iv[k + 1]!;
      if (hi <= a + EPS || lo >= b - EPS) { nuevo.push(lo, hi); continue; }
      if (a - lo > EPS) nuevo.push(lo, a);
      if (hi - b > EPS) nuevo.push(b, hi);
    }
    this.rodajas[j] = nuevo;
    this.cambios++;
    return true;
  }

  // ----------------------------------------------------------------- contorno

  private lazos(): PuntoZR[][] {
    // Bandas de rodajas contiguas iguales.
    const bandas: { z0: number; z1: number; iv: Rodaja }[] = [];
    for (let i = 0; i < this.nRodajas; i++) {
      const iv = this.rodajas[i]!;
      const ult = bandas[bandas.length - 1];
      if (ult && iguales(ult.iv, iv)) ult.z1 = this.zBorde(i + 1);
      else bandas.push({ z0: this.zBorde(i), z1: this.zBorde(i + 1), iv });
    }
    // Aristas con el material a la izquierda: [z0, r0, z1, r1].
    const aristas: number[][] = [];
    const sinCubrir = (lo: number, hi: number, vecino: Rodaja | undefined): [number, number][] => {
      let piezas: [number, number][] = [[lo, hi]];
      if (!vecino) return piezas;
      for (let k = 0; k < vecino.length; k += 2) {
        const vlo = vecino[k]!, vhi = vecino[k + 1]!;
        const sig: [number, number][] = [];
        for (const [p, q] of piezas) {
          if (vhi <= p || vlo >= q) { sig.push([p, q]); continue; }
          if (vlo > p) sig.push([p, vlo]);
          if (vhi < q) sig.push([vhi, q]);
        }
        piezas = sig;
      }
      return piezas;
    };
    bandas.forEach((bd, b) => {
      for (let k = 0; k < bd.iv.length; k += 2) {
        const lo = bd.iv[k]!, hi = bd.iv[k + 1]!;
        aristas.push([bd.z0, lo, bd.z1, lo]);
        aristas.push([bd.z1, hi, bd.z0, hi]);
        for (const [p, q] of sinCubrir(lo, hi, bandas[b - 1]?.iv)) aristas.push([bd.z0, q, bd.z0, p]);
        for (const [p, q] of sinCubrir(lo, hi, bandas[b + 1]?.iv)) aristas.push([bd.z1, p, bd.z1, q]);
      }
    });
    // Se encadenan en lazos.
    const salen = new Map<string, number[]>();
    aristas.forEach((e, k) => {
      const clave = `${e[0]},${e[1]}`;
      const l = salen.get(clave);
      if (l) l.push(k); else salen.set(clave, [k]);
    });
    const usada = new Uint8Array(aristas.length);
    const lazos: PuntoZR[][] = [];
    for (let k0 = 0; k0 < aristas.length; k0++) {
      if (usada[k0]) continue;
      const lazo: PuntoZR[] = [];
      let k = k0;
      const inicio = `${aristas[k0]![0]},${aristas[k0]![1]}`;
      for (;;) {
        usada[k] = 1;
        const e = aristas[k]!;
        lazo.push({ z: e[0]!, r: e[1]! });
        const fin = `${e[2]},${e[3]}`;
        if (fin === inicio) break;
        const sig = (salen.get(fin) ?? []).find((c) => !usada[c]);
        if (sig === undefined) break;
        k = sig;
      }
      const limpio = quitarColineales(lazo);
      if (limpio.length >= 3) lazos.push(limpio);
    }
    return lazos;
  }
}

/** Polilínea del material para girar (ver `PiezaTorno.revolucion`). */
export interface PolilineaRevolucion { puntos: PuntoZR[]; cerrada: boolean }

/** Puntos (z, |x|) de una polilínea con X con signo: si cruza el eje se añade el punto de cruce (r = 0). */
function radiosDe(puntos: { x: number; z: number }[]): PuntaZR[] {
  const salida: PuntaZR[] = [];
  puntos.forEach((p, k) => {
    const previo = puntos[k - 1];
    if (previo && previo.x * p.x < 0) salida.push({ z: previo.z + ((p.z - previo.z) * -previo.x) / (p.x - previo.x), r: 0 });
    salida.push({ z: p.z, r: Math.abs(p.x) });
  });
  return salida;
}

function iguales(a: Rodaja, b: Rodaja): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
  return true;
}

/** Quita los vértices en medio de dos aristas alineadas. */
function quitarColineales(p: PuntoZR[]): PuntoZR[] {
  let actual = p;
  for (let cambio = true; cambio && actual.length >= 3;) {
    cambio = false;
    const sig: PuntoZR[] = [];
    const n = actual.length;
    for (let k = 0; k < n; k++) {
      const a = actual[(k + n - 1) % n]!, b = actual[k]!, c = actual[(k + 1) % n]!;
      const cruz = (b.z - a.z) * (c.r - b.r) - (b.r - a.r) * (c.z - b.z);
      const punto = (b.z - a.z) * (c.z - b.z) + (b.r - a.r) * (c.r - b.r);
      if (Math.abs(cruz) < 1e-12 && punto > 0) cambio = true; else sig.push(b);
    }
    actual = sig;
  }
  return actual;
}

function distanciaASegmento(p: PuntoZR, a: PuntoZR, b: PuntoZR): number {
  const dz = b.z - a.z, dr = b.r - a.r;
  const l2 = dz * dz + dr * dr;
  const t = l2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((p.z - a.z) * dz + (p.r - a.r) * dr) / l2));
  return Math.hypot(p.z - (a.z + t * dz), p.r - (a.r + t * dr));
}

/** Douglas-Peucker de una polilínea abierta (conserva los extremos). */
function simplificarAbierto(p: PuntoZR[], tol: number): PuntoZR[] {
  if (p.length <= 2) return p;
  const mantener = new Uint8Array(p.length);
  mantener[0] = 1; mantener[p.length - 1] = 1;
  const pila: [number, number][] = [[0, p.length - 1]];
  while (pila.length > 0) {
    const [i, j] = pila.pop()!;
    let mejor = -1, d = tol;
    for (let k = i + 1; k < j; k++) {
      const dk = distanciaASegmento(p[k]!, p[i]!, p[j]!);
      if (dk > d) { d = dk; mejor = k; }
    }
    if (mejor >= 0) { mantener[mejor] = 1; pila.push([i, mejor], [mejor, j]); }
  }
  return p.filter((_, k) => mantener[k]);
}

/** Douglas-Peucker de un lazo cerrado: se parte por el vértice 0 y el más lejano. */
function simplificarCerrado(p: PuntoZR[], tol: number): PuntoZR[] {
  if (p.length <= 4) return p;
  let lejos = 1, dMax = -1;
  for (let k = 1; k < p.length; k++) {
    const d = Math.hypot(p[k]!.z - p[0]!.z, p[k]!.r - p[0]!.r);
    if (d > dMax) { dMax = d; lejos = k; }
  }
  const a = simplificarAbierto(p.slice(0, lejos + 1), tol);
  const b = simplificarAbierto([...p.slice(lejos), p[0]!], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}
