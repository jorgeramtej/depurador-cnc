/*
 * Geometría de perfiles planos hechos de rectas y arcos, en un plano genérico (a, b):
 * `a` es la abscisa, `b` la ordenada y un arco `ccw` gira de a hacia b. No sabe nada de
 * ningún control: la usan los ciclos de desbaste y de seguimiento de perfil de los
 * dialectos, que pasan sus cotas a este plano.
 *
 * Convención: el lado LIBRE (sin material) de un contorno es la DERECHA de su sentido de
 * recorrido. Todas las funciones son puras.
 */

export interface Punto { a: number; b: number }
export interface Recta { tipo: 'recta'; p: Punto; q: Punto }
/** Arco de centro `c` y radio `r` de `p` a `q`, girando en sentido `ccw` (menos de una vuelta). */
export interface Arco { tipo: 'arco'; p: Punto; q: Punto; c: Punto; r: number; ccw: boolean }
export type Tramo = Recta | Arco;

/** Posición sobre un contorno: tramo `i` y parámetro `t` ∈ [0, 1] dentro de él. */
export interface Pos { i: number; t: number }

/** Demasía alrededor del perfil: constante (circunferencia de radio r) o distinta según cada eje (caja ±da × ±db). */
export type Demasia = { tipo: 'circulo'; r: number } | { tipo: 'caja'; da: number; db: number };

const EPS = 1e-9;
const DOS_PI = 2 * Math.PI;

const mod2Pi = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;
const suma = (p: Punto, v: Punto): Punto => ({ a: p.a + v.a, b: p.b + v.b });
const resta = (p: Punto, q: Punto): Punto => ({ a: p.a - q.a, b: p.b - q.b });
const escala = (v: Punto, k: number): Punto => ({ a: v.a * k, b: v.b * k });
const cruz = (u: Punto, v: Punto): number => u.a * v.b - u.b * v.a;
const punto = (u: Punto, v: Punto): number => u.a * v.a + u.b * v.b;
const norma = (v: Punto): number => Math.hypot(v.a, v.b);
const iguales = (p: Punto, q: Punto, tol = 1e-7): boolean => Math.abs(p.a - q.a) <= tol && Math.abs(p.b - q.b) <= tol;

// ---------------------------------------------------------------- tramos

export const puntoInicial = (t: Tramo): Punto => t.p;
export const puntoFinal = (t: Tramo): Punto => t.q;

const angulo = (c: Punto, p: Punto): number => Math.atan2(p.b - c.b, p.a - c.a);

/** Ángulo barrido por un arco (0, 2π]. */
export function barrido(t: Arco): number {
  const a0 = angulo(t.c, t.p);
  const a1 = angulo(t.c, t.q);
  const g = t.ccw ? mod2Pi(a1 - a0) : mod2Pi(a0 - a1);
  return g < 1e-12 ? DOS_PI : g;
}

const anguloEn = (t: Arco, u: number): number => angulo(t.c, t.p) + (t.ccw ? 1 : -1) * u * barrido(t);

/** Punto del tramo en el parámetro u ∈ [0, 1]. Los extremos son exactamente p y q. */
export function puntoEn(t: Tramo, u: number): Punto {
  if (u <= 0) return t.p;
  if (u >= 1) return t.q;
  if (t.tipo === 'recta') return { a: t.p.a + (t.q.a - t.p.a) * u, b: t.p.b + (t.q.b - t.p.b) * u };
  const f = anguloEn(t, u);
  return { a: t.c.a + t.r * Math.cos(f), b: t.c.b + t.r * Math.sin(f) };
}

/** Dirección unitaria de avance en el parámetro u. */
export function tangente(t: Tramo, u: number): Punto {
  if (t.tipo === 'recta') {
    const d = resta(t.q, t.p);
    const n = norma(d);
    return n < EPS ? { a: 0, b: 0 } : escala(d, 1 / n);
  }
  const f = anguloEn(t, u);
  return t.ccw ? { a: -Math.sin(f), b: Math.cos(f) } : { a: Math.sin(f), b: -Math.cos(f) };
}

/** Normal hacia el lado libre (derecha del avance). */
const normalLibre = (t: Tramo, u: number): Punto => { const d = tangente(t, u); return { a: d.b, b: -d.a }; };

export function longitud(t: Tramo): number {
  return t.tipo === 'recta' ? norma(resta(t.q, t.p)) : t.r * barrido(t);
}

