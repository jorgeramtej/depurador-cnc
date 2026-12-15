import type { Posicion } from '../nucleo/estado-modal';
import type { Traza } from '../nucleo/interprete';
import type { Segmento } from '../nucleo/trayectoria';
import type { Herramienta } from '../validador/regla';

/*
 * Compensación de radio (G41 y G42) de la fresa. La traza lleva la trayectoria PROGRAMADA (el
 * perfil de la pieza); el material lo quita el CENTRO de la fresa, un radio a un lado. Este módulo
 * convierte los pasos de la traza en los tramos del centro, sin tocar la traza:
 *
 * - Un grupo es una serie de pasos con la compensación activa (mismo lado, plano y herramienta).
 *   El paso en que se activa (G41/G42) es la ENTRADA: su último tramo va al punto compensado
 *   del primer tramo del perfil. El paso con G40 es la SALIDA: su primer tramo parte del punto
 *   compensado del último. Los tramos con `deCiclo` ya van por el centro y no se compensan.
 * - Centro = perfil desplazado un radio a la izquierda (G41) o a la derecha (G42) del avance, en
 *   el plano activo; la cota del eje normal al plano no cambia. Un tramo solo en el eje normal
 *   usa la normal del tramo siguiente en el plano (o la del anterior).
 * - Esquinas convexas: arco alrededor del vértice. Cóncavas: se recorta en la intersección de los
 *   dos desplazados. Arco interior de radio menor que la fresa: no cabe; no se quita y se anota.
 * - Para decidir la dirección en un vértice se mira el tramo siguiente (el CNC también lo lee por
 *   adelantado); el resultado de cada paso es fijo, no depende de cómo se llegó a él.
 */

export interface PlanCompensado {
  /** Tramos del centro de la fresa por paso (la misma lista de la traza si el paso no se compensa). */
  pasos: Segmento[][];
  /** Por paso: arcos interiores que no caben, con la herramienta y el bloque. */
  noCabe: ({ herramienta: number | null; indiceBloque: number }[] | undefined)[];
}

type Plano = 'XY' | 'ZX' | 'YZ';
const EJES: Record<Plano, readonly ['x' | 'y' | 'z', 'x' | 'y' | 'z', 'x' | 'y' | 'z']> = {
  XY: ['x', 'y', 'z'], ZX: ['z', 'x', 'y'], YZ: ['y', 'z', 'x'],
};

/** Punto en el plano (a, b) con la cota n del eje normal. */
interface Pt { a: number; b: number; n: number }

const TOL_ARCO = 0.02;
const EPS = 1e-9;
const DOS_PI = 2 * Math.PI;
const mod2pi = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;

type Item =
  | { tipo: 'paso'; paso: number; seg: Segmento }
  | { tipo: 'z'; paso: number; seg: Segmento; p0: Pt; p1: Pt }
  | { tipo: 'plano'; paso: number; seg: Segmento; e: Elem };

interface Elem {
  trabajo: boolean;
  p0: Pt; p1: Pt;
  arco?: { ca: number; cb: number; R0: number; R1: number; ccw: boolean; t0: number; barrido: number };
  /** Centro de la fresa por este tramo (null si no cabe). */
  poly: Pt[] | null;
  /** Arco de esquina convexa que lo precede. */
  esquina: Pt[];
}

interface Grupo {
  lado: 1 | -1; // 1 izquierda (G41), −1 derecha (G42)
  plano: Plano;
  herramienta: number | null;
  entrada: number;
  items: Item[];
  salida: number | null;
  invalido: boolean;
}

