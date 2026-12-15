import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, type Segmento, type Traza } from '../../src/nucleo/interprete';
import type { Posicion } from '../../src/nucleo/estado-modal';

/*
 * Ciclos fijos de tramos (G81, G82, G84, G85) y de taladrado (G83) del 8055T
 * (manual de programación, cap. 9, págs. 376-393).
 *
 * El manual NO trae programas de ejemplo con cotas para estos ciclos: cada test
 * reproduce la FIGURA del ciclo (disposición del perfil, del punto de llamada y de
 * los movimientos 1-2-3-4-5) con cotas elegidas para que las cuentas sean exactas.
 * Los valores esperados se calculan aquí a mano a partir de la geometría.
 */

const torno = cargarDialecto('fagor-8055t');
const RADIO = { cotaX: 'radio' };

const ejecutar = (texto: string, config: Record<string, string> = RADIO): Traza =>
  interpretar(analizar(texto, torno.sintaxis), torno, { config, toleranciaArco: 0.01, limiteBloques: 100000 });

type Eje = 'x' | 'z';
const EPS = 1e-6;

const cerca = (v: number, e: number): boolean => Math.abs(v - e) < EPS;

/** Comprueba un tramo: tipo y puntos (solo los ejes x, z dados). */
function esperaTramo(s: Segmento, tipo: Segmento['tipo'], desde: Partial<Posicion>, hasta: Partial<Posicion>): void {
  expect(s.tipo).toBe(tipo);
  for (const [k, v] of Object.entries(desde)) expect(s.desde[k as Eje]).toBeCloseTo(v as number, 6);
  for (const [k, v] of Object.entries(hasta)) expect(s.hasta[k as Eje]).toBeCloseTo(v as number, 6);
}

/** Pasadas: tramos en avance que salen de la cota `aInicio` del eje de pasada `a` sin cambiar la cota `b`. */
function pasadas(segs: readonly Segmento[], a: Eje, b: Eje, aInicio: number): { nivel: number; fin: number }[] {
  return segs
    .filter((s) => s.tipo === 'lineal' && cerca(s.desde[a], aInicio) && cerca(s.desde[b], s.hasta[b]))
    .map((s) => ({ nivel: s.desde[b], fin: s.hasta[a] }));
}

function esperaNiveles(obtenidos: readonly number[], esperados: readonly number[]): void {
  expect(obtenidos).toHaveLength(esperados.length);
  esperados.forEach((v, i) => expect(obtenidos[i]).toBeCloseTo(v, 6));
}

/** Puntos de un tramo (11 muestras); los arcos se muestrean en ZX (Z abscisa, X ordenada; antihorario de Z a X). */
function muestras(s: Segmento): { x: number; z: number }[] {
  const r: { x: number; z: number }[] = [];
  if (s.tipo !== 'arco') {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      r.push({ x: s.desde.x + (s.hasta.x - s.desde.x) * t, z: s.desde.z + (s.hasta.z - s.desde.z) * t });
    }
    return r;
  }
  const c = s.centro!;
  const f0 = Math.atan2(s.desde.x - c.x, s.desde.z - c.z);
  const f1 = Math.atan2(s.hasta.x - c.x, s.hasta.z - c.z);
  const radio = Math.hypot(s.desde.x - c.x, s.desde.z - c.z);
  const dosPi = 2 * Math.PI;
  const giro = s.sentido === 'antihorario'
    ? (((f1 - f0) % dosPi) + dosPi) % dosPi
    : -((((f0 - f1) % dosPi) + dosPi) % dosPi);
  for (let i = 0; i <= 10; i++) {
    const f = f0 + (giro * i) / 10;
    r.push({ z: c.z + radio * Math.cos(f), x: c.x + radio * Math.sin(f) });
  }
  return r;
}

/**
 * Zona de mecanizado: entre el perfil final y el punto de llamada. `a` es el eje de las
 * pasadas y `b` el de la profundización; `sa`/`sb` apuntan hacia el punto de llamada.
 * `perfilA(b)` da la cota `a` del perfil final (con su escalón) a la altura `b`; `b0`
 * es la cota `b` más profunda del perfil (el punto inicial).
 */
interface Zona { a: Eje; b: Eje; sa: number; sb: number; inicio: { x: number; z: number }; b0: number; perfilA: (b: number) => number }

function fueraDeZona(segs: readonly Segmento[], z: Zona): string[] {
  const fuera: string[] = [];
  segs.forEach((s, i) => {
    for (const p of muestras(s)) {
      const ok = (p[z.b] - z.b0) * z.sb >= -EPS
        && (p[z.a] - z.perfilA(p[z.b])) * z.sa >= -EPS
        && (z.inicio[z.b] - p[z.b]) * z.sb >= -EPS
        && (z.inicio[z.a] - p[z.a]) * z.sa >= -EPS;
      if (!ok) { fuera.push(`tramo ${i} (${s.tipo}) en x=${p.x.toFixed(3)} z=${p.z.toFixed(3)}`); break; }
    }
  });
  return fuera;
}

describe('comprobación de la zona (ayuda de los tests)', () => {
  it('detecta un tramo que corta más allá del perfil y otro que sale por encima del punto de llamada', () => {
    const zona: Zona = { a: 'z', b: 'x', sa: 1, sb: 1, inicio: { x: 41, z: 60 }, b0: 10, perfilA: (x) => (x >= 30 ? 20 : 50 - 1.5 * (x - 10)) };
    const tramo = (desde: Partial<Posicion>, hasta: Partial<Posicion>): Segmento => ({
      tipo: 'lineal', desde: { x: 0, y: 0, z: 0, ...desde }, hasta: { x: 0, y: 0, z: 0, ...hasta }, herramienta: null, indiceBloque: 1,
    });
    // A la altura x = 20 el perfil está en z = 35.
    expect(fueraDeZona([tramo({ x: 20, z: 60 }, { x: 20, z: 35 })], zona)).toEqual([]);
    expect(fueraDeZona([tramo({ x: 20, z: 60 }, { x: 20, z: 34.9 })], zona)).toHaveLength(1);
    expect(fueraDeZona([tramo({ x: 41, z: 60 }, { x: 42, z: 60 })], zona)).toHaveLength(1);
    expect(fueraDeZona([tramo({ x: 11, z: 60 }, { x: 9, z: 60 })], zona)).toHaveLength(1);
  });
});

const tiposIncidencia = (t: Traza, i = 1) => t.pasos[i].incidencias.map((x) => x.tipo);
/** Dudas citadas por las incidencias del bloque del ciclo. */
const dudas = (t: Traza, i = 1) => t.pasos[i].incidencias.map((x) => x.idDuda);
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

/** El bloque del ciclo lleva UNA incidencia de lectura pendiente con esa duda y el texto exacto. */
function esperaPendiente(t: Traza, idDuda: string): void {
  const p = t.pasos[1].incidencias.filter((x) => x.tipo === 'pendienteValidar' && x.idDuda === idDuda);
  expect(p).toHaveLength(1);
  expect(p[0].detalle).toContain(PENDIENTE);
  expect(p[0].detalle).toContain(idDuda);
}
const marcados = (segs: readonly Segmento[], idDuda: string) => segs.filter((s) => s.idsDuda?.includes(idDuda));

// Niveles de 8 pasadas de 3,75 mm (C4) entre 41 y 11: 30 mm / 4 → 7,5 → 8 pasadas iguales ≤ C.
const NIVELES = [37.25, 33.5, 29.75, 26, 22.25, 18.5, 14.75, 11];

