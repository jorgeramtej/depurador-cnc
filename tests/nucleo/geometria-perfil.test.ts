import { describe, it, expect } from 'vitest';
import {
  cortesHorizontal, desplazar, intervalosLibres, partirMonotono, puntoFinal, puntoInicial, seguir, subirHasta,
  maximoEntre, dentroDeRegion, type Punto, type Tramo,
} from '../../src/nucleo/geometria-perfil';

/*
 * Geometría genérica de perfiles en un plano (a, b): a abscisa, b ordenada; un arco
 * `ccw` gira de a hacia b. El lado libre (sin material) es la DERECHA del sentido de
 * recorrido. Los ciclos de desbaste de los dialectos usan estas funciones.
 */

const P = (a: number, b: number): Punto => ({ a, b });
const recta = (p: Punto, q: Punto): Tramo => ({ tipo: 'recta', p, q });
const poligonal = (...ps: Punto[]): Tramo[] => ps.slice(1).map((q, i) => recta(ps[i], q));

function esperaPunto(p: Punto, a: number, b: number): void {
  expect(p.a).toBeCloseTo(a, 9);
  expect(p.b).toBeCloseTo(b, 9);
}

/** Vértices del contorno: inicio de cada tramo y final del último. */
const vertices = (ts: readonly Tramo[]): Punto[] => [...ts.map((t) => puntoInicial(t)), puntoFinal(ts[ts.length - 1])];

function esperaVertices(ts: readonly Tramo[], esperados: [number, number][]): void {
  const v = vertices(ts);
  expect(v).toHaveLength(esperados.length);
  esperados.forEach(([a, b], i) => esperaPunto(v[i], a, b));
}

// Escalones: rayo inferior desde a = 100, sube en a = 50, escalón hasta a = 30, sube, y
// rayo izquierdo en a = 10 hacia arriba. Lado libre: arriba a la derecha.
const ESCALONES = poligonal(P(100, 0), P(50, 0), P(50, 10), P(30, 10), P(30, 20), P(10, 20), P(10, 100));

