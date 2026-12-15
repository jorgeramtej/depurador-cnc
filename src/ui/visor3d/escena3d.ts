/**
 * Geometría de la vista 3D, a partir de la escena del visor 2D: de revolución en el torno y real en
 * la fresa. Pura: sin DOM ni three.js (este módulo va en el paquete principal y se prueba sin WebGL).
 *
 * Fresa: la X de la máquina va al eje X de three.js, la Z (hacia arriba) al Y y la Y de la máquina al
 * Z cambiado de signo (la Y se aleja del que mira, como en la planta). El bruto es una caja.
 *
 * Coordenadas de three.js: la Z de la máquina va a lo largo del eje de giro (eje X de three.js, Z
 * positiva a la derecha, como en el plano) y la X de la máquina (en RADIO) hacia arriba (eje Y de
 * three.js). El plano XZ de la trayectoria se puede girar alrededor del eje de giro: con un ángulo
 * θ, el punto (Z, X) va a (Z, X·cos θ, X·sin θ).
 */
import type { Posicion } from '../../nucleo/estado-modal';
import { cajaPieza, conMarcaPendiente, type Escena, type TramoEscena } from '../visor2d/escena';

export type Punto3 = [number, number, number];

export interface Linea3d {
  puntos: Punto3[];
  color: string;
  trazo: TramoEscena['trazo'];
  indicePaso: number;
  indiceBloque: number;
  pendiente: boolean;
  herramienta: number | null;
}

export interface Geometria3d {
  /** Torno: sólido de revolución; fresa: trayectoria 3D real y bruto en caja. */
  modo: 'revolucion' | 'fresa';
  /** Fresa: bruto como caja, en coordenadas de three.js (ver `tresDesdeMaquina`). */
  caja?: { min: Punto3; max: Punto3 };
  /** Bruto cilíndrico: de zCara a zCara − longitud, con radio = diámetro / 2. */
  bruto?: { radio: number; zCara: number; longitud: number };
  /** Zona de las garras del plato: de zDesde a zHasta (= zAmarre), por fuera del bruto. */
  amarre?: { zDesde: number; zHasta: number; radio: number };
  /** Tramo del eje de giro que se dibuja (Z de la máquina). */
  eje: { zMin: number; zMax: number };
  lineas: Linea3d[];
}

/** Parte del tramo que se dibuja cuando sale de una posición desconocida: solo el final, que llega al punto conocido. */
const FRACCION_DESDE_DESCONOCIDO = 0.25;
const RAD = Math.PI / 180;

/** Punto (Z, X en radio) del plano de la trayectoria en three.js, con el plano girado `angulo` grados. */
export function aTres(h: number, v: number, angulo = 0): Punto3 {
  const a = angulo * RAD;
  // cos(360°) no es exactamente 1 en coma flotante: se normaliza el ángulo.
  const n = ((angulo % 360) + 360) % 360;
  if (n === 0) return [h, v, 0];
  return [h, v * Math.cos(a), v * Math.sin(a)];
}

/** Posición de la máquina (X, Y, Z en mm) en coordenadas de three.js: X, Z hacia arriba y −Y. */
export function tresDesdeMaquina(p: Posicion): Punto3 {
  return [p.x, p.z, p.y === 0 ? 0 : -p.y];
}

/** Geometría 3D de la escena con el plano XZ girado `angulo` grados (0 = el plano de la vista 2D); en la fresa no hay giro. */
export function geometria3d(escena: Escena, angulo = 0): Geometria3d {
  if (escena.plano !== 'ZX') return geometriaFresa(escena);
  const lineas: Linea3d[] = [];
  for (const t of escena.tramos) {
    let pts = t.puntos;
    if (t.desdeDesconocido && pts.length >= 2) {
      // Como en la 2D: del punto de partida (un convenio) no se dibuja nada; solo el trozo que llega.
      const b = pts[pts.length - 1]!;
      const a = pts[pts.length - 2]!;
      const f = FRACCION_DESDE_DESCONOCIDO;
      pts = [{ h: b.h + (a.h - b.h) * f, v: b.v + (a.v - b.v) * f }, b];
    }
    lineas.push({
      puntos: pts.map((p) => aTres(p.h, p.v, angulo)),
      color: t.color,
      trazo: t.trazo,
      indicePaso: t.indicePaso,
      indiceBloque: t.indiceBloque,
      pendiente: t.pendiente,
      herramienta: t.herramienta,
    });
  }
  const c = escena.caja;
  const margen = Math.max(c.maxH - c.minH, 1) * 0.08;
  const g: Geometria3d = { modo: 'revolucion', eje: { zMin: c.minH - margen, zMax: c.maxH + margen }, lineas };
  if (escena.bruto) {
    const b = escena.bruto;
    g.bruto = { radio: b.radio, zCara: b.maxH, longitud: b.maxH - b.minH };
  }
  if (escena.amarre) g.amarre = { zDesde: escena.amarre.minH, zHasta: escena.amarre.maxH, radio: escena.amarre.maxV };
  return g;
}