describe('G81 torneado de tramos rectos (págs. 376-379)', () => {
  // Figura de la pág. 376: perfil de (Z,X) = (50,10) a (R,Q) = (20,30), punto de llamada
  // arriba a la derecha (X41 Z60, en radios). Con L1 y M1 el perfil desplazado va de
  // (51,11) a (21,31): z = 51 - 1,5·(x - 11); por encima de x = 31, el escalón z = 21.
  const programa = 'G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 D1 L1 M1';
  const finEsperado = (x: number): number => (x >= 31 ? 21 : 51 - 1.5 * (x - 11));
  const zona: Zona = {
    a: 'z', b: 'x', sa: 1, sb: 1, inicio: { x: 41, z: 60 }, b0: 10,
    perfilA: (x) => (x >= 30 ? 20 : 50 - 1.5 * (x - 10)),
  };
  // El desbaste no puede entrar en las demasías: zona hasta el perfil desplazado.
  const zonaDesbaste: Zona = { ...zona, b0: 11, perfilA: finEsperado };

  it('pág. 376 y 378: 8 pasadas de 3,75 ≤ C, la última a X+L, retirada a 45° con D y vuelta al punto de llamada (pág. 379)', () => {
    const t = ejecutar(programa);
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 60);
    esperaNiveles(ps.map((p) => p.nivel), NIVELES);
    esperaNiveles(ps.map((p) => p.fin), NIVELES.map(finEsperado));
    // Última pasada: a la cota X + L = 11, hasta el punto inicial desplazado (Z + M = 51).
    expect(ps.at(-1)).toEqual({ nivel: 11, fin: 51 });
    // Primera pasada, movimientos 1-2-3-4-5 de la pág. 378.
    esperaTramo(segs[0], 'rapido', { x: 41, z: 60 }, { x: 37.25, z: 60 });
    esperaTramo(segs[1], 'lineal', { x: 37.25, z: 60 }, { x: 37.25, z: 21 });
    esperaTramo(segs[2], 'rapido', { x: 37.25, z: 21 }, { x: 38.25, z: 22 });
    esperaTramo(segs[3], 'rapido', { x: 38.25, z: 22 }, { x: 38.25, z: 60 });
    esperaTramo(segs[4], 'rapido', { x: 38.25, z: 60 }, { x: 33.5, z: 60 });
    // Sin F ni H: tras la última pasada vuelve al punto de llamada (pág. 379, figura derecha).
    expect(segs).toHaveLength(8 * 4 + 1);
    esperaTramo(segs.at(-1)!, 'rapido', { x: 12, z: 60 }, { x: 41, z: 60 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 41, y: 0, z: 60 });
    expect(segs.every((s) => s.deCiclo === 'G81' && s.indiceBloque === 1)).toBe(true);
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
    // Disposición de las figuras: ningún tramo lleva duda.
    expect(segs.some((s) => s.idsDuda)).toBe(false);
  });

  it('pág. 377: sin D la retirada sigue el perfil hasta la pasada anterior (distancia C)', () => {
    const t = ejecutar('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1');
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    esperaNiveles(pasadas(segs, 'z', 'x', 60).map((p) => p.nivel), NIVELES);
    // Primera pasada: acaba en el escalón y sube por él hasta la cota de partida.
    esperaTramo(segs[1], 'lineal', { x: 37.25, z: 60 }, { x: 37.25, z: 21 });
    esperaTramo(segs[2], 'lineal', { x: 37.25, z: 21 }, { x: 41, z: 21 });
    esperaTramo(segs[3], 'rapido', { x: 41, z: 21 }, { x: 41, z: 60 });
    // Tercera pasada (x = 29,75): sigue el tramo inclinado, pasa la esquina (21,31) y sube a 33,5.
    const i = segs.findIndex((s) => s.tipo === 'lineal' && cerca(s.desde.x, 29.75) && cerca(s.hasta.x, 29.75));
    esperaTramo(segs[i], 'lineal', { x: 29.75, z: 60 }, { x: 29.75, z: 22.875 });
    esperaTramo(segs[i + 1], 'lineal', { x: 29.75, z: 22.875 }, { x: 31, z: 21 });
    esperaTramo(segs[i + 2], 'lineal', { x: 31, z: 21 }, { x: 33.5, z: 21 });
    esperaTramo(segs[i + 3], 'rapido', { x: 33.5, z: 21 }, { x: 33.5, z: 60 });
    // Última pasada: sigue el perfil hasta x = 14,75 (z = 45,375).
    esperaTramo(segs.at(-3)!, 'lineal', { x: 11, z: 51 }, { x: 14.75, z: 45.375 });
    esperaTramo(segs.at(-2)!, 'rapido', { x: 14.75, z: 45.375 }, { x: 14.75, z: 60 });
    esperaTramo(segs.at(-1)!, 'rapido', { x: 14.75, z: 60 }, { x: 41, z: 60 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('pág. 377: con D0 la trayectoria de salida coincide con la de entrada', () => {
    const t = ejecutar('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 D0 L1 M1');
    const segs = t.pasos[1].segmentos;
    esperaTramo(segs[1], 'lineal', { x: 37.25, z: 60 }, { x: 37.25, z: 21 });
    esperaTramo(segs[2], 'rapido', { x: 37.25, z: 21 }, { x: 37.25, z: 60 });
    esperaTramo(segs[3], 'rapido', { x: 37.25, z: 60 }, { x: 33.5, z: 60 });
    expect(segs).toHaveLength(8 * 3 + 1);
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('págs. 377-379: F hace la pasada final de desbaste con L y M; H, el acabado sobre el perfil; acaba en el punto de llamada', () => {
    const t = ejecutar('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 D1 L1 M1 F0.3 H0.1');
    // Con F y H a la vez solo es dudoso el orden de las dos pasadas (D-018).
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-018');
    const segs = t.pasos[1].segmentos;
    expect(segs).toHaveLength(8 * 4 + 10);
    const f = segs.slice(32);
    // Pasada final de desbaste, paralela al perfil a L y M (figura de la pág. 377).
    esperaTramo(f[0], 'rapido', { x: 12, z: 60 }, { x: 11, z: 60 });
    esperaTramo(f[1], 'lineal', { x: 11, z: 60 }, { x: 11, z: 51 });
    esperaTramo(f[2], 'lineal', { x: 11, z: 51 }, { x: 31, z: 21 });
    esperaTramo(f[3], 'lineal', { x: 31, z: 21 }, { x: 41, z: 21 });
    esperaTramo(f[4], 'rapido', { x: 41, z: 21 }, { x: 41, z: 60 });
    // Pasada de acabado sobre el perfil (figura izquierda de la pág. 379).
    esperaTramo(f[5], 'rapido', { x: 41, z: 60 }, { x: 10, z: 60 });
    esperaTramo(f[6], 'lineal', { x: 10, z: 60 }, { x: 10, z: 50 });
    esperaTramo(f[7], 'lineal', { x: 10, z: 50 }, { x: 30, z: 20 });
    esperaTramo(f[8], 'lineal', { x: 30, z: 20 }, { x: 41, z: 20 });
    esperaTramo(f[9], 'rapido', { x: 41, z: 20 }, { x: 41, z: 60 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 41, y: 0, z: 60 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    // Desbaste y pasada final de desbaste, dentro del perfil desplazado.
    expect(fueraDeZona(segs.slice(0, 37), zonaDesbaste)).toEqual([]);
    // Las dos pasadas finales llevan la marca D-018; el desbaste no.
    expect(marcados(segs, 'D-018')).toHaveLength(10);
    expect(marcados(segs.slice(0, 32), 'D-018')).toHaveLength(0);
  });

  it('pág. 377: solo con H (sin F) no hay duda de orden', () => {
    const t = ejecutar('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 D1 L1 M1 H0.1');
    expect(tiposIncidencia(t)).toEqual([]);
  });

  it('pág. 376: en diámetros, X y Q se pasan a radio; C y L ya van en radios', () => {
    // El mismo ejemplo con cotas en diámetro (configuración por defecto del torno), sin D.
    const t = ejecutar('G00 X82 Z60\nG81 X20 Z50 Q60 R20 C4 L1 M1', {});
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 60);
    esperaNiveles(ps.map((p) => p.nivel), NIVELES);
    esperaNiveles(ps.map((p) => p.fin), NIVELES.map(finEsperado));
    expect(t.pasos[1].despues.posicion).toEqual({ x: 41, y: 0, z: 60 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('pág. 376-377: D en diámetros se toma en radios (retirada de 1 mm por eje) y avisa con D-014', () => {
    const t = ejecutar('G00 X82 Z60\nG81 X20 Z50 Q60 R20 C4 D1 L1 M1', {});
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-014');
    const segs = t.pasos[1].segmentos;
    esperaTramo(segs[2], 'rapido', { x: 37.25, z: 21 }, { x: 38.25, z: 22 });
    // Marcados: la retirada a 45° y el retroceso de cada pasada.
    expect(marcados(segs, 'D-014')).toHaveLength(16);
    expect(segs[1].idsDuda).toBeUndefined();
  });

  it('D-013: un torneado interior (punto de llamada por debajo del perfil) se dibuja por simetría y avisa', () => {
    // Perfil de (Z50, X40) a (R20, Q20), punto de llamada en X10: las pasadas suben según X.
    const t = ejecutar('G00 X10 Z60\nG81 X40 Z50 Q20 R20 C4');
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-013');
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 60);
    esperaNiveles(ps.map((p) => p.nivel), [13.75, 17.5, 21.25, 25, 28.75, 32.5, 36.25, 40]);
    expect(ps.at(-1)).toEqual({ nivel: 40, fin: 50 });
    expect(segs.every((s) => s.idsDuda?.includes('D-013'))).toBe(true);
    const interior: Zona = { a: 'z', b: 'x', sa: 1, sb: -1, inicio: { x: 10, z: 60 }, b0: 40, perfilA: (x) => (x <= 20 ? 20 : 50 - 1.5 * (40 - x)) };
    expect(fueraDeZona(segs, interior)).toEqual([]);
  });

  it('pág. 253 (G70): cotas, C, L y M en pulgadas pasan a mm', () => {
    // X0.5 Z2 Q1 R1 C0.2 L0.05 M0.05 desde X1.5 Z3 → 12,7 / 50,8 / 25,4 / 25,4 / 5,08 / 1,27 / 1,27 mm.
    const t = ejecutar('G70\nG00 X1.5 Z3\nG81 X0.5 Z2 Q1 R1 C0.2 L0.05 M0.05', RADIO);
    expect(tiposIncidencia(t, 2)).toEqual([]);
    const ps = pasadas(t.pasos[2].segmentos, 'z', 'x', 76.2);
    // 38,1 - 13,97 = 24,13 mm con C = 5,08 → 5 pasadas de 4,826.
    esperaNiveles(ps.map((p) => p.nivel), [33.274, 28.448, 23.622, 18.796, 13.97]);
    expect(ps.at(-1)!.fin).toBeCloseTo(52.07, 6);
    expect(t.pasos[2].despues.posicion.x).toBeCloseTo(38.1, 9);
  });

  it('pág. 376: C0 es un error del CNC → cicloInvalido, sin tramos y sin mover', () => {
    const t = ejecutar('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C0 D1 L1 M1');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('376');
    expect(t.pasos[1].segmentos).toEqual([]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 41, y: 0, z: 60 });
  });

  it('pág. 379: el punto de partida a menos de L del punto final según X es un error de posición', () => {
    const t = ejecutar('G00 X30.5 Z60\nG81 X10 Z50 Q30 R20 C4 D1 L1 M1');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('379');
    expect(t.pasos[1].segmentos).toEqual([]);
  });
});

describe('G82 refrentado de tramos rectos (págs. 380-383)', () => {
  // Figura de la pág. 380: perfil de (Z,X) = (10,40) a (R,Q) = (30,10), punto de llamada
  // X50 Z41. Pasadas verticales (según X) que avanzan según Z. Con L1 y M1 el perfil
  // desplazado va de (z11, x41) a (z31, x11): x = 41 - 1,5·(z - 11); desde z = 31, x = 11.
  const finEsperado = (z: number): number => (z >= 31 ? 11 : 41 - 1.5 * (z - 11));
  const zona: Zona = {
    a: 'x', b: 'z', sa: 1, sb: 1, inicio: { x: 50, z: 41 }, b0: 10,
    perfilA: (z) => (z >= 30 ? 10 : 40 - 1.5 * (z - 10)),
  };
  const zonaDesbaste: Zona = { ...zona, b0: 11, perfilA: finEsperado };

  it('pág. 380 y 382: 8 pasadas de 3,75 ≤ C, la última a Z+M, retirada a 45° y vuelta al punto de llamada (pág. 383)', () => {
    const t = ejecutar('G00 X50 Z41\nG82 X40 Z10 Q10 R30 C4 D1 L1 M1');
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'x', 'z', 50);
    esperaNiveles(ps.map((p) => p.nivel), NIVELES);
    esperaNiveles(ps.map((p) => p.fin), NIVELES.map(finEsperado));
    expect(ps.at(-1)).toEqual({ nivel: 11, fin: 41 });
    esperaTramo(segs[0], 'rapido', { x: 50, z: 41 }, { x: 50, z: 37.25 });
    esperaTramo(segs[1], 'lineal', { x: 50, z: 37.25 }, { x: 11, z: 37.25 });
    esperaTramo(segs[2], 'rapido', { x: 11, z: 37.25 }, { x: 12, z: 38.25 });
    esperaTramo(segs[3], 'rapido', { x: 12, z: 38.25 }, { x: 50, z: 38.25 });
    expect(segs).toHaveLength(8 * 4 + 1);
    esperaTramo(segs.at(-1)!, 'rapido', { x: 50, z: 12 }, { x: 50, z: 41 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 50, y: 0, z: 41 });
    expect(segs.every((s) => s.deCiclo === 'G82')).toBe(true);
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('pág. 383: H hace el acabado bajando por Z, siguiendo el perfil y saliendo según Z hasta el punto de llamada', () => {
    const t = ejecutar('G00 X50 Z41\nG82 X40 Z10 Q10 R30 C4 D1 L1 M1 H0.1');
    const segs = t.pasos[1].segmentos;
    const f = segs.slice(32);
    expect(f).toHaveLength(5);
    esperaTramo(f[0], 'rapido', { x: 50, z: 12 }, { x: 50, z: 10 });
    esperaTramo(f[1], 'lineal', { x: 50, z: 10 }, { x: 40, z: 10 });
    esperaTramo(f[2], 'lineal', { x: 40, z: 10 }, { x: 10, z: 30 });
    esperaTramo(f[3], 'lineal', { x: 10, z: 30 }, { x: 10, z: 41 });
    esperaTramo(f[4], 'rapido', { x: 10, z: 41 }, { x: 50, z: 41 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs.slice(0, 32), zonaDesbaste)).toEqual([]);
  });

  it('pág. 380: C0 es un error del CNC → cicloInvalido', () => {
    const t = ejecutar('G00 X50 Z41\nG82 X40 Z10 Q10 R30 C0');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].segmentos).toEqual([]);
  });

  it('pág. 383: el punto de partida a menos de M del punto final según Z es un error de posición', () => {
    const t = ejecutar('G00 X50 Z30.5\nG82 X40 Z10 Q10 R30 C4 L1 M1');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('383');
  });
});

describe('G84 torneado de tramos curvos (págs. 386-389)', () => {
  // Figura de la pág. 386: arco convexo de (Z,X) = (40,0) a (R,Q) = (20,20) con centro
  // en (Z+K, X+I) = (20,0), radio 20. Con L1 y M1 el arco desplazado tiene el centro en
  // (21,1): a la altura x, z = 21 + √(400 - (x-1)²); por encima de x = 21, el escalón z = 21.
  const finEsperado = (x: number): number => (x >= 21 ? 21 : 21 + Math.sqrt(400 - (x - 1) ** 2));
  const zona: Zona = {
    a: 'z', b: 'x', sa: 1, sb: 1, inicio: { x: 31, z: 50 }, b0: 0,
    perfilA: (x) => (x >= 20 ? 20 : 20 + Math.sqrt(400 - x * x)),
  };
  const zonaDesbaste: Zona = { ...zona, b0: 1, perfilA: finEsperado };
  const NIVELES_84 = [27.25, 23.5, 19.75, 16, 12.25, 8.5, 4.75, 1];

  it('pág. 386 y 388: 8 pasadas de 3,75 ≤ C que acaban en el arco desplazado, la última a X+L; vuelta al punto de llamada (pág. 389)', () => {
    const t = ejecutar('G00 X31 Z50\nG84 X0 Z40 Q20 R20 C4 D1 L1 M1 I0 K-20');
    // Con demasías, el arco desplazado es una lectura pendiente (D-016).
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-016');
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 50);
    esperaNiveles(ps.map((p) => p.nivel), NIVELES_84);
    esperaNiveles(ps.map((p) => p.fin), NIVELES_84.map(finEsperado));
    expect(ps.at(-1)).toEqual({ nivel: 1, fin: 41 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 31, y: 0, z: 50 });
    expect(segs.every((s) => s.deCiclo === 'G84')).toBe(true);
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
    // Las pasadas que dependen del arco desplazado llevan la marca.
    expect(marcados(segs, 'D-016').length).toBeGreaterThan(0);
  });

  it('pág. 387: sin D la retirada sigue el arco (G03 en ZX) hasta la pasada anterior', () => {
    const t = ejecutar('G00 X31 Z50\nG84 X0 Z40 Q20 R20 C4 L1 M1 I0 K-20');
    expect(dudas(t)).toEqual(['D-016']);
    const segs = t.pasos[1].segmentos;
    const i = segs.findIndex((s) => s.tipo === 'lineal' && cerca(s.desde.x, 19.75) && cerca(s.hasta.x, 19.75));
    esperaTramo(segs[i], 'lineal', { x: 19.75, z: 50 }, { x: 19.75, z: finEsperado(19.75) });
    const arco = segs[i + 1];
    esperaTramo(arco, 'arco', { x: 19.75, z: finEsperado(19.75) }, { x: 21, z: 21 });
    expect(arco.centro!.x).toBeCloseTo(1, 6);
    expect(arco.centro!.z).toBeCloseTo(21, 6);
    expect(arco.sentido).toBe('antihorario');
    expect(arco.plano).toBe('ZX');
    esperaTramo(segs[i + 2], 'lineal', { x: 21, z: 21 }, { x: 23.5, z: 21 });
    esperaTramo(segs[i + 3], 'rapido', { x: 23.5, z: 21 }, { x: 23.5, z: 50 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('pág. 389: H hace el acabado por el arco programado (centro en X+I, Z+K) y vuelve al punto de llamada', () => {
    const t = ejecutar('G00 X31 Z50\nG84 X0 Z40 Q20 R20 C4 D1 L1 M1 H0.1 I0 K-20');
    const segs = t.pasos[1].segmentos;
    const f = segs.slice(-5);
    esperaTramo(f[0], 'rapido', { z: 50 }, { x: 0, z: 50 });
    esperaTramo(f[1], 'lineal', { x: 0, z: 50 }, { x: 0, z: 40 });
    esperaTramo(f[2], 'arco', { x: 0, z: 40 }, { x: 20, z: 20 });
    expect(f[2].centro).toEqual({ x: 0, y: 0, z: 20 });
    expect(f[2].sentido).toBe('antihorario');
    esperaTramo(f[3], 'lineal', { x: 20, z: 20 }, { x: 31, z: 20 });
    esperaTramo(f[4], 'rapido', { x: 31, z: 20 }, { x: 31, z: 50 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs.slice(0, -5), zonaDesbaste)).toEqual([]);
    // El acabado va por el perfil programado: no depende del arco desplazado.
    expect(marcados(f, 'D-016')).toHaveLength(0);
  });

  it('figura de la pág. 386 sin demasías: arco menor de 180° como en la figura, sin ningún aviso', () => {
    const t = ejecutar('G00 X30 Z50\nG84 X0 Z40 Q20 R20 C4 D1 H0.1 I0 K-20');
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    expect(segs.some((s) => s.idsDuda)).toBe(false);
    expect(fueraDeZona(segs, { ...zona, inicio: { x: 30, z: 50 } })).toEqual([]);
  });

  it('pág. 386: C0 es un error del CNC → cicloInvalido', () => {
    const t = ejecutar('G00 X31 Z50\nG84 X0 Z40 Q20 R20 C0 I0 K-20');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].segmentos).toEqual([]);
  });

  it('pág. 387: un centro (I, K) que no deja el punto final en la circunferencia → arcoIncoherente, sin tramos', () => {
    const t = ejecutar('G00 X31 Z50\nG84 X0 Z40 Q20 R20 C4 I0 K-19');
    expect(tiposIncidencia(t)).toEqual(['arcoIncoherente']);
    expect(t.pasos[1].segmentos).toEqual([]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 31, y: 0, z: 50 });
  });
});

describe('G85 refrentado de tramos curvos (págs. 390-393)', () => {
  // Figura de la pág. 390: arco cóncavo de (Z,X) = (10,40) a (R,Q) = (30,20) con centro
  // en (Z+K, X+I) = (30,40), radio 20. Pasadas según X que avanzan según Z. Con L1 y M1
  // el centro desplazado es (z31, x41): x = 41 - √(400 - (z-31)²); desde z = 31, x = 21.
  const finEsperado = (z: number): number => (z >= 31 ? 21 : 41 - Math.sqrt(400 - (z - 31) ** 2));
  const zona: Zona = {
    a: 'x', b: 'z', sa: 1, sb: 1, inicio: { x: 50, z: 41 }, b0: 10,
    perfilA: (z) => (z >= 30 ? 20 : 40 - Math.sqrt(400 - (z - 30) ** 2)),
  };
  const zonaDesbaste: Zona = { ...zona, b0: 11, perfilA: finEsperado };

  it('pág. 390 y 392: 8 pasadas de 3,75 ≤ C, la última a Z+M; acabado H por el arco y vuelta al punto de llamada (pág. 393)', () => {
    const t = ejecutar('G00 X50 Z41\nG85 X40 Z10 Q20 R30 C4 D1 L1 M1 H0.1 I0 K20');
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-016');
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'x', 'z', 50);
    // Las 8 pasadas de desbaste y la de acabado (en z = Z = 10).
    esperaNiveles(ps.map((p) => p.nivel), [...NIVELES, 10]);
    esperaNiveles(ps.slice(0, 8).map((p) => p.fin), NIVELES.map(finEsperado));
    expect(ps[7]).toEqual({ nivel: 11, fin: 41 });
    const f = segs.slice(-5);
    esperaTramo(f[0], 'rapido', { x: 50 }, { x: 50, z: 10 });
    esperaTramo(f[1], 'lineal', { x: 50, z: 10 }, { x: 40, z: 10 });
    esperaTramo(f[2], 'arco', { x: 40, z: 10 }, { x: 20, z: 30 });
    expect(f[2].centro).toEqual({ x: 40, y: 0, z: 30 });
    expect(f[2].sentido).toBe('antihorario');
    esperaTramo(f[3], 'lineal', { x: 20, z: 30 }, { x: 20, z: 41 });
    esperaTramo(f[4], 'rapido', { x: 20, z: 41 }, { x: 50, z: 41 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 50, y: 0, z: 41 });
    expect(segs.every((s) => s.deCiclo === 'G85')).toBe(true);
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs.slice(0, -5), zonaDesbaste)).toEqual([]);
  });

  it('pág. 391: sin D la retirada sigue el arco hasta la pasada anterior', () => {
    const t = ejecutar('G00 X50 Z41\nG85 X40 Z10 Q20 R30 C4 L1 M1 I0 K20');
    expect(dudas(t)).toEqual(['D-016']);
    const segs = t.pasos[1].segmentos;
    const i = segs.findIndex((s) => s.tipo === 'lineal' && cerca(s.desde.z, 22.25) && cerca(s.hasta.z, 22.25));
    esperaTramo(segs[i + 1], 'arco', { x: finEsperado(22.25), z: 22.25 }, { x: finEsperado(26), z: 26 });
    expect(segs[i + 1].centro!.x).toBeCloseTo(41, 6);
    expect(segs[i + 1].centro!.z).toBeCloseTo(31, 6);
    esperaTramo(segs[i + 2], 'rapido', { z: 26 }, { x: 50, z: 26 });
    expect(fueraDeZona(segs, zona)).toEqual([]);
    expect(fueraDeZona(segs, zonaDesbaste)).toEqual([]);
  });

  it('figura de la pág. 390 sin demasías: sin ningún aviso', () => {
    const t = ejecutar('G00 X50 Z41\nG85 X40 Z10 Q20 R30 C4 D1 H0.1 I0 K20');
    expect(tiposIncidencia(t)).toEqual([]);
    expect(fueraDeZona(t.pasos[1].segmentos, zona)).toEqual([]);
  });

  it('pág. 390: C0 es un error del CNC → cicloInvalido', () => {
    const t = ejecutar('G00 X50 Z41\nG85 X40 Z10 Q20 R30 C0 I0 K20');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].segmentos).toEqual([]);
  });
});

describe('G83 taladrado axial y roscado con macho (págs. 384-385)', () => {
  it('pág. 385 (taladrado): aproximación a D, primer paso D+B, retroceso H, acercamiento a C y vuelta al punto de aproximación', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I20 B8 D2 H3 C1 K50');
    // B no divide a I: el último paso se acorta, lectura pendiente (D-017).
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-017');
    const s = t.pasos[1].segmentos;
    expect(s).toHaveLength(9);
    esperaTramo(s[0], 'rapido', { x: 40, z: 10 }, { x: 0, z: 2 });
    esperaTramo(s[1], 'lineal', { x: 0, z: 2 }, { x: 0, z: -8 });
    esperaTramo(s[2], 'rapido', { z: -8 }, { x: 0, z: -5 });
    esperaTramo(s[3], 'rapido', { z: -5 }, { x: 0, z: -7 });
    esperaTramo(s[4], 'lineal', { z: -7 }, { x: 0, z: -16 });
    esperaTramo(s[5], 'rapido', { z: -16 }, { x: 0, z: -13 });
    esperaTramo(s[6], 'rapido', { z: -13 }, { x: 0, z: -15 });
    // Último paso: hasta la profundidad I (Z - 20), sin pasarse (D-017). Solo él lleva la marca.
    esperaTramo(s[7], 'lineal', { z: -15 }, { x: 0, z: -20 });
    expect(marcados(s, 'D-017')).toEqual([s[7]]);
    esperaTramo(s[8], 'rapido', { z: -20 }, { x: 0, z: 2 });
    expect(s.filter((x) => x.tipo === 'lineal')).toHaveLength(3);
    // Termina en el punto de aproximación (pág. 385).
    expect(t.pasos[1].despues.posicion).toEqual({ x: 0, y: 0, z: 2 });
    expect(s.every((x) => x.deCiclo === 'G83')).toBe(true);
    // Ningún tramo pasa de la profundidad programada.
    expect(s.every((x) => x.hasta.z >= -20 - EPS)).toBe(true);
  });

  it('pág. 384 (figura B>0): si B divide a I no hay ningún aviso y se anula la compensación de radio (G40, pág. 385)', () => {
    const t = ejecutar('G00 X40 Z10\nG41\nG83 X0 Z0 I16 B8 D2 H3 C1');
    expect(t.pasos[1].despues.compRadio).toBe('izquierda');
    expect(tiposIncidencia(t, 2)).toEqual([]);
    expect(t.pasos[2].segmentos.map((x) => [x.tipo, x.hasta.z])).toEqual([
      ['rapido', 2], ['lineal', -8], ['rapido', -5], ['rapido', -7], ['lineal', -16], ['rapido', 2],
    ]);
    expect(t.pasos[2].despues.compRadio).toBe('ninguna');
    expect(t.pasos[2].despues.modalesActivos.get('compRadio')).toBe('G40');
  });

  it('G81 no anula la compensación: sigue con las funciones G de la llamada (pág. 379)', () => {
    const t = ejecutar('G00 X41 Z60\nG42\nG81 X10 Z50 Q30 R20 C4');
    expect(t.pasos[2].despues.compRadio).toBe('derecha');
  });

  it('D-017: B mayor que I (el primer paso se acorta) avisa una sola vez', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I5 B8 D2');
    expect(t.pasos[1].segmentos.map((x) => [x.tipo, x.hasta.z])).toEqual([['rapido', 2], ['lineal', -5], ['rapido', 2]]);
    expect(dudas(t)).toEqual(['D-017']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('primer paso');
  });

  it('D-017: H que pasa del punto de aproximación y C ≥ H (el acercamiento se aleja) avisan en una sola incidencia', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I16 B8 D2 H12 C13');
    const s = t.pasos[1].segmentos;
    expect(s.map((x) => [x.tipo, x.hasta.z])).toEqual([
      ['rapido', 2], ['lineal', -8], ['rapido', 4], ['rapido', 5], ['lineal', -16], ['rapido', 2],
    ]);
    expect(dudas(t)).toEqual(['D-017']);
    expect(marcados(s, 'D-017')).toEqual([s[2], s[3]]);
  });

  it('pág. 385 (G70): C sin programar vale 1 mm también en pulgadas', () => {
    const t = ejecutar('G70\nG00 X1 Z1\nG83 X0 Z0 I1 B0.5 D0.1', RADIO);
    const s = t.pasos[2].segmentos;
    const z = s.map((x) => x.hasta.z);
    // Aproximación 2,54; pasos de 12,7 mm; acercamiento a 1 mm del paso anterior.
    [2.54, -12.7, 2.54, -11.7, -25.4, 2.54].forEach((v, i) => expect(z[i]).toBeCloseTo(v, 9));
    expect(s).toHaveLength(6);
  });

  it('pág. 384: sin H retrocede hasta el punto de aproximación; sin C se acerca a 1 mm', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I20 B8 D2');
    const s = t.pasos[1].segmentos;
    expect(s.map((x) => [x.tipo, x.hasta.z])).toEqual([
      ['rapido', 2], ['lineal', -8], ['rapido', 2], ['rapido', -7], ['lineal', -16],
      ['rapido', 2], ['rapido', -15], ['lineal', -20], ['rapido', 2],
    ]);
  });

  it('pág. 384: B negativa no se dibuja; avisa con D-017 y acaba en el punto de aproximación', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I20 B-8 D2');
    expect(tiposIncidencia(t)).toEqual(['noSimulado']);
    expect(dudas(t)).toEqual(['D-017']);
    expect(t.pasos[1].incidencias[0].detalle).toContain(PENDIENTE);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 0, y: 0, z: 2 });
  });

  it('pág. 384: I negativa taladra en sentido Z positivo', () => {
    const t = ejecutar('G00 X40 Z-30\nG83 X0 Z-10 I-6 B4 D2');
    const s = t.pasos[1].segmentos;
    expect(s.map((x) => [x.tipo, x.hasta.z])).toEqual([
      ['rapido', -12], ['lineal', -6], ['rapido', -12], ['rapido', -7], ['lineal', -4], ['rapido', -12],
    ]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 0, y: 0, z: -12 });
  });

  it('pág. 385 (roscado con macho, B0): entra hasta la profundidad I y sale en avance al punto de aproximación', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I20 B0 D2 K10');
    expect(tiposIncidencia(t)).toEqual([]);
    const s = t.pasos[1].segmentos;
    expect(s).toHaveLength(3);
    esperaTramo(s[0], 'rapido', { x: 40, z: 10 }, { x: 0, z: 2 });
    esperaTramo(s[1], 'lineal', { x: 0, z: 2 }, { x: 0, z: -20 });
    esperaTramo(s[2], 'lineal', { x: 0, z: -20 }, { x: 0, z: 2 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 0, y: 0, z: 2 });
  });

  it('pág. 384: X en diámetros pasa a radio; I, B y D no', () => {
    const t = ejecutar('G00 X80 Z10\nG83 X20 Z0 I20 B8 D2', {});
    const s = t.pasos[1].segmentos;
    esperaTramo(s[0], 'rapido', { x: 40, z: 10 }, { x: 10, z: 2 });
    esperaTramo(s[1], 'lineal', { x: 10, z: 2 }, { x: 10, z: -8 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 10, y: 0, z: 2 });
  });

  it('pág. 384: I0 es un error del CNC → cicloInvalido, sin tramos y sin mover', () => {
    const t = ejecutar('G00 X40 Z10\nG83 X0 Z0 I0 B8 D2');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('384');
    expect(t.pasos[1].segmentos).toEqual([]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 40, y: 0, z: 10 });
  });
});