describe('desplazar: demasía con forma de caja (da según a, db según b)', () => {
  it('recorta las esquinas cóncavas y une las convexas por los lados de la caja', () => {
    const r = desplazar(ESCALONES, { tipo: 'caja', da: 1, db: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    esperaVertices(r.tramos, [
      [100, 2], [51, 2], [51, 10], [51, 12], [50, 12], [31, 12], [31, 20], [31, 22], [30, 22], [11, 22], [11, 100],
    ]);
  });

  it('un arco convexo se traslada por la esquina de su cuadrante y los cuadrantes se unen con rectas', () => {
    // Cuarto de circunferencia ccw de (60,0) a (50,10), centro (50,0): normal hacia fuera en el primer cuadrante.
    const arco: Tramo = { tipo: 'arco', p: P(60, 0), q: P(50, 10), c: P(50, 0), r: 10, ccw: true };
    const r = desplazar([recta(P(100, 0), P(60, 0)), arco, recta(P(50, 10), P(0, 10))], { tipo: 'caja', da: 1, db: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Rayo a b = 2; el arco trasladado (1, 2) va de (61, 2) a (51, 12); la recta superior a b = 12.
    esperaVertices(r.tramos, [[100, 2], [61, 2], [51, 12], [50, 12], [0, 12]]);
    const a = r.tramos[1];
    expect(a.tipo).toBe('arco');
    if (a.tipo === 'arco') esperaPunto(a.c, 51, 2);
  });
});

describe('desplazar: demasía constante (circunferencia)', () => {
  it('las esquinas convexas se redondean con radio r y las cóncavas se recortan', () => {
    const r = desplazar(ESCALONES, { tipo: 'circulo', r: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    esperaVertices(r.tramos, [
      [100, 2], [52, 2], [52, 10], [50, 12], [32, 12], [32, 20], [30, 22], [12, 22], [12, 100],
    ]);
    const esquina = r.tramos[2];
    expect(esquina.tipo).toBe('arco');
    if (esquina.tipo === 'arco') {
      esperaPunto(esquina.c, 50, 10);
      expect(esquina.r).toBeCloseTo(2, 9);
      expect(esquina.ccw).toBe(true);
    }
  });

  it('un arco cóncavo (cw) reduce su radio; si la demasía no cabe, falla', () => {
    // Fondo de valle: arco cw de (20,10) a (10,10) con centro (15,10)... en semicircunferencia hacia abajo.
    const valle: Tramo = { tipo: 'arco', p: P(20, 10), q: P(10, 10), c: P(15, 10), r: 5, ccw: false };
    const ok = desplazar([valle], { tipo: 'circulo', r: 2 });
    expect(ok.ok).toBe(true);
    if (ok.ok && ok.tramos[0].tipo === 'arco') expect(ok.tramos[0].r).toBeCloseTo(3, 9);
    expect(desplazar([valle], { tipo: 'circulo', r: 6 }).ok).toBe(false);
  });

  it('falla si la demasía se come un tramo (cóncavas seguidas sin intersección)', () => {
    // Ranura de 1 mm de ancho y demasía 2: los desplazamientos no se cortan.
    const ranura = poligonal(P(100, 10), P(31, 10), P(31, 0), P(30, 0), P(30, 10), P(0, 10));
    expect(desplazar(ranura, { tipo: 'circulo', r: 2 }).ok).toBe(false);
  });
});

describe('cortes con una recta horizontal y tramos libres', () => {
  const r = desplazar(ESCALONES, { tipo: 'caja', da: 1, db: 2 });
  const c = r.ok ? partirMonotono(r.tramos) : [];

  it('en b = 5 el tramo libre va del escalón (a = 51) al límite derecho', () => {
    const t = intervalosLibres(c, 5, 80);
    expect(t).not.toBeNull();
    expect(t!).toHaveLength(1);
    expect(t![0].l.a).toBeCloseTo(51, 9);
    expect(t![0].r).toBeNull();
  });

  it('una pasada justo a la altura de una meseta pasa por encima (regla semiabierta)', () => {
    const t = intervalosLibres(c, 22, 80)!;
    expect(t).toHaveLength(1);
    expect(t[0].l.a).toBeCloseTo(11, 9);
  });

  it('un valle da dos tramos libres: el principal y el canal', () => {
    // Valle entre un pico (a 30-40, b 20) y una pared alta en a = 10.
    const perfil = poligonal(P(100, 0), P(50, 0), P(40, 20), P(30, 20), P(25, 5), P(15, 5), P(10, 40), P(10, 100));
    const d = desplazar(perfil, { tipo: 'caja', da: 0, db: 0 });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    const t = intervalosLibres(partirMonotono(d.tramos), 10, 80)!;
    expect(t).toHaveLength(2);
    // Principal: del flanco derecho del pico (b = 10 → a = 45) al límite.
    expect(t[0].l.a).toBeCloseTo(45, 9);
    expect(t[0].r).toBeNull();
    // Canal: del flanco izquierdo del valle al flanco izquierdo del pico.
    expect(t[1].r!.a).toBeCloseTo(30 - 5 * (10 / 15), 9);
    expect(t[1].l.a).toBeCloseTo(15 - 5 * (5 / 35), 9);
    // Cortes con sentido: el extremo izquierdo de un tramo libre sube y el derecho baja.
    const cortes = cortesHorizontal(partirMonotono(d.tramos), 10);
    expect(cortes.filter((x) => x.sube)).toHaveLength(2);
    expect(cortes.filter((x) => !x.sube)).toHaveLength(1);
  });
});

describe('seguir el contorno y subir por él', () => {
  const perfil = partirMonotono(poligonal(P(100, 0), P(50, 0), P(40, 20), P(30, 20), P(25, 5), P(15, 5), P(10, 40), P(10, 100)));

  it('subirHasta para en la cota pedida o en el máximo local (el principio de la meseta)', () => {
    const t = intervalosLibres(perfil, 10, 80)!;
    // Desde el final de la pasada principal (flanco derecho del pico) hasta b = 30: para en la meseta.
    const arriba = subirHasta(perfil, t[0].l.pos, 30);
    esperaPunto(arriba.punto, 40, 20);
    // Desde el final del canal (pared izquierda) hasta b = 30: llega a b = 30.
    const pared = subirHasta(perfil, t[1].l.pos, 30);
    esperaPunto(pared.punto, 10 + 5 * (10 / 35), 30);
  });

  it('seguir devuelve los trozos de contorno entre dos posiciones, hacia delante o hacia atrás', () => {
    const t = intervalosLibres(perfil, 10, 80)!;
    const ida = seguir(perfil, t[0].l.pos, t[1].r!.pos);
    esperaVertices(ida, [[45, 10], [40, 20], [30, 20], [30 - 5 * (10 / 15), 10]]);
    const vuelta = seguir(perfil, t[1].r!.pos, t[0].l.pos);
    esperaVertices(vuelta, [[30 - 5 * (10 / 15), 10], [30, 20], [40, 20], [45, 10]]);
  });

  it('maximoEntre da el primer punto más alto entre dos posiciones (punto 1 de un canal)', () => {
    const t = intervalosLibres(perfil, 10, 80)!;
    const m = maximoEntre(perfil, t[0].l.pos, t[1].r!.pos);
    esperaPunto(m.punto, 40, 20);
  });
});

describe('dentroDeRegion', () => {
  it('distingue puntos dentro, fuera y en el borde de un contorno cerrado', () => {
    const cuadrado = poligonal(P(0, 0), P(10, 0), P(10, 10), P(0, 10), P(0, 0));
    expect(dentroDeRegion(cuadrado, P(5, 5))).toBe(true);
    expect(dentroDeRegion(cuadrado, P(15, 5))).toBe(false);
    expect(dentroDeRegion(cuadrado, P(10, 5))).toBe(false);
  });
});

describe('arcos cortados por una línea de pasada', () => {
  // Cuarto de circunferencia de centro (0, 0) y radio 10, de (10, 0) a (0, 10) en sentido ccw.
  const arco: Tramo = { tipo: 'arco', p: { a: 10, b: 0 }, q: { a: 0, b: 10 }, c: { a: 0, b: 0 }, r: 10, ccw: true };

  it('pasada horizontal b = 6: corta el arco en a = 8, subiendo', () => {
    const c = cortesHorizontal([arco], 6);
    expect(c).toHaveLength(1);
    expect(c[0].a).toBeCloseTo(8, 6);
    expect(c[0].sube).toBe(true);
  });

  it('pasada vertical (el mismo arco con los ejes cambiados, que invierte el giro): a = 6 corta en b = 8, bajando', () => {
    const girado: Tramo = { tipo: 'arco', p: { a: 0, b: 10 }, q: { a: 10, b: 0 }, c: { a: 0, b: 0 }, r: 10, ccw: false };
    const c = cortesHorizontal([girado], 6);
    expect(c).toHaveLength(1);
    expect(c[0].a).toBeCloseTo(8, 6);
    expect(c[0].sube).toBe(false);
  });
});