function geometriaFresa(escena: Escena): Geometria3d {
  const lineas: Linea3d[] = [];
  for (const t of escena.tramos) {
    let pts = (t.puntos3d ?? []).map(tresDesdeMaquina);
    if (t.desdeDesconocido && pts.length >= 2) {
      const b = pts[pts.length - 1]!;
      const a = pts[pts.length - 2]!;
      const f = FRACCION_DESDE_DESCONOCIDO;
      pts = [[b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f, b[2] + (a[2] - b[2]) * f], b];
    }
    lineas.push({
      puntos: pts, color: t.color, trazo: t.trazo, indicePaso: t.indicePaso, indiceBloque: t.indiceBloque,
      pendiente: t.pendiente, herramienta: t.herramienta,
    });
  }
  const c = escena.caja;
  const g: Geometria3d = { modo: 'fresa', eje: { zMin: c.minH, zMax: c.maxH }, lineas };
  if (escena.brutoPrisma) {
    const a = tresDesdeMaquina(escena.brutoPrisma.min);
    const b = tresDesdeMaquina(escena.brutoPrisma.max);
    g.caja = { min: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])] };
  }
  return g;
}

/** Líneas de un mismo color y trazo, unidas en un búfer de segmentos (dos vértices por segmento). */
export interface GrupoLineas {
  clave: string;
  color: string;
  trazo: TramoEscena['trazo'];
  /** x, y, z de los dos extremos de cada segmento, en orden de ejecución. */
  posiciones: Float32Array;
  /** Paso de cada segmento (no decreciente). */
  pasos: Int32Array;
  segmentos: number;
}

/**
 * Une las líneas en pocos búferes, uno por color y trazo: con 20 000 tramos se dibujan unos pocos
 * objetos y no uno por tramo. Dentro de cada grupo los segmentos siguen el orden de ejecución, así
 * que lo ejecutado hasta un paso es un prefijo (`segmentosHasta`).
 */
export function agruparPorEstilo(lineas: readonly Linea3d[]): GrupoLineas[] {
  const cuenta = new Map<string, { color: string; trazo: Linea3d['trazo']; n: number }>();
  for (const l of lineas) {
    const clave = `${l.trazo}|${l.color}`;
    const c = cuenta.get(clave) ?? { color: l.color, trazo: l.trazo, n: 0 };
    c.n += Math.max(0, l.puntos.length - 1);
    cuenta.set(clave, c);
  }
  const grupos = new Map<string, GrupoLineas & { i: number }>();
  for (const [clave, c] of cuenta) {
    grupos.set(clave, { clave, color: c.color, trazo: c.trazo, posiciones: new Float32Array(c.n * 6), pasos: new Int32Array(c.n), segmentos: c.n, i: 0 });
  }
  for (const l of lineas) {
    const g = grupos.get(`${l.trazo}|${l.color}`)!;
    for (let k = 1; k < l.puntos.length; k++) {
      const a = l.puntos[k - 1]!;
      const b = l.puntos[k]!;
      const o = g.i * 6;
      g.posiciones[o] = a[0]; g.posiciones[o + 1] = a[1]; g.posiciones[o + 2] = a[2];
      g.posiciones[o + 3] = b[0]; g.posiciones[o + 4] = b[1]; g.posiciones[o + 5] = b[2];
      g.pasos[g.i] = l.indicePaso;
      g.i++;
    }
  }
  return [...grupos.values()].filter((g) => g.segmentos > 0).map(({ i: _i, ...g }) => g);
}

/** Segmentos del grupo ejecutados hasta el paso `paso` incluido (null = programa completo: todos). */
export function segmentosHasta(g: GrupoLineas, paso: number | null): number {
  if (paso === null) return g.segmentos;
  let lo = 0;
  let hi = g.segmentos;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (g.pasos[m]! <= paso) lo = m + 1; else hi = m;
  }
  return lo;
}

/**
 * Líneas resaltadas, como en la 2D: con un paso de la ejecución bloque a bloque, las de ESE paso (el
 * cuerpo de una subrutina se ejecuta varias veces); si no, las de los bloques elegidos.
 */
export function lineasResaltadas(g: Geometria3d, bloques: ReadonlySet<number>, paso: number | null): Linea3d[] {
  if (paso !== null) return g.lineas.filter((l) => l.indicePaso === paso);
  if (bloques.size === 0) return [];
  return g.lineas.filter((l) => bloques.has(l.indiceBloque));
}