// ------------------------------------------------------------------ Tarea 1.11

/** Pasadas de roscado (o penetraciones de ranurado): tramos en avance, en orden. */
const avances = (segs: readonly Segmento[]) => segs.filter((s) => s.tipo === 'lineal');
const TAN30 = Math.tan(Math.PI / 6);

describe('G86 roscado longitudinal (págs. 394-397)', () => {
  // Figura de la pág. 394 con rosca exterior cilíndrica: de (Z0, X40) a (R-30, Q40), en
  // radios. Punto de aproximación a D = 2 según X del punto inicial: (Z0, X42).
  it('pág. 395 y 397: B positivo da B, B√2, B√3… con mínimo E; la última de desbaste a I-L, acabado a I y fin en el punto de aproximación', () => {
    const t = ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B1 E0.3 D2 L0.2 C2 A0');
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    // 1, √2, √3; desde ahí el incremento sería < E = 0,3 y se toma E; la última, a I - L = 3,8.
    const r3 = Math.sqrt(3);
    const desbaste = [1, Math.SQRT2, r3, r3 + 0.3, r3 + 0.6, r3 + 0.9, r3 + 1.2, r3 + 1.5, r3 + 1.8, 3.8];
    const ps = avances(segs);
    esperaNiveles(ps.map((s) => 40 - s.desde.x), [...desbaste, 4]);
    expect(ps.every((s) => cerca(s.desde.z, 0) && cerca(s.hasta.z, -30) && cerca(s.desde.x, s.hasta.x))).toBe(true);
    // Movimientos de una pasada (pág. 397): 2.1 rápido a la profundidad, 2.2 roscado,
    // 2.3 retroceso en rápido manteniendo la distancia D hasta el punto de aproximación.
    esperaTramo(segs[0], 'rapido', { x: 50, z: 10 }, { x: 42, z: 0 });
    esperaTramo(segs[1], 'rapido', { x: 42, z: 0 }, { x: 39, z: 0 });
    esperaTramo(segs[2], 'lineal', { x: 39, z: 0 }, { x: 39, z: -30 });
    esperaTramo(segs[3], 'rapido', { x: 39, z: -30 }, { x: 42, z: -30 });
    esperaTramo(segs[4], 'rapido', { x: 42, z: -30 }, { x: 42, z: 0 });
    expect(segs).toHaveLength(1 + 11 * 4);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 42, y: 0, z: 0 });
    // Zona: nunca más hondo que I ni más lejos que el punto de aproximación.
    for (const s of segs.slice(1)) for (const q of muestras(s)) {
      expect(q.x).toBeGreaterThanOrEqual(36 - EPS);
      expect(q.x).toBeLessThanOrEqual(42 + EPS);
      expect(q.z).toBeGreaterThanOrEqual(-30 - EPS);
      expect(q.z).toBeLessThanOrEqual(EPS);
    }
    expect(segs.every((s) => s.deCiclo === 'G86')).toBe(true);
  });

  /**
   * Comprobaciones de la figura de la pág. 394 para G86 (cilíndrica, de Z0 a R-30): cada
   * pasada tiene la longitud de la más honda, la más honda empieza en Z, las entradas se
   * acercan a R al profundizar y ningún punto pasa de R.
   */
  function esperaTraslacion(segs: readonly Segmento[], z0: number, r: number): void {
    const ps = avances(segs);
    const honda = ps.reduce((m, s) => (s.desde.x < m.desde.x ? s : m));
    expect(honda.desde.z).toBeCloseTo(z0, 9);
    for (const s of ps) expect(s.desde.z - s.hasta.z).toBeCloseTo(honda.desde.z - honda.hasta.z, 9);
    const porProfundidad = [...ps].sort((a, b) => b.desde.x - a.desde.x);
    for (let k = 1; k < porProfundidad.length; k++) expect(porProfundidad[k].desde.z).toBeLessThanOrEqual(porProfundidad[k - 1].desde.z + EPS);
    for (const s of segs) for (const q of muestras(s)) expect(q.z).toBeGreaterThanOrEqual(r - EPS);
  }

  it('pág. 394 y 397: con A30 (o sin A) cada pasada se traslada (I − h)·tan A hacia fuera de (R,Q), con entrada radial desde la paralela a D; avisa con D-019; B negativo da B, 2B, 3B…', () => {
    const t = ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B-1 D2 L0.4 C2');
    esperaPendiente(t, 'D-019');
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    const segs = t.pasos[1].segmentos;
    const ps = avances(segs);
    // Desbaste 1, 2, 3 y 3,6 (= I - L); acabado con L > 0 al mismo ángulo, a 4.
    const hs = [1, 2, 3, 3.6, 4];
    esperaNiveles(ps.map((s) => 40 - s.desde.x), hs);
    esperaNiveles(ps.map((s) => s.desde.z), hs.map((h) => (4 - h) * TAN30));
    esperaNiveles(ps.map((s) => s.hasta.z), hs.map((h) => -30 + (4 - h) * TAN30));
    // Entrada (2.1, pág. 397; líneas de trazos de la pág. 394): por la paralela a distancia D
    // hasta encima de la entrada y caída radial.
    esperaTramo(segs[0], 'rapido', { x: 50, z: 10 }, { x: 42, z: 0 });
    esperaTramo(segs[1], 'rapido', { x: 42, z: 0 }, { x: 42, z: 3 * TAN30 });
    esperaTramo(segs[2], 'rapido', { x: 42, z: 3 * TAN30 }, { x: 39, z: 3 * TAN30 });
    esperaTramo(segs[3], 'lineal', { x: 39, z: 3 * TAN30 }, { x: 39, z: -30 + 3 * TAN30 });
    esperaTramo(segs[4], 'rapido', { x: 39, z: -30 + 3 * TAN30 }, { x: 42, z: -30 + 3 * TAN30 });
    esperaTramo(segs[5], 'rapido', { x: 42, z: -30 + 3 * TAN30 }, { x: 42, z: 0 });
    // Las cuatro de desbaste van trasladadas (marca D-019); el acabado, a I, no.
    expect(segs).toHaveLength(1 + 4 * 5 + 4);
    expect(marcados(segs, 'D-019')).toHaveLength(4 * 5);
    esperaTraslacion(segs, 0, -30);
    for (const s of segs.slice(1)) for (const q of muestras(s)) {
      expect(q.x).toBeGreaterThanOrEqual(36 - EPS);
      expect(q.x).toBeLessThanOrEqual(42 + EPS);
      expect(q.z).toBeLessThanOrEqual(3 * TAN30 + EPS);
    }
    expect(t.pasos[1].despues.posicion).toEqual({ x: 42, y: 0, z: 0 });
  });

  it('pág. 394 con A29.5 y B positivo: ninguna pasada pasa de R y la más honda va de Z a R', () => {
    const t = ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B1 E0.1 D2 L0.2 C2 A29.5');
    esperaTraslacion(t.pasos[1].segmentos, 0, -30);
    const ultima = avances(t.pasos[1].segmentos).at(-1)!;
    esperaTramo(ultima, 'lineal', { x: 36, z: 0 }, { x: 36, z: -30 });
  });

  it('pág. 396: A negativo penetra en zig-zag, alternando el flanco en cada pasada, con la misma traslación (I − h)·tan|A|', () => {
    const t = ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I3 B-1 D2 L0.5 C2 A-30');
    const ps = avances(t.pasos[1].segmentos);
    // Pasadas a 1, 2, 2,5 y acabado a 3: la primera hacia fuera, como con A > 0 (D-019).
    esperaNiveles(ps.map((s) => s.desde.z), [2 * TAN30, -1 * TAN30, 0.5 * TAN30, 0]);
    for (const s of ps) expect(s.desde.z - s.hasta.z).toBeCloseTo(30, 9);
    esperaPendiente(t, 'D-019');
  });

  it('pág. 395: L negativo hace el acabado con entrada radial; L0 repite la pasada anterior', () => {
    const radial = avances(ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B-1 D2 L-0.4 C2').pasos[1].segmentos);
    esperaTramo(radial.at(-1)!, 'lineal', { x: 36, z: 0 }, { x: 36, z: -30 });
    const repite = avances(ejecutar('G00 X50 Z10\nG86 X40 Z0 Q40 R-30 I4 B-1 D2 L0 C2').pasos[1].segmentos);
    esperaNiveles(repite.map((s) => 40 - s.desde.x), [1, 2, 3, 4, 4]);
    expect(repite.at(-1)!.desde).toEqual(repite.at(-2)!.desde);
  });

  it('pág. 394 (rosca cónica con salida J): la salida empieza a J de (R,Q) y el retroceso va a la distancia D del tramo; avisa con D-020', () => {
    // Cono de (Z0, X30) a (R-20, Q40): x = 30 - 0,5·z. Aproximación (Z0, X31).
    const t = ejecutar('G00 X40 Z10\nG86 X30 Z0 Q40 R-20 I2 B-1 D1 L0.5 C2 J5 A0');
    esperaPendiente(t, 'D-020');
    const segs = t.pasos[1].segmentos;
    esperaTramo(segs[0], 'rapido', { x: 40, z: 10 }, { x: 31, z: 0 });
    esperaTramo(segs[1], 'rapido', { x: 31, z: 0 }, { x: 29, z: 0 });
    esperaTramo(segs[2], 'lineal', { x: 29, z: 0 }, { x: 36.5, z: -15 });
    esperaTramo(segs[3], 'lineal', { x: 36.5, z: -15 }, { x: 40, z: -20 });
    esperaTramo(segs[4], 'rapido', { x: 40, z: -20 }, { x: 41, z: -20 });
    esperaTramo(segs[5], 'rapido', { x: 41, z: -20 }, { x: 31, z: 0 });
    expect(marcados(segs, 'D-020')).toHaveLength(3); // una salida por pasada (1, 1,5 y acabado a 2)
    // Ningún punto más hondo que I respecto al cono, ni más fuera que D.
    for (const s of segs.slice(1)) for (const q of muestras(s)) {
      const sobre = q.x - (30 - 0.5 * q.z);
      expect(sobre).toBeGreaterThanOrEqual(-2 - EPS);
      expect(sobre).toBeLessThanOrEqual(1 + EPS);
    }
    expect(t.pasos[1].despues.posicion).toEqual({ x: 31, y: 0, z: 0 });
  });

  it('pág. 394: rosca interior (I negativa): la aproximación y las pasadas van hacia el otro lado', () => {
    const t = ejecutar('G00 X10 Z10\nG86 X20 Z0 Q20 R-30 I-2 B-1 D2 L0.5 C2 A0');
    expect(tiposIncidencia(t)).toEqual([]);
    esperaNiveles(avances(t.pasos[1].segmentos).map((s) => s.desde.x), [21, 21.5, 22]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 18, y: 0, z: 0 });
  });

  it('pág. 394: en diámetros X y Q pasan a radio; I, B, D y L ya van en radios', () => {
    const t = ejecutar('G00 X100 Z10\nG86 X80 Z0 Q80 R-30 I4 B-1 D2 L0.4 C2 A0', {});
    esperaNiveles(avances(t.pasos[1].segmentos).map((s) => s.desde.x), [39, 38, 37, 36.4, 36]);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 42, y: 0, z: 0 });
  });

  it('pág. 397: anula la compensación de radio (G40)', () => {
    const t = ejecutar('G00 X50 Z10\nG41\nG86 X40 Z0 Q40 R-30 I4 B-1 D2 L0.4 C2 A0');
    expect(t.pasos[2].despues.compRadio).toBe('ninguna');
  });

  it('págs. 394-396: I0, B0 y C0 son errores del CNC → cicloInvalido', () => {
    for (const [cambio, pag] of [['I0', '394'], ['B0', '395'], ['C0', '396']] as const) {
      const base = { I: 'I4', B: 'B-1', C: 'C2' } as Record<string, string>;
      base[cambio[0]] = cambio;
      const t = ejecutar(`G00 X50 Z10\nG86 X40 Z0 Q40 R-30 ${base.I} ${base.B} D2 L0.4 ${base.C} A0`);
      expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
      expect(t.pasos[1].incidencias[0].detalle).toContain(pag);
      expect(t.pasos[1].segmentos).toEqual([]);
    }
  });
});