export function compensarTraza(traza: Traza, herramientas: ReadonlyMap<number, Herramienta>): PlanCompensado {
  const n = traza.pasos.length;
  const pasos: Segmento[][] = traza.pasos.map((p) => p.segmentos);
  const noCabe: PlanCompensado['noCabe'] = new Array(n).fill(undefined);
  let g: Grupo | null = null;
  const cerrar = (salida: number | null): void => {
    if (g) { g.salida = salida; aplicarGrupo(g, traza, herramientas, pasos, noCabe); }
    g = null;
  };
  for (let i = 0; i < n; i++) {
    const paso = traza.pasos[i]!;
    const a = paso.antes?.compRadio ?? 'ninguna', d = paso.despues?.compRadio ?? 'ninguna';
    if (paso.segmentos.every((s) => s.deCiclo !== undefined)) continue;
    if (a === 'ninguna' && d === 'ninguna') {
      // G40 solo en su bloque: la salida es el primer paso que se mueve después en el plano; si antes sube, sube donde está.
      if (g) {
        const items = itemsDe(i, paso.segmentos, g);
        if (items.every((it) => it.tipo !== 'plano')) g.items.push(...items); else cerrar(i);
      }
      continue;
    }
    if (d === 'ninguna') { cerrar(i); continue; } // paso de salida (G40)
    const lado: 1 | -1 = d === 'izquierda' ? 1 : -1;
    const plano = paso.despues?.plano ?? 'XY';
    const herr = paso.segmentos.find((s) => s.deCiclo === undefined)!.herramienta;
    if (g && (g.lado !== lado || g.plano !== plano || g.herramienta !== herr)) cerrar(null);
    if (!g) { g = { lado, plano, herramienta: herr, entrada: i, items: [], salida: null, invalido: false }; continue; }
    g.items.push(...itemsDe(i, paso.segmentos, g));
  }
  cerrar(null);
  return { pasos, noCabe };
}

function itemsDe(paso: number, segs: Segmento[], g: Grupo): Item[] {
  const ax = EJES[g.plano];
  const salida: Item[] = [];
  for (const s of segs) {
    if (s.deCiclo !== undefined) { salida.push({ tipo: 'paso', paso, seg: s }); continue; }
    if (s.posicionIncierta) g.invalido = true;
    const p0 = aPunto(s.desde, ax), p1 = aPunto(s.hasta, ax);
    const arcoPlano = s.tipo === 'arco' && s.centro !== undefined && s.sentido !== undefined && (s.plano ?? g.plano) === g.plano;
    if (!arcoPlano && Math.hypot(p1.a - p0.a, p1.b - p0.b) < EPS) { salida.push({ tipo: 'z', paso, seg: s, p0, p1 }); continue; }
    const e: Elem = { trabajo: s.tipo !== 'rapido', p0, p1, poly: null, esquina: [] };
    if (arcoPlano) {
      const c = aPunto(s.centro!, ax);
      const ccw = s.sentido === 'antihorario';
      const t0 = Math.atan2(p0.b - c.b, p0.a - c.a), t1 = Math.atan2(p1.b - c.b, p1.a - c.a);
      let barrido = ccw ? mod2pi(t1 - t0) : mod2pi(t0 - t1);
      if (barrido < 1e-9) barrido = DOS_PI;
      e.arco = { ca: c.a, cb: c.b, R0: Math.hypot(p0.a - c.a, p0.b - c.b), R1: Math.hypot(p1.a - c.a, p1.b - c.b), ccw, t0, barrido };
    }
    salida.push({ tipo: 'plano', paso, seg: s, e });
  }
  return salida;
}

const aPunto = (p: Posicion, ax: readonly ['x' | 'y' | 'z', 'x' | 'y' | 'z', 'x' | 'y' | 'z']): Pt => ({ a: p[ax[0]], b: p[ax[1]], n: p[ax[2]] });
function aPosicion(p: Pt, ax: readonly ['x' | 'y' | 'z', 'x' | 'y' | 'z', 'x' | 'y' | 'z']): Posicion {
  const r = { x: 0, y: 0, z: 0 };
  r[ax[0]] = p.a; r[ax[1]] = p.b; r[ax[2]] = p.n;
  return r;
}

/** Tangente unitaria (a, b) al principio o al final del tramo. */
function tangente(e: Elem, final: boolean): { a: number; b: number } {
  if (e.arco) {
    const ang = e.arco.t0 + (e.arco.ccw ? 1 : -1) * (final ? e.arco.barrido : 0);
    return e.arco.ccw ? { a: -Math.sin(ang), b: Math.cos(ang) } : { a: Math.sin(ang), b: -Math.cos(ang) };
  }
  const da = e.p1.a - e.p0.a, db = e.p1.b - e.p0.b, l = Math.hypot(da, db);
  return { a: da / l, b: db / l };
}