/** El mismo tramo recorrido al revés. */
export function invertir(t: Tramo): Tramo {
  return t.tipo === 'recta' ? { tipo: 'recta', p: t.q, q: t.p } : { ...t, p: t.q, q: t.p, ccw: !t.ccw };
}

/** Trozo del tramo entre los parámetros u0 < u1. */
export function trozo(t: Tramo, u0: number, u1: number): Tramo {
  const p = puntoEn(t, u0);
  const q = puntoEn(t, u1);
  return t.tipo === 'recta' ? { tipo: 'recta', p, q } : { ...t, p, q };
}

export function trasladar(t: Tramo, v: Punto): Tramo {
  return t.tipo === 'recta'
    ? { tipo: 'recta', p: suma(t.p, v), q: suma(t.q, v) }
    : { ...t, p: suma(t.p, v), q: suma(t.q, v), c: suma(t.c, v) };
}

/** Parte los arcos en los ángulos dados (si caen estrictamente dentro). */
function partirArcos(ts: readonly Tramo[], angulos: readonly number[]): Tramo[] {
  const r: Tramo[] = [];
  for (const t of ts) {
    if (t.tipo === 'recta') { r.push(t); continue; }
    const g = barrido(t);
    const a0 = angulo(t.c, t.p);
    const cortes = angulos
      .map((f) => (t.ccw ? mod2Pi(f - a0) : mod2Pi(a0 - f)) / g)
      .filter((u) => u > 1e-9 && u < 1 - 1e-9)
      .sort((x, y) => x - y);
    let u0 = 0;
    for (const u of [...cortes, 1]) {
      r.push(trozo(t, u0, u));
      u0 = u;
    }
  }
  // Los trozos comparten exactamente sus extremos.
  for (let i = 1; i < r.length; i++) if (iguales(r[i - 1].q, r[i].p)) r[i] = { ...r[i], p: r[i - 1].q };
  return r;
}

/** Parte los arcos en sus máximos y mínimos según b: cada tramo queda monótono en b. */
export const partirMonotono = (ts: readonly Tramo[]): Tramo[] => partirArcos(ts, [Math.PI / 2, -Math.PI / 2]);

// ---------------------------------------------------------------- intersecciones

interface Interseccion { punto: Punto; u: number; v: number }

/** Parámetro de un punto (que está en la circunferencia) dentro del arco, o null si cae fuera. */
function parametroArco(t: Arco, p: Punto, tol = 1e-9): number | null {
  const g = barrido(t);
  const a0 = angulo(t.c, t.p);
  const f = angulo(t.c, p);
  let d = t.ccw ? mod2Pi(f - a0) : mod2Pi(a0 - f);
  if (d > DOS_PI - tol * 10) d = 0;
  const u = d / g;
  return u <= 1 + tol ? Math.min(1, u) : null;
}

/** Puntos de la recta (infinita) por r.p, r.q que caen en el tramo, con su parámetro en la recta. */
function cortesRectaCircunferencia(p: Punto, q: Punto, c: Punto, r: number): { punto: Punto; u: number }[] {
  const d = resta(q, p);
  const f = resta(p, c);
  const A = punto(d, d);
  const B = 2 * punto(f, d);
  const C = punto(f, f) - r * r;
  const disc = B * B - 4 * A * C;
  if (A < EPS || disc < -1e-9) return [];
  const raiz = Math.sqrt(Math.max(0, disc));
  const us = raiz < 1e-12 ? [-B / (2 * A)] : [(-B - raiz) / (2 * A), (-B + raiz) / (2 * A)];
  return us.map((u) => ({ punto: suma(p, escala(d, u)), u }));
}