describe('G87 roscado frontal (págs. 398-402)', () => {
  // Rosca en la cara Z0, de X40 a Q10 (radios); I positiva: se mecaniza hacia Z negativo.
  it('pág. 398 y 402: pasadas según X a profundidades B, 2B… según Z, acabado a I y fin en el punto de aproximación (D según Z)', () => {
    const t = ejecutar('G00 X50 Z10\nG87 X40 Z0 Q10 R0 I2 B-1 D2 L0.5 C2 A0');
    expect(tiposIncidencia(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    esperaTramo(segs[0], 'rapido', { x: 50, z: 10 }, { x: 40, z: 2 });
    esperaTramo(segs[1], 'rapido', { x: 40, z: 2 }, { x: 40, z: -1 });
    esperaTramo(segs[2], 'lineal', { x: 40, z: -1 }, { x: 10, z: -1 });
    esperaTramo(segs[3], 'rapido', { x: 10, z: -1 }, { x: 10, z: 2 });
    esperaTramo(segs[4], 'rapido', { x: 10, z: 2 }, { x: 40, z: 2 });
    esperaNiveles(avances(segs).map((s) => s.desde.z), [-1, -1.5, -2]);
    expect(segs).toHaveLength(1 + 3 * 4);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 40, y: 0, z: 2 });
    expect(t.pasos[1].despues.compRadio).toBe('ninguna');
  });

  it('pág. 398 y 400: con A30 cada pasada se traslada (I − h)·tan A según X hacia fuera de (R,Q); la más honda va de X a Q; avisa con D-010 y D-019', () => {
    const t = ejecutar('G00 X50 Z10\nG87 X40 Z0 Q10 R0 I2 B-1 D2 L0.5 C2 A30');
    expect(dudas(t).sort()).toEqual(['D-010', 'D-019']);
    const segs = t.pasos[1].segmentos;
    const ps = avances(segs);
    esperaNiveles(ps.map((s) => s.desde.x), [40 + TAN30, 40 + 0.5 * TAN30, 40]);
    esperaNiveles(ps.map((s) => s.hasta.x), [10 + TAN30, 10 + 0.5 * TAN30, 10]);
    // Entrada: por la paralela a distancia D (Z2) y caída según Z (radial en G87).
    esperaTramo(segs[1], 'rapido', { x: 40, z: 2 }, { x: 40 + TAN30, z: 2 });
    esperaTramo(segs[2], 'rapido', { x: 40 + TAN30, z: 2 }, { x: 40 + TAN30, z: -1 });
    for (const s of segs) for (const q of muestras(s)) expect(q.x).toBeGreaterThanOrEqual(10 - EPS);
  });

  it('pág. 398: en diámetros X y Q pasan a radio; I y D van según Z', () => {
    const t = ejecutar('G00 X100 Z10\nG87 X80 Z0 Q20 R0 I2 B-1 D2 L0.5 C2 A0', {});
    esperaTramo(t.pasos[1].segmentos[2], 'lineal', { x: 40, z: -1 }, { x: 10, z: -1 });
  });
});