/** Polilínea del centro de la fresa para un tramo (null si el arco interior no cabe). */
function desplazar(e: Elem, lado: 1 | -1, r: number): Pt[] | null {
  if (!e.arco) {
    const t = tangente(e, false);
    const na = -t.b * lado * r, nb = t.a * lado * r;
    return [{ a: e.p0.a + na, b: e.p0.b + nb, n: e.p0.n }, { a: e.p1.a + na, b: e.p1.b + nb, n: e.p1.n }];
  }
  const { ca, cb, R0, R1, ccw, t0, barrido } = e.arco;
  const dir = ccw ? 1 : -1;
  const d = -lado * dir * r; // radio del centro = R + d
  const Ra = R0 + d, Rb = R1 + d;
  if (Math.min(Ra, Rb) < -1e-6) return null;
  const Rm = Math.max(Math.max(Ra, Rb), 1e-9);
  const paso = Rm > TOL_ARCO ? 2 * Math.acos(1 - TOL_ARCO / Rm) : Math.PI / 2;
  const nc = Math.min(2000, Math.max(barrido > Math.PI ? 2 : 1, Math.ceil(barrido / paso)));
  const pts: Pt[] = [];
  for (let k = 0; k <= nc; k++) {
    const f = k / nc, ang = t0 + dir * barrido * f, R = Math.max(0, Ra + (Rb - Ra) * f);
    pts.push({ a: ca + R * Math.cos(ang), b: cb + R * Math.sin(ang), n: e.p0.n + (e.p1.n - e.p0.n) * f });
  }
  return pts;
}

/** Intersección de dos polilíneas: la cola de A (desde el final) con la cabeza de B (desde el principio). */
function intersectar(A: Pt[], B: Pt[]): { ia: number; ib: number; pa: Pt; pb: Pt } | null {
  const VENT = 300;
  for (let ia = A.length - 2; ia >= Math.max(0, A.length - 1 - VENT); ia--) {
    const a0 = A[ia]!, a1 = A[ia + 1]!;
    for (let ib = 0; ib < Math.min(B.length - 1, VENT); ib++) {
      const b0 = B[ib]!, b1 = B[ib + 1]!;
      const r1a = a1.a - a0.a, r1b = a1.b - a0.b, r2a = b1.a - b0.a, r2b = b1.b - b0.b;
      const den = r1a * r2b - r1b * r2a;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((b0.a - a0.a) * r2b - (b0.b - a0.b) * r2a) / den;
      const u = ((b0.a - a0.a) * r1b - (b0.b - a0.b) * r1a) / den;
      if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) continue;
      return {
        ia, ib,
        pa: { a: a0.a + t * r1a, b: a0.b + t * r1b, n: a0.n + t * (a1.n - a0.n) },
        pb: { a: b0.a + u * r2a, b: b0.b + u * r2b, n: b0.n + u * (b1.n - b0.n) },
      };
    }
  }
  return null;
}