/** Intersecciones entre dos tramos (u en el primero, v en el segundo). */
export function intersecciones(s: Tramo, t: Tramo): Interseccion[] {
  const tol = 1e-9;
  const dentro = (u: number): boolean => u >= -tol && u <= 1 + tol;
  const fija = (u: number): number => Math.min(1, Math.max(0, u));
  if (s.tipo === 'recta' && t.tipo === 'recta') {
    const d1 = resta(s.q, s.p);
    const d2 = resta(t.q, t.p);
    const den = cruz(d1, d2);
    const w = resta(t.p, s.p);
    if (Math.abs(den) < 1e-12) {
      // Paralelas: solo cuenta si son colineales y se solapan (se devuelven los extremos del solape).
      if (Math.abs(cruz(w, d1)) > 1e-9 * Math.max(1, norma(d1))) return [];
      const l2 = punto(d1, d1);
      if (l2 < EPS) return [];
      const r: Interseccion[] = [];
      for (const [pt, v] of [[t.p, 0], [t.q, 1]] as const) {
        const u = punto(resta(pt, s.p), d1) / l2;
        if (dentro(u)) r.push({ punto: pt, u: fija(u), v });
      }
      for (const [pt, u] of [[s.p, 0], [s.q, 1]] as const) {
        const l3 = punto(d2, d2);
        const v = l3 < EPS ? -1 : punto(resta(pt, t.p), d2) / l3;
        if (dentro(v)) r.push({ punto: pt, u, v: fija(v) });
      }
      return r;
    }
    const u = cruz(w, d2) / den;
    const v = cruz(w, d1) / den;
    return dentro(u) && dentro(v) ? [{ punto: suma(s.p, escala(d1, fija(u))), u: fija(u), v: fija(v) }] : [];
  }
  if (s.tipo === 'recta' && t.tipo === 'arco') {
    return cortesRectaCircunferencia(s.p, s.q, t.c, t.r)
      .filter((x) => dentro(x.u))
      .flatMap((x) => { const v = parametroArco(t, x.punto); return v === null ? [] : [{ punto: x.punto, u: fija(x.u), v }]; });
  }
  if (s.tipo === 'arco' && t.tipo === 'recta') return intersecciones(t, s).map((x) => ({ punto: x.punto, u: x.v, v: x.u }));
  // Dos arcos.
  const a = s as Arco;
  const b = t as Arco;
  const d = norma(resta(b.c, a.c));
  if (d < EPS || d > a.r + b.r + 1e-9 || d < Math.abs(a.r - b.r) - 1e-9) return [];
  const x = (a.r * a.r - b.r * b.r + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a.r * a.r - x * x));
  const e = escala(resta(b.c, a.c), 1 / d);
  const m = suma(a.c, escala(e, x));
  const ps = h < 1e-12 ? [m] : [suma(m, { a: -e.b * h, b: e.a * h }), suma(m, { a: e.b * h, b: -e.a * h })];
  return ps.flatMap((pt) => {
    const u = parametroArco(a, pt);
    const v = parametroArco(b, pt);
    return u === null || v === null ? [] : [{ punto: pt, u, v }];
  });
}

// ---------------------------------------------------------------- desplazamiento (demasías)

/**
 * Posición en el borde de la caja de la demasía, en octavos de vuelta (0 = mitad del lado
 * derecho, 1 = esquina (+,+), 2 = mitad del lado superior…), según el signo de la normal.
 */
function posicionCaja(n: Punto): number {
  const sa = Math.abs(n.a) < 1e-12 ? 0 : Math.sign(n.a);
  const sb = Math.abs(n.b) < 1e-12 ? 0 : Math.sign(n.b);
  const tabla: Record<string, number> = { '1,0': 0, '1,1': 1, '0,1': 2, '-1,1': 3, '-1,0': 4, '-1,-1': 5, '0,-1': 6, '1,-1': 7 };
  return tabla[`${sa},${sb}`];
}

const puntoCaja = (pos: number, da: number, db: number): Punto => {
  const v: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const [x, y] = v[((pos % 8) + 8) % 8];
  return { a: x * da, b: y * db };
};

/** Trozo desplazado de un tramo y posiciones de la caja (o normales) en sus extremos. */
interface Pieza { tramo: Tramo; vertice: Punto | null; nIni: Punto; nFin: Punto; cajaIni: number; cajaFin: number; conector: boolean }

/**
 * Desplaza un contorno abierto hacia su lado libre (la derecha): es el borde de la suma de
 * Minkowski del perfil con la demasía. Las esquinas convexas se unen con un arco de radio r
 * (circunferencia) o con los lados de la caja; en las cóncavas se recortan los dos tramos en
 * su intersección. Falla (sin inventar nada) si un arco cóncavo es más pequeño que la
 * demasía, si la demasía se come un tramo entero o si el resultado se corta a sí mismo.
 */