describe('G88 ranurado en el eje X (págs. 403-404)', () => {
  // Figura de la pág. 403: ranura de (Z0, X30) a (R20, Q20), punto de llamada arriba a la derecha.
  it('pág. 403 y 404: penetraciones con paso igual ≤ C, profundización en avance, retroceso en rápido y vuelta al punto de llamada', () => {
    const t = ejecutar('G00 X50 Z30\nG88 X30 Z0 Q20 R20 C6 D2 K10');
    // La figura acaba la última penetración a la anchura de la cuchilla (NOSEW) de (R,Q);
    // se dibuja hasta R, con la marca y el aviso de D-021.
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-021');
    const segs = t.pasos[1].segmentos;
    expect(marcados(segs, 'D-021')).toEqual(segs.slice(-4, -1));
    const ps = avances(segs);
    // 20 mm con C6 → 4 pasos de 5: penetraciones en Z0, 5, 10, 15 y 20.
    esperaNiveles(ps.map((s) => s.desde.z), [0, 5, 10, 15, 20]);
    expect(ps.every((s) => cerca(s.desde.x, 32) && cerca(s.hasta.x, 20))).toBe(true);
    esperaTramo(segs[0], 'rapido', { x: 50, z: 30 }, { x: 32, z: 0 });
    esperaTramo(segs[2], 'rapido', { x: 20, z: 0 }, { x: 32, z: 0 });
    esperaTramo(segs[3], 'rapido', { x: 32, z: 0 }, { x: 32, z: 5 });
    esperaTramo(segs.at(-1)!, 'rapido', { x: 32, z: 20 }, { x: 50, z: 30 });
    expect(segs).toHaveLength(16);
    for (const s of segs.slice(1, -1)) for (const q of muestras(s)) {
      expect(q.x).toBeGreaterThanOrEqual(20 - EPS);
      expect(q.z).toBeGreaterThanOrEqual(-EPS);
      expect(q.z).toBeLessThanOrEqual(20 + EPS);
    }
    expect(t.pasos[1].despues.posicion).toEqual({ x: 50, y: 0, z: 30 });
    expect(t.pasos[1].despues.compRadio).toBe('ninguna');
  });

  it('pág. 403 y D-009: sin D el ciclo está incompleto (lectura literal), con la duda y el texto de pendiente', () => {
    const t = ejecutar('G00 X50 Z30\nG88 X30 Z0 Q20 R20 C6');
    expect(tiposIncidencia(t)).toEqual(['cicloIncompleto']);
    const inc = t.pasos[1].incidencias[0];
    expect(inc.idDuda).toBe('D-009');
    expect(inc.detalle).toContain('D-009');
    expect(inc.detalle).toContain(PENDIENTE);
    expect(t.pasos[1].segmentos).toEqual([]);
  });

  it('pág. 403: sin C el paso es la anchura de la cuchilla, que no se simula → no se dibuja', () => {
    const t = ejecutar('G00 X50 Z30\nG88 X30 Z0 Q20 R20 D2');
    expect(tiposIncidencia(t)).toEqual(['noSimulado']);
    expect(t.pasos[1].segmentos).toEqual([]);
  });

  it('págs. 403-404: C0, profundidad nula y herramienta a menos de D según X son errores', () => {
    for (const [prog, pag] of [
      ['G00 X50 Z30\nG88 X30 Z0 Q20 R20 C0 D2', '403'],
      ['G00 X50 Z30\nG88 X30 Z0 Q30 R20 C6 D2', '404'],
      ['G00 X31 Z30\nG88 X30 Z0 Q20 R20 C6 D2', '404'],
    ] as const) {
      const t = ejecutar(prog);
      expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
      expect(t.pasos[1].incidencias[0].detalle).toContain(pag);
      expect(t.pasos[1].segmentos).toEqual([]);
    }
  });
});