/** Punto medio (por longitud) de las líneas pendientes de validar que llevan la marca «?» (ver `conMarcaPendiente`). */
export function marcasPendientes(g: Geometria3d): Punto3[] {
  const salida: Punto3[] = [];
  for (const l of conMarcaPendiente(g.lineas.filter((x) => x.puntos.length >= 2))) {
    let total = 0;
    for (let k = 1; k < l.puntos.length; k++) total += distancia(l.puntos[k - 1]!, l.puntos[k]!);
    let resto = total / 2;
    for (let k = 1; k < l.puntos.length; k++) {
      const a = l.puntos[k - 1]!;
      const b = l.puntos[k]!;
      const d = distancia(a, b);
      if (d >= resto || k === l.puntos.length - 1) {
        const f = d > 0 ? Math.min(1, resto / d) : 0;
        salida.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
        break;
      }
      resto -= d;
    }
  }
  return salida;
}

const distancia = (a: Punto3, b: Punto3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export interface Encuadre3d { centro: Punto3; radio: number; zMin: number; zMax: number; radioPieza: number; contorno?: Punto3[] }

/** Fresa: el bruto y los avances (no los rápidos ni lo incierto) con un 10 % de margen, como una caja. */
function encuadreFresa(escena: Escena): Encuadre3d {
  const min: Punto3 = [Infinity, Infinity, Infinity];
  const max: Punto3 = [-Infinity, -Infinity, -Infinity];
  const ampliar3 = (p: Punto3) => { for (let i = 0; i < 3; i++) { if (!Number.isFinite(p[i]!)) return; } for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i]!, p[i]!); max[i] = Math.max(max[i]!, p[i]!); } };
  let avances = 0;
  for (const t of escena.tramos) {
    if (t.tipo === 'rapido' || t.trazo === 'incierto') continue;
    avances++;
    for (const p of t.puntos3d ?? []) ampliar3(tresDesdeMaquina(p));
  }
  if (avances === 0) for (const t of escena.tramos) if (t.trazo !== 'incierto') for (const p of t.puntos3d ?? []) ampliar3(tresDesdeMaquina(p));
  const g = geometriaFresa(escena);
  if (g.caja) { ampliar3(g.caja.min); ampliar3(g.caja.max); }
  if (!(min[0]! <= max[0]!)) { min[0] = -10; max[0] = 100; min[1] = -20; max[1] = 20; min[2] = -100; max[2] = 10; }
  for (let i = 0; i < 3; i++) { const m = Math.max(max[i]! - min[i]!, 1) * MARGEN_ENCUADRE; min[i] = min[i]! - m; max[i] = max[i]! + m; }
  const contorno: Punto3[] = [];
  for (const x of [min[0]!, max[0]!]) for (const y of [min[1]!, max[1]!]) for (const z of [min[2]!, max[2]!]) contorno.push([x, y, z]);
  const centro: Punto3 = [(min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, (min[2]! + max[2]!) / 2];
  const radio = Math.max(1, Math.hypot(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!) / 2);
  return { centro, radio, zMin: min[0]!, zMax: max[0]!, radioPieza: radio, contorno };
}

const MARGEN_ENCUADRE = 0.1;

/**
 * Lo que encuadra «Encajar»: lo mismo que «Encajar pieza» de la 2D (el bruto y los avances), como
 * sólido de revolución. Devuelve una esfera sobre el eje de giro que lo contiene gire como gire el
 * plano; el radio es de al menos 1 mm (geometría degenerada: un punto, una escena vacía).
 */
export function encuadre3d(escena: Escena): Encuadre3d {
  if (escena.plano !== 'ZX') return encuadreFresa(escena);
  const c = cajaPieza(escena);
  const ok = [c.minH, c.maxH, c.minV, c.maxV].every(Number.isFinite);
  const zMin = ok ? c.minH : -60;
  const zMax = ok ? c.maxH : 10;
  const r = Math.max(0.5, ok ? Math.max(Math.abs(c.minV), Math.abs(c.maxV)) : 40);
  const radio = Math.max(1, Math.hypot((zMax - zMin) / 2, r));
  return { centro: [(zMin + zMax) / 2, 0, 0], radio, zMin, zMax, radioPieza: r };
}

/**
 * Puntos del contorno del sólido de revolución que encaja «Encajar» (los dos círculos extremos): al
 * proyectarlos en la vista se obtiene el encuadre justo, sea cual sea la dirección de la cámara.
 */
export function contornoEncuadre(e: { zMin: number; zMax: number; radioPieza: number; contorno?: Punto3[] }, n = 32): Punto3[] {
  if (e.contorno) return e.contorno;
  const salida: Punto3[] = [];
  for (const z of [e.zMin, e.zMax]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      salida.push([z, e.radioPieza * Math.cos(a), e.radioPieza * Math.sin(a)]);
    }
  }
  return salida;
}