export function desplazar(ts: readonly Tramo[], d: Demasia): { ok: true; tramos: Tramo[] } | { ok: false; motivo: string } {
  const base = d.tipo === 'caja' ? partirArcos(ts, [0, Math.PI / 2, Math.PI, -Math.PI / 2]) : [...ts];
  const piezas: Pieza[] = [];
  for (const t of base) {
    if (longitud(t) < 1e-12) continue;
    const nIni = normalLibre(t, 0);
    const nFin = normalLibre(t, 1);
    if (d.tipo === 'circulo') {
      if (t.tipo === 'recta') {
        const v = escala(nIni, d.r);
        piezas.push({ tramo: trasladar(t, v), vertice: null, nIni, nFin, cajaIni: 0, cajaFin: 0, conector: false });
      } else {
        // ccw: la normal libre apunta hacia fuera del centro; cw: hacia el centro.
        const r = t.ccw ? t.r + d.r : t.r - d.r;
        if (r <= 1e-9) return { ok: false, motivo: 'la demasía es mayor que el radio de un arco cóncavo del perfil' };
        const k = r / t.r;
        const p = suma(t.c, escala(resta(t.p, t.c), k));
        const q = suma(t.c, escala(resta(t.q, t.c), k));
        piezas.push({ tramo: { ...t, p, q, r }, vertice: null, nIni, nFin, cajaIni: 0, cajaFin: 0, conector: false });
      }
    } else {
      // Normal en el centro del tramo (en un arco partido no cambia de cuadrante).
      const caja = posicionCaja(normalLibre(t, 0.5));
      const v = puntoCaja(caja, d.da, d.db);
      piezas.push({
        tramo: trasladar(t, v), vertice: null, nIni, nFin,
        cajaIni: caja, cajaFin: caja, conector: false,
      });
    }
  }
  if (piezas.length === 0) return { ok: false, motivo: 'el perfil no tiene tramos' };

  const resultado: Tramo[] = [piezas[0].tramo];
  for (let i = 1; i < piezas.length; i++) {
    const ant = piezas[i - 1];
    const sig = piezas[i];
    const prev = resultado[resultado.length - 1];
    const e = prev.q;
    let s = sig.tramo.p;
    const t1 = tangente(prev, 1);
    const t2 = tangente(sig.tramo, 0);
    const giro = cruz(t1, t2);
    if (iguales(e, s, 1e-9)) {
      resultado.push({ ...sig.tramo, p: e } as Tramo);
      continue;
    }
    let convexa: boolean;
    if (giro > 1e-9) convexa = true;
    else if (giro < -1e-9) convexa = false;
    else {
      if (punto(t1, t2) < 0) return { ok: false, motivo: 'el perfil vuelve sobre sí mismo' };
      convexa = punto(resta(s, e), t1) > 0;
    }
    if (convexa) {
      if (d.tipo === 'circulo') {
        // Arco de radio r alrededor del vértice del perfil original (e − r·n1).
        const v = resta(e, escala(ant.nFin, d.r));
        resultado.push({ tipo: 'arco', p: e, q: s, c: v, r: d.r, ccw: true });
      } else {
        let desde = ant.cajaFin;
        const hasta = sig.cajaIni;
        const vert = resta(e, puntoCaja(desde, d.da, d.db));
        let actual = e;
        let pasos = 0;
        while (((desde - hasta) % 8 + 8) % 8 !== 0 && pasos < 8) {
          desde += 1;
          pasos += 1;
          if (desde % 2 === 1 || ((desde - hasta) % 8 + 8) % 8 === 0) {
            const q = suma(vert, puntoCaja(desde, d.da, d.db));
            if (!iguales(actual, q, 1e-12)) { resultado.push({ tipo: 'recta', p: actual, q }); actual = q; }
          }
        }
        if (!iguales(actual, s, 1e-9)) resultado.push({ tipo: 'recta', p: actual, q: s });
        s = resultado[resultado.length - 1].q;
      }
      resultado.push({ ...sig.tramo, p: resultado[resultado.length - 1].q } as Tramo);
      continue;
    }
    // Cóncava: se recortan los dos tramos en su intersección más cercana a la esquina.
    const xs = intersecciones(prev, sig.tramo);
    if (xs.length === 0) return { ok: false, motivo: 'la demasía es mayor que un tramo del perfil' };
    const x = xs.reduce((m, y) => ((1 - y.u) + y.v < (1 - m.u) + m.v ? y : m));
    resultado[resultado.length - 1] = x.u >= 1 - 1e-12 ? prev : trozo(prev, 0, x.u);
    if (x.u < 1e-12 && resultado.length > 1) return { ok: false, motivo: 'la demasía es mayor que un tramo del perfil' };
    const resto = x.v <= 1e-12 ? sig.tramo : trozo(sig.tramo, x.v, 1);
    if (x.v > 1 - 1e-12) return { ok: false, motivo: 'la demasía es mayor que un tramo del perfil' };
    resultado[resultado.length - 1] = { ...resultado[resultado.length - 1], q: x.punto } as Tramo;
    resultado.push({ ...resto, p: x.punto } as Tramo);
  }

  // Se quitan los tramos de longitud nula y se comprueba que no se corte a sí mismo.
  const limpio = resultado.filter((t) => longitud(t) > 1e-10);
  for (let i = 1; i < limpio.length; i++) limpio[i] = { ...limpio[i], p: limpio[i - 1].q } as Tramo;
  for (let i = 0; i < limpio.length; i++) {
    for (let j = i + 2; j < limpio.length; j++) {
      const xs = intersecciones(limpio[i], limpio[j]);
      if (xs.length > 0) return { ok: false, motivo: 'la demasía es demasiado grande para la forma del perfil (el desplazamiento se corta a sí mismo)' };
    }
  }
  return { ok: true, tramos: limpio };
}