describe('G89 ranurado en el eje Z (págs. 405-406)', () => {
  // Figura de la pág. 405: ranura frontal de (Z0, X30) a (R-8, Q20); D según Z.
  it('pág. 405 y 406: penetraciones según Z con paso ≤ C (en radios) y vuelta al punto de llamada', () => {
    const t = ejecutar('G00 X50 Z10\nG89 X30 Z0 Q20 R-8 C3 D2');
    expect(tiposIncidencia(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-021');
    const segs = t.pasos[1].segmentos;
    expect(marcados(segs, 'D-021')).toEqual(segs.slice(-4, -1));
    const ps = avances(segs);
    // 10 mm con C3 → 4 pasos de 2,5.
    esperaNiveles(ps.map((s) => s.desde.x), [30, 27.5, 25, 22.5, 20]);
    expect(ps.every((s) => cerca(s.desde.z, 2) && cerca(s.hasta.z, -8))).toBe(true);
    esperaTramo(segs[0], 'rapido', { x: 50, z: 10 }, { x: 30, z: 2 });
    esperaTramo(segs.at(-1)!, 'rapido', { x: 20, z: 2 }, { x: 50, z: 10 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 50, y: 0, z: 10 });
  });

  it('pág. 405: en diámetros X y Q pasan a radio; C va en radios', () => {
    const t = ejecutar('G00 X100 Z10\nG89 X60 Z0 Q40 R-8 C3 D2', {});
    esperaNiveles(avances(t.pasos[1].segmentos).map((s) => s.desde.x), [30, 27.5, 25, 22.5, 20]);
  });

  it('pág. 406: profundidad nula es un error del CNC', () => {
    const t = ejecutar('G00 X50 Z10\nG89 X30 Z0 Q20 R0 C3 D2');
    expect(tiposIncidencia(t)).toEqual(['cicloInvalido']);
  });
});