function aplicarGrupo(g: Grupo, traza: Traza, herramientas: ReadonlyMap<number, Herramienta>, pasos: Segmento[][], noCabe: PlanCompensado['noCabe']): void {
  if (g.invalido) return;
  const d = g.herramienta === null ? undefined : herramientas.get(g.herramienta)?.diametro;
  if (!(d !== undefined && d > 0)) return;
  const r = d / 2;
  const ax = EJES[g.plano];
  const elems = g.items.filter((it): it is Extract<Item, { tipo: 'plano' }> => it.tipo === 'plano');
  if (elems.length === 0) return;

  for (const it of elems) {
    it.e.poly = desplazar(it.e, g.lado, r);
    if (!it.e.poly) (noCabe[it.paso] ??= []).push({ herramienta: g.herramienta, indiceBloque: it.seg.indiceBloque });
  }
  // Uniones entre tramos de plano consecutivos.
  for (let k = 1; k < elems.length; k++) {
    const A = elems[k - 1]!.e, B = elems[k]!.e;
    if (!A.poly || !B.poly) continue;
    const ta = tangente(A, true), tb = tangente(B, false);
    const cruz = ta.a * tb.b - ta.b * tb.a, punto = ta.a * tb.a + ta.b * tb.b;
    if (Math.abs(cruz) < 1e-9 && punto > 0) continue; // tangentes
    const concava = cruz * g.lado > 0;
    if (concava) {
      const x = intersectar(A.poly, B.poly);
      if (x) {
        A.poly = [...A.poly.slice(0, x.ia + 1), x.pa];
        B.poly = [x.pb, ...B.poly.slice(x.ib + 1)];
      }
    } else {
      const P = A.p1;
      const ang0 = Math.atan2(g.lado * ta.a, -g.lado * ta.b);
      const giro = Math.atan2(cruz, punto);
      const paso = r > TOL_ARCO ? 2 * Math.acos(1 - TOL_ARCO / r) : Math.PI / 2;
      const nc = Math.max(1, Math.ceil(Math.abs(giro) / paso));
      for (let q = 0; q <= nc; q++) {
        const ang = ang0 + (giro * q) / nc;
        B.esquina.push({ a: P.a + r * Math.cos(ang), b: P.b + r * Math.sin(ang), n: P.n });
      }
    }
  }

  // Tramos por paso.
  const salida = new Map<number, Segmento[]>();
  const pasosGrupo = new Set<number>(g.items.map((it) => it.paso));
  for (const p of pasosGrupo) salida.set(p, []);
  const cordas = (base: Segmento, pts: Pt[], trabajo: boolean): Segmento[] => {
    const res: Segmento[] = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      res.push({ tipo: trabajo ? 'lineal' : 'rapido', desde: aPosicion(pts[k]!, ax), hasta: aPosicion(pts[k + 1]!, ax), herramienta: base.herramienta, indiceBloque: base.indiceBloque });
    }
    return res;
  };
  const primero = elems.find((it) => it.e.poly)?.e.poly ?? null;
  let ultimo: Pt | null = null;
  for (const it of elems) if (it.e.poly) ultimo = it.e.poly[it.e.poly.length - 1]!;
  for (let q = 0; q < g.items.length; q++) {
    const it = g.items[q]!;
    const lista = salida.get(it.paso)!;
    if (it.tipo === 'paso') { lista.push(it.seg); continue; }
    if (it.tipo === 'plano') {
      const e = it.e;
      if (e.esquina.length > 1) lista.push(...cordas(it.seg, e.esquina, e.trabajo));
      if (e.poly) lista.push(...cordas(it.seg, e.poly, e.trabajo));
      continue;
    }
    // Tramo solo en el eje normal: en el punto compensado del tramo siguiente (o del anterior).
    let ref: Pt | null = null, pos: Pt | null = null;
    for (let j = q + 1; j < g.items.length && !ref; j++) { const o = g.items[j]!; if (o.tipo === 'plano' && o.e.poly) { ref = o.e.poly[0]!; pos = o.e.p0; } }
    for (let j = q - 1; j >= 0 && !ref; j--) { const o = g.items[j]!; if (o.tipo === 'plano' && o.e.poly) { ref = o.e.poly[o.e.poly.length - 1]!; pos = o.e.p1; } }
    if (!ref || !pos) { lista.push(it.seg); continue; }
    const da = ref.a - pos.a, db = ref.b - pos.b;
    lista.push({ ...it.seg, desde: aPosicion({ a: it.p0.a + da, b: it.p0.b + db, n: it.p0.n }, ax), hasta: aPosicion({ a: it.p1.a + da, b: it.p1.b + db, n: it.p1.n }, ax) });
  }
  for (const [p, lista] of salida) pasos[p] = lista;

  // Entrada: el último tramo del paso va al punto compensado del primer tramo.
  if (primero) {
    const segs = traza.pasos[g.entrada]!.segmentos.slice();
    for (let k = segs.length - 1; k >= 0; k--) {
      const s = segs[k]!;
      if (s.deCiclo !== undefined) continue;
      const { centro: _c, sentido: _s, plano: _p, ...resto } = s;
      segs[k] = { ...resto, tipo: s.tipo === 'arco' ? 'lineal' : s.tipo, hasta: aPosicion({ ...primero[0]!, n: s.hasta[ax[2]] }, ax) };
      break;
    }
    pasos[g.entrada] = segs;
  }
  // Salida: el primer tramo parte del punto compensado del último.
  if (g.salida !== null && ultimo) {
    const segs = traza.pasos[g.salida]!.segmentos.slice();
    for (let k = 0; k < segs.length; k++) {
      const s = segs[k]!;
      if (s.deCiclo !== undefined) continue;
      const { centro: _c, sentido: _s, plano: _p, ...resto } = s;
      segs[k] = { ...resto, tipo: s.tipo === 'arco' ? 'lineal' : s.tipo, desde: aPosicion({ ...ultimo, n: s.desde[ax[2]] }, ax) };
      break;
    }
    pasos[g.salida] = segs;
  }
}