// ---------------------------------------------------------------- cortes con horizontales

/** Corte de una horizontal con el contorno. `sube`: el contorno cruza hacia b mayor (libre a su derecha, +a). */
export interface Corte { a: number; sube: boolean; pos: Pos }

const encima = (b: number, y: number): boolean => b > y + 1e-9;

/**
 * Cortes del contorno (tramos monótonos en b, ver `partirMonotono`) con la horizontal b = y.
 * Regla semiabierta: un punto a la altura y cuenta como «debajo». Así una pasada justo a la
 * altura de una meseta pasa por encima de ella y un vértice que solo toca la recta no la corta.
 */
export function cortesHorizontal(ts: readonly Tramo[], y: number): Corte[] {
  const r: Corte[] = [];
  ts.forEach((t, i) => {
    const e0 = encima(t.p.b, y);
    const e1 = encima(t.q.b, y);
    if (e0 === e1) return;
    let u: number;
    if (t.tipo === 'recta') u = (y - t.p.b) / (t.q.b - t.p.b);
    else {
      // Bisección: el arco es monótono en b.
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 80; k++) {
        const m = (lo + hi) / 2;
        if (encima(puntoEn(t, m).b, y) === e0) lo = m; else hi = m;
      }
      u = (lo + hi) / 2;
    }
    u = Math.min(1, Math.max(0, u));
    const pt = puntoEn(t, u);
    r.push({ a: pt.a, sube: !e0 && e1, pos: { i, t: u } });
  });
  return r;
}

/** Tramo libre de una horizontal: de `l` (corte que sube) a `r` (corte que baja) o, si r es null, hasta el límite derecho. */
export interface TramoLibre { b: number; l: Corte; r: Corte | null }

/**
 * Tramos libres de la horizontal b = y a la izquierda de `aMax`, de derecha a izquierda.
 * Devuelve null si los cortes no alternan (contorno mal formado o caso numérico límite).
 */
export function intervalosLibres(ts: readonly Tramo[], y: number, aMax: number): TramoLibre[] | null {
  const cortes = cortesHorizontal(ts, y).sort((p, q) => q.a - p.a);
  const r: TramoLibre[] = [];
  let libre = true;
  let derecha: Corte | null = null;
  for (const c of cortes) {
    if (libre) {
      if (!c.sube) return null;
      if (c.a < aMax - 1e-9) {
        const rr = derecha && derecha.a < aMax ? derecha : null;
        if (!rr || rr.a - c.a > 1e-9) r.push({ b: y, l: c, r: rr });
      }
      libre = false;
    } else {
      if (c.sube) return null;
      derecha = c;
      libre = true;
    }
  }
  if (libre) return null;
  return r;
}

// ---------------------------------------------------------------- recorrer el contorno

const antes = (x: Pos, y: Pos): boolean => x.i < y.i || (x.i === y.i && x.t < y.t);

export const puntoDe = (ts: readonly Tramo[], x: Pos): Punto => puntoEn(ts[x.i], x.t);

/** Trozos del contorno entre dos posiciones; si `hasta` va antes que `desde`, recorridos al revés. */
export function seguir(ts: readonly Tramo[], desde: Pos, hasta: Pos): Tramo[] {
  if (!antes(desde, hasta)) {
    if (desde.i === hasta.i && Math.abs(desde.t - hasta.t) < 1e-12) return [];
    return seguir(ts, hasta, desde).reverse().map(invertir);
  }
  const r: Tramo[] = [];
  for (let i = desde.i; i <= hasta.i; i++) {
    const u0 = i === desde.i ? desde.t : 0;
    const u1 = i === hasta.i ? hasta.t : 1;
    if (u1 - u0 > 1e-12) r.push(trozo(ts[i], u0, u1));
  }
  return r.filter((t) => longitud(t) > 1e-10);
}

/**
 * Sube por el contorno hacia delante desde `desde` hasta la cota b = `limite` o hasta el
 * primer máximo local (si hay una meseta en lo alto, se para al principio de ella).
 * Los tramos deben ser monótonos en b.
 */
export function subirHasta(ts: readonly Tramo[], desde: Pos, limite: number): { pos: Pos; punto: Punto } {
  let actual = desde;
  for (let i = desde.i; i < ts.length; i++) {
    const u0 = i === desde.i ? desde.t : 0;
    const b0 = puntoEn(ts[i], u0).b;
    const b1 = ts[i].q.b;
    if (b0 >= limite - 1e-12) break;
    if (b1 > b0 + 1e-12) {
      if (b1 >= limite) {
        let lo = u0;
        let hi = 1;
        for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (puntoEn(ts[i], m).b < limite) lo = m; else hi = m; }
        const pos = { i, t: hi };
        return { pos, punto: { a: puntoEn(ts[i], hi).a, b: limite } };
      }
      actual = { i, t: 1 };
      continue;
    }
    if (b1 < b0 - 1e-12) break;
    // Tramo llano: se sigue solo si, tras los llanos, el contorno vuelve a subir.
    let j = i + 1;
    while (j < ts.length && Math.abs(ts[j].q.b - ts[j].p.b) <= 1e-12) j++;
    if (j >= ts.length || ts[j].q.b < ts[j].p.b) break;
    actual = { i, t: 1 };
  }
  return { pos: actual, punto: puntoDe(ts, actual) };
}

/** Primer punto más alto (en b) del contorno entre dos posiciones (hacia delante). */
export function maximoEntre(ts: readonly Tramo[], desde: Pos, hasta: Pos): { pos: Pos; punto: Punto } {
  let mejor = { pos: desde, punto: puntoDe(ts, desde) };
  for (let i = desde.i; i <= hasta.i; i++) {
    const candidatos: Pos[] = [];
    if (i > desde.i) candidatos.push({ i, t: 0 });
    candidatos.push(i === hasta.i ? hasta : { i, t: 1 });
    for (const c of candidatos) {
      const p = puntoDe(ts, c);
      if (p.b > mejor.punto.b + 1e-9) mejor = { pos: c, punto: p };
    }
  }
  return mejor;
}

// ---------------------------------------------------------------- regiones

/** Distancia de un punto a un tramo. */
export function distancia(t: Tramo, p: Punto): number {
  if (t.tipo === 'recta') {
    const d = resta(t.q, t.p);
    const l2 = punto(d, d);
    const u = l2 < EPS ? 0 : Math.min(1, Math.max(0, punto(resta(p, t.p), d) / l2));
    return norma(resta(p, suma(t.p, escala(d, u))));
  }
  const u = parametroArco(t, suma(t.c, escala(resta(p, t.c), t.r / Math.max(EPS, norma(resta(p, t.c))))), 1e-12);
  const extremos = Math.min(norma(resta(p, t.p)), norma(resta(p, t.q)));
  return u === null ? extremos : Math.min(extremos, Math.abs(norma(resta(p, t.c)) - t.r));
}

/**
 * ¿El punto está estrictamente dentro de la región que encierra el contorno CERRADO?
 * Los puntos a menos de `tol` del borde no cuentan como dentro.
 */
export function dentroDeRegion(ts: readonly Tramo[], p: Punto, tol = 1e-6): boolean {
  if (ts.some((t) => distancia(t, p) <= tol)) return false;
  const partes = partirMonotono(ts);
  const cortes = cortesHorizontal(partes, p.b).filter((c) => c.a > p.a);
  return cortes.length % 2 === 1;
}

/** ¿Algún punto del segmento p-q (muestreado) queda estrictamente dentro de la región? */
export function segmentoDentro(region: readonly Tramo[], p: Punto, q: Punto, muestras = 64): boolean {
  for (let k = 1; k < muestras; k++) {
    const u = k / muestras;
    if (dentroDeRegion(region, { a: p.a + (q.a - p.a) * u, b: p.b + (q.b - p.b) * u })) return true;
  }
  return false;
}
