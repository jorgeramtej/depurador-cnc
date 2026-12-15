import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { simularPieza } from '../../src/material/pieza';
import { puntosDelTramo } from '../../src/material/trayectos';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, type Traza } from '../../src/nucleo/interprete';
import type { Segmento } from '../../src/nucleo/trayectoria';
import type { PiezaFresa } from '../../src/material/fresa';

/*
 * Cajeras del Fagor 8055M: G87 (págs. 178-183) y G88 (págs. 184-189). Los programas de los ejemplos son los del manual
 * (págs. 182 y 189); los valores esperados se calculan a mano en cada grupo. El diámetro de la fresa sale de la tabla
 * del alumno (el comentario del ejemplo dice TOR1=6: fresa de Ø12).
 */
const fresa = cargarDialecto('fagor-8055m');
const FRESA12 = [{ numero: 1, diametro: 12 }];

function correr(texto: string, herramientas: { numero: number; diametro?: number }[] = FRESA12) {
  const traza = interpretar(analizar(texto, fresa.sintaxis), fresa, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000, herramientas });
  const segs = traza.pasos.flatMap((p) => p.segmentos);
  const ciclo = segs.filter((s) => s.deCiclo);
  return { traza, segs, ciclo, incidencias: traza.pasos.flatMap((p) => p.incidencias) };
}
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const TEXTO = 'Comportamiento pendiente de validar en la máquina.';

/** Ejemplo 1 de G87 (pág. 182). */
const G87_MANUAL = `T1 D1 M6
G0 G90 X0 Y0 Z0
G87 G98 X90 Y60 Z-48 I-90 J52.5 K37.5 B12 C10 D2 H100 L5 V100 F300 S1000 M03
G80
G90 X0 Y0
M30`;
/** Ejemplo 1 de G88 (pág. 189). */
const G88_MANUAL = `T1 D1 M6
G0 G90 X0 Y0 Z0
G88 G98 G00 G90 X90 Y80 Z-48 I-90 J70 B12 C10 D2 H100 L5 V100 F300 S1000 M03
G80
G90 X0 Y0
M30`;

/** Bajadas del ciclo: tramos rectos en avance que solo cambian la cota del eje longitudinal. */
const bajadas = (ss: Segmento[], eje: 'x' | 'y' | 'z' = 'z'): number[] =>
  ss.filter((s) => s.tipo === 'lineal' && s.desde[eje] !== s.hasta[eje]
    && (['x', 'y', 'z'] as const).filter((o) => o !== eje).every((o) => Math.abs(s.desde[o] - s.hasta[o]) < 1e-9)).map((s) => r4(s.hasta[eje]));

/** Tramos del primer nivel: desde la primera bajada hasta el rápido que separa 1 mm del fondo. */
const primerNivel = (ciclo: Segmento[]): Segmento[] => ciclo.slice(1, ciclo.findIndex((s, i) => i > 0 && s.tipo === 'rapido'));

/** Puntos de la trayectoria de trabajo (avance y arcos) con el centro de la cajera restado. */
function relativos(ss: Segmento[], cx: number, cy: number): { u: number; v: number; z: number }[] {
  return ss.filter((s) => s.tipo !== 'rapido').flatMap((s) => puntosDelTramo(s, 'XY', 0.005)).map((p) => ({ u: p.x - cx, v: p.y - cy, z: p.z }));
}

describe('G87, ejemplo de la pág. 182 (J52,5 K37,5, fresa Ø12)', () => {
  const { ciclo, incidencias, traza } = correr(G87_MANUAL);
  it('rápido a la referencia Z-48 y cuatro bajadas iguales desde la superficie (Z-50): -60, -70, -80 y -90', () => {
    // B12 positivo: pasos iguales y no mayores: (90 − 50) / 12 → 4 pasos de 10. La primera, B + D desde la referencia.
    expect(ciclo[0]).toMatchObject({ tipo: 'rapido', hasta: { x: 90, y: 60, z: -48 } });
    expect(bajadas(ciclo)).toEqual([-60, -70, -80, -90]);
    expect(ciclo.filter((s) => s.tipo === 'lineal').every((s) => s.deCiclo === 'G87')).toBe(true);
  });
  it('entre bajadas, rápido al centro separándose 1 mm; al final, rápido al plano de partida (G98)', () => {
    const rapidos = ciclo.filter((s) => s.tipo === 'rapido').map((s) => [r4(s.hasta.x), r4(s.hasta.y), r4(s.hasta.z)]);
    expect(rapidos).toEqual([[90, 60, -48], [90, 60, -59], [90, 60, -69], [90, 60, -79], [90, 60, -89], [90, 60, 0]]);
    expect(traza.pasos.find((p) => p.segmentos.some((s) => s.deCiclo))?.despues.posicion).toEqual({ x: 90, y: 60, z: 0 });
  });
  it('la espiral sale del centro hacia +X y gira a derechas; la pasada de acabado llega a J − r y K − r', () => {
    const primeras = ciclo.slice(2, 5);
    expect(primeras[0].desde).toEqual({ x: 90, y: 60, z: -60 });
    expect(primeras[0].hasta.x).toBeGreaterThan(90); // hacia +abscisa
    expect(primeras[1].hasta.y).toBeLessThan(60); // baja por ese lado: horario
    const nivel = relativos(primerNivel(ciclo), 90, 60);
    expect(Math.max(...nivel.map((p) => p.u))).toBeCloseTo(46.5); // 52,5 − 6
    expect(Math.max(...nivel.map((p) => p.v))).toBeCloseTo(31.5); // 37,5 − 6
    expect(Math.min(...nivel.map((p) => p.u))).toBeCloseTo(-46.5);
  });
  it('avisa del recorrido recto (D-067) con la frase de pendiente y no hay errores', () => {
    expect(incidencias.filter((i) => i.tipo === 'pendienteValidar').map((i) => i.idDuda)).toEqual(['D-067']);
    expect(incidencias.find((i) => i.idDuda === 'D-067')?.detalle).toContain(TEXTO);
    expect(incidencias.filter((i) => i.tipo !== 'pendienteValidar')).toEqual([]);
  });
  it('G80 anula el ciclo: el último bloque solo posiciona', () => {
    expect(traza.pasos.at(-2)?.despues.ciclo).toBeNull();
    expect(traza.pasos.at(-2)?.segmentos.every((s) => !s.deCiclo)).toBe(true);
  });
});

describe('G88, ejemplo de la pág. 189 (J70, fresa Ø12)', () => {
  const { ciclo, incidencias } = correr(G88_MANUAL);
  it('mismas cuatro bajadas y retroceso al plano de partida', () => {
    expect(bajadas(ciclo)).toEqual([-60, -70, -80, -90]);
    expect(ciclo.at(-1)).toMatchObject({ tipo: 'rapido', hasta: { x: 90, y: 80, z: 0 } });
  });
  it('la espiral es de arcos a derechas y la pasada de acabado llega a J − r = 64', () => {
    const arcos = ciclo.filter((s) => s.tipo === 'arco');
    expect(arcos.every((s) => s.sentido === 'horario' && s.plano === 'XY')).toBe(true);
    const nivel = relativos(primerNivel(ciclo), 90, 80);
    const radios = nivel.map((p) => Math.hypot(p.u, p.v));
    expect(Math.max(...radios)).toBeCloseTo(64, 1);
    expect(Math.max(...radios) + 6).toBeLessThanOrEqual(70 + 1e-6);
  });
  it('solo avisa del recorrido (D-067)', () => {
    expect(incidencias.map((i) => `${i.tipo}:${i.idDuda ?? ''}`)).toEqual(['pendienteValidar:D-067']);
  });
});

describe('profundizaciones (págs. 179 y 185)', () => {
  const base = (b: string, d = 'D2') => `T1 D1 M6\nG0 G90 X0 Y0 Z0\nG87 G98 X90 Y60 Z-48 I-90 J52.5 K37.5 ${b} C10 ${d} L5 F300 S1000 M03\nG80\nM30`;
  it('B negativo: pasos de |B| y el último con el resto', () => {
    expect(bajadas(correr(base('B-12')).ciclo)).toEqual([-62, -74, -86, -90]);
  });
  it('B positivo que no divide: pasos iguales menores que B', () => {
    // (90 − 50) / 15 → 3 pasos de 13,3333.
    expect(bajadas(correr(base('B15')).ciclo)).toEqual([-63.3333, -76.6667, -90]);
  });
  it('D = 0: la superficie está en el plano de referencia', () => {
    // (90 − 48) / 12 → 4 pasos de 10,5.
    expect(bajadas(correr(base('B12', 'D0')).ciclo)).toEqual([-58.5, -69, -79.5, -90]);
  });
  it('G88 con B negativo', () => {
    const t = correr('T1 D1 M6\nG0 G90 X0 Y0 Z0\nG88 G98 X90 Y80 Z-48 I-90 J70 B-12 C10 D2 L5 F300\nG80\nM30');
    expect(bajadas(t.ciclo)).toEqual([-62, -74, -86, -90]);
  });
});

describe('vueltas del vaciado (págs. 179-180 y 185)', () => {
  /** Semiejes distintos de las vueltas de vaciado y de la pasada de acabado en el primer nivel. */
  function tamanos(texto: string, herr = FRESA12): number[] {
    const { ciclo } = correr(texto, herr);
    const u = relativos(primerNivel(ciclo), 90, 60).map((p) => Math.abs(r4(p.u))).filter((v) => v > 0);
    return [...new Set(u)].sort((a, b) => a - b);
  }
  const cab = 'T1 D1 M6\nG0 G90 X0 Y0 Z0\n';
  // J70, K50, Ø12: semiejes del centro 64 y 44; con L5, el vaciado llega a 59 y 39 y el acabado a 64 y 44.
  const prog = (c: string) => `${cab}G87 G98 X90 Y60 Z-48 I-60 J70 K50 B12 ${c} D0 L5 F300\nG80\nM30`;
  it('C positivo: vueltas iguales y no mayores que C', () => {
    // 59 / 10 → 6 vueltas de 9,8333.
    const t = tamanos(prog('C10'));
    expect(t.slice(0, -1).map((v) => r4(v))).toEqual([9.8333, 19.6667, 29.5, 39.3333, 49.1667, 59]);
    expect(t.at(-1)).toBeCloseTo(64);
  });
  it('C negativo: vueltas de |C| y la última con el resto', () => {
    expect(tamanos(prog('C-10')).slice(0, -1)).toEqual([10, 20, 30, 40, 50, 59]);
  });
  it('sin C: 3/4 del diámetro (9 mm), igual que programar C9', () => {
    // 59 / 9 → 7 vueltas de 8,4286.
    const sin = tamanos(prog(''));
    expect(sin).toEqual(tamanos(prog('C9')));
    expect(sin.length).toBe(8);
  });
  it('C mayor que el diámetro o C0: error del CNC (cicloInvalido)', () => {
    for (const c of ['C13', 'C-13', 'C0']) {
      const { ciclo, incidencias } = correr(prog(c));
      expect(ciclo.filter((s) => s.tipo !== 'rapido')).toEqual([]);
      expect(incidencias.map((i) => i.tipo), c).toContain('cicloInvalido');
    }
    expect(correr(prog('C12')).incidencias.map((i) => i.tipo)).not.toContain('cicloInvalido');
  });
  it('G88: C0 y C mayor que el diámetro también dan error', () => {
    for (const c of ['C0', 'C14']) {
      const { incidencias } = correr(`${cab}G88 G98 X90 Y60 Z-48 I-60 J50 B12 ${c} L5 F300\nG80\nM30`);
      expect(incidencias.map((i) => i.tipo), c).toContain('cicloInvalido');
    }
  });
  it('G88: número de vueltas con C positivo, negativo y sin programar', () => {
    // J50, Ø12: centro hasta 44; con L5, vaciado hasta 39. Cada vuelta son dos semicircunferencias.
    const arcos = (c: string): number => correr(`${cab}G88 G98 X90 Y60 Z-48 I-60 J50 B12 ${c} L5 F300\nG80\nM30`).ciclo.filter((s) => s.tipo === 'arco').length;
    // Más la semicircunferencia que cierra la espiral y las 2 del acabado. C10: 4 vueltas (9,75); C-10: 4 vueltas
    // (10, 20, 30, 39); sin C (9): 5 vueltas.
    expect(arcos('C10')).toBe(2 * 4 + 1 + 2);
    expect(arcos('C-10')).toBe(2 * 4 + 1 + 2);
    expect(arcos('')).toBe(2 * 5 + 1 + 2);
  });
});

describe('sentido de giro según el signo de J', () => {
  const cab = 'T1 D1 M6\nG0 G90 X0 Y0 Z0\n';
  /** Área con signo (positiva = antihoraria) de los vértices de la primera vuelta de vaciado de G87. */
  function areaDeLaPrimeraVuelta(j: string): { area: number; haciaX: number } {
    const { ciclo } = correr(`${cab}G87 G98 X90 Y60 Z-48 I-60 J${j} K30 B12 C10 D0 L5 F300\nG80\nM30`);
    const lineales = ciclo.filter((s) => s.tipo === 'lineal' && s.desde.z === s.hasta.z).slice(0, 6);
    const pts = lineales.map((s) => s.hasta).slice(0, 5); // vuelta 1: (a,0)…(a,b) y de nuevo (a,0)
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!; area += (a.x - 90) * (b.y - 60) - (b.x - 90) * (a.y - 60); }
    return { area, haciaX: Math.sign(lineales[0]!.hasta.x - 90) };
  }
  it('G87: J positiva, a derechas desde +X; J negativa, a izquierdas desde −X', () => {
    const mas = areaDeLaPrimeraVuelta('50');
    const menos = areaDeLaPrimeraVuelta('-50');
    expect(mas.area).toBeLessThan(0);
    expect(mas.haciaX).toBe(1);
    expect(menos.area).toBeGreaterThan(0);
    expect(menos.haciaX).toBe(-1);
  });
  it('G88: horario con J positiva y antihorario con J negativa', () => {
    for (const [j, sentido] of [['40', 'horario'], ['-40', 'antihorario']] as const) {
      const { ciclo } = correr(`${cab}G88 G98 X90 Y60 Z-48 I-60 J${j} B12 C10 L5 F300\nG80\nM30`);
      const arcos = ciclo.filter((s) => s.tipo === 'arco');
      expect(arcos.length).toBeGreaterThan(0);
      expect(arcos.every((s) => s.sentido === sentido), j).toBe(true);
    }
  });
  it('el vaciado y la pasada de acabado son simétricos con J de signo contrario', () => {
    const t = (j: string) => correr(`${cab}G87 G98 X90 Y60 Z-48 I-60 J${j} K30 B12 C10 L5 F300\nG80\nM30`).ciclo.filter((s) => s.tipo !== 'rapido');
    const a = t('50'), b = t('-50');
    expect(a.length).toBe(b.length);
    a.forEach((s, i) => { expect(r4(s.hasta.x - 90)).toBe(r4(90 - b[i]!.hasta.x)); expect(r4(s.hasta.y)).toBe(r4(b[i]!.hasta.y)); });
  });
});

describe('envolvente de la trayectoria: más el radio de la fresa da la cajera', () => {
  it('G87: la trayectoria llega a J − r y K − r y no se sale', () => {
    const { ciclo } = correr('T1 D1 M6\nG0 G90 X0 Y0 Z0\nG87 G98 X10 Y20 Z2 I-8 J30 K18 B4 C7 D0 L3 F300\nG80\nM30');
    const p = relativos(ciclo, 10, 20);
    expect(Math.max(...p.map((q) => Math.abs(q.u)))).toBeCloseTo(24);
    expect(Math.max(...p.map((q) => Math.abs(q.v)))).toBeCloseTo(12);
    expect(Math.max(...p.map((q) => Math.abs(q.u)))).toBeLessThanOrEqual(24 + 1e-9);
  });
  it('G88: la trayectoria llega a J − r y no se sale (también con L negativa y sin L)', () => {
    for (const l of ['L5', 'L-5', '']) {
      const { ciclo } = correr(`T1 D1 M6\nG0 G90 X0 Y0 Z0\nG88 G98 X10 Y20 Z2 I-8 J30 B4 C7 D0 ${l} F300\nG80\nM30`);
      const radios = relativos(ciclo, 10, 20).map((q) => Math.hypot(q.u, q.v));
      expect(Math.max(...radios)).toBeCloseTo(24, 1);
      expect(Math.max(...radios)).toBeLessThanOrEqual(24 + 0.01);
    }
  });
  it('sin pasada de acabado (sin L), el vaciado llega a la pared', () => {
    const { ciclo } = correr('T1 D1 M6\nG0 G90 X0 Y0 Z0\nG87 G98 X10 Y20 Z2 I-8 J30 K18 B4 C7 D0 F300\nG80\nM30');
    const p = relativos(ciclo, 10, 20);
    expect(Math.max(...p.map((q) => Math.abs(q.u)))).toBeCloseTo(24);
    expect(Math.max(...p.map((q) => Math.abs(q.v)))).toBeCloseTo(12);
  });
});

describe('material arrancado con simularPieza (pieza.ts)', () => {
  /** Distancia desde (u, v) al rectángulo [−a, a] × [−b, b]. */
  const distRect = (u: number, v: number, a: number, b: number): number => Math.hypot(Math.max(Math.abs(u) - a, 0), Math.max(Math.abs(v) - b, 0));
  function pieza(texto: string, bruto: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }): PiezaFresa {
    const { traza } = correr(texto);
    const est = simularPieza(traza as Traza, { tipo: 'prisma', ...bruto }, [{ numero: 1, diametro: 12 }]).hasta(null);
    if (est.tipo !== 'fresa') throw new Error('se esperaba una pieza de fresa');
    expect(est.faltas).toEqual([]);
    return est.pieza;
  }
  const BRUTO = { min: { x: 0, y: 0, z: -100 }, max: { x: 200, y: 150, z: -50 } };

  it('G87 (ejemplo de la pág. 182): el fondo queda a Z-90 sin islas, la pared en su sitio y la corona intacta', () => {
    const p = pieza(G87_MANUAL, BRUTO);
    let dentro = 0, fuera = 0;
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) {
      const { x, y } = p.centro(ix, iy);
      const z = p.cotas[iy * p.nx + ix]!;
      const u = x - 90, v = y - 60;
      // El fondo llega al borde de la cajera salvo en las esquinas, que deja el radio de la fresa (6 mm).
      if (distRect(u, v, 46.5, 31.5) <= 6 - 1.5 * p.celda) { dentro++; expect(z, `fondo en ${x},${y}`).toBeCloseTo(-90, 3); }
      // Fuera de la cajera (más de una celda de su borde) no se toca nada.
      if (Math.abs(u) > 52.5 + 1.5 * p.celda || Math.abs(v) > 37.5 + 1.5 * p.celda) { fuera++; expect(z, `pared en ${x},${y}`).toBe(-50); }
    }
    expect(dentro).toBeGreaterThan(20000);
    expect(fuera).toBeGreaterThan(20000);
    // La pared queda en su sitio: a una celda del borde, dentro y fuera.
    expect(p.alturaEn(90 + 52.5 - p.celda, 60)).toBeCloseTo(-90, 3);
    expect(p.alturaEn(90 + 52.5 + p.celda, 60)).toBe(-50);
  });

  it('G88 (ejemplo de la pág. 189): el fondo a Z-90 sin islas dentro del círculo y nada fuera', () => {
    const p = pieza(G88_MANUAL, BRUTO);
    let dentro = 0;
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) {
      const { x, y } = p.centro(ix, iy);
      const z = p.cotas[iy * p.nx + ix]!;
      const r = Math.hypot(x - 90, y - 80);
      if (r <= 70 - 1.5 * p.celda) { dentro++; expect(z, `fondo en ${x},${y}`).toBeCloseTo(-90, 3); }
      if (r > 70 + 1.5 * p.celda) expect(z, `pared en ${x},${y}`).toBe(-50);
    }
    expect(dentro).toBeGreaterThan(20000);
  });

  it('G88 con L negativa y C grande (vueltas solapadas justo): sin islas', () => {
    const p = pieza('T1 D1 M6\nG0 G90 X0 Y0 Z0\nG88 G98 X50 Y50 Z2 I-10 J40 B5 C12 D0 L-4 F300 S1000 M03\nG80\nM30', { min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 100, z: 0 } });
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) {
      const { x, y } = p.centro(ix, iy);
      const r = Math.hypot(x - 50, y - 50);
      if (r <= 40 - 1.5 * p.celda) expect(p.cotas[iy * p.nx + ix]!, `${x},${y}`).toBeCloseTo(-10, 3);
      if (r > 40 + 1.5 * p.celda) expect(p.cotas[iy * p.nx + ix]!).toBe(0);
    }
  });

  it('G87 rectangular largo y estrecho (J ≠ K): sin islas', () => {
    const p = pieza('T1 D1 M6\nG0 G90 X0 Y0 Z0\nG87 G98 X50 Y50 Z2 I-6 J45 K12 B3 C9 D0 L2 F300 S1000 M03\nG80\nM30', { min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 100, z: 0 } });
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) {
      const { x, y } = p.centro(ix, iy);
      const u = x - 50, v = y - 50;
      const z = p.cotas[iy * p.nx + ix]!;
      if (distRect(u, v, 39, 6) <= 6 - 1.5 * p.celda) expect(z, `${x},${y}`).toBeCloseTo(-6, 3);
      if (Math.abs(u) > 45 + 1.5 * p.celda || Math.abs(v) > 12 + 1.5 * p.celda) expect(z).toBe(0);
    }
  });
});

describe('G98 y G99, G91, G18, pulgadas y repetición modal', () => {
  const cab = 'T1 D1 M6\nG0 G90 X0 Y0 Z0\n';
  it('G99: el retroceso acaba en el plano de referencia', () => {
    const { ciclo, traza } = correr(`${cab}G87 G99 X90 Y60 Z-48 I-90 J52.5 K37.5 B12 C10 D2 L5 F300\nG80\nM30`);
    expect(ciclo.at(-1)).toMatchObject({ tipo: 'rapido', hasta: { x: 90, y: 60, z: -48 } });
    expect(traza.pasos.find((p) => p.segmentos.some((s) => s.deCiclo))?.despues.posicion.z).toBe(-48);
  });
  it('G91: G87 mide I desde el plano de partida (texto de la pág. 179) y avisa de la figura (D-068)', () => {
    // Partida Z0, G91 Z-48 → referencia −48; I-90 incremental desde la partida → fondo −90.
    const { ciclo, incidencias } = correr(`${cab}G91 G87 G98 X90 Y60 Z-48 I-90 J52.5 K37.5 B12 C10 D2 L5 F300\nG80\nM30`);
    expect(bajadas(ciclo)).toEqual([-60, -70, -80, -90]);
    expect(incidencias.filter((i) => i.tipo === 'pendienteValidar').map((i) => i.idDuda)).toEqual(['D-067', 'D-068']);
  });
  it('G91: G88 mide I desde el plano de referencia (pág. 184), sin duda de I', () => {
    // Referencia −48; I-42 incremental desde la referencia → fondo −90.
    const { ciclo, incidencias } = correr(`${cab}G91 G88 G98 X90 Y80 Z-48 I-42 J70 B12 C10 D2 L5 F300\nG80\nM30`);
    expect(bajadas(ciclo)).toEqual([-60, -70, -80, -90]);
    expect(incidencias.filter((i) => i.tipo === 'pendienteValidar').map((i) => i.idDuda)).toEqual(['D-067']);
  });
  it('G87 con I incremental y la partida igual a la referencia: sin duda de I', () => {
    const { incidencias } = correr(`${cab}G91 G87 G98 X90 Y60 I-40 J52.5 K37.5 B12 C10 D0 L5 F300\nG80\nM30`);
    expect(incidencias.some((i) => i.idDuda === 'D-068')).toBe(false);
  });
  it('G18: el eje longitudinal es Y y J y K son las medias anchuras según Z y X', () => {
    // Plano ZX (G18): abscisa Z, ordenada X, longitudinal Y. Fresa Ø4: centro hasta J−2 = 13 en Z y K−2 = 8 en X.
    const { ciclo } = correr('T1 D1 M6\nG18\nG0 G90 X0 Y0 Z0\nG87 G98 X20 Z30 Y-5 I-25 J15 K10 B10 C3 D0 L2 F300\nG80\nM30', [{ numero: 1, diametro: 4 }]);
    expect(bajadas(ciclo, 'y')).toEqual([-15, -25]);
    const trabajo = ciclo.filter((s) => s.tipo === 'lineal').flatMap((s) => [s.desde, s.hasta]);
    expect(Math.max(...trabajo.map((p) => Math.abs(p.z - 30)))).toBeCloseTo(13);
    expect(Math.max(...trabajo.map((p) => Math.abs(p.x - 20)))).toBeCloseTo(8);
    expect(ciclo.at(-1)).toMatchObject({ tipo: 'rapido', hasta: { x: 20, z: 30, y: 0 } });
  });
  it('G88 con G18: las semicircunferencias van en el plano ZX', () => {
    const { ciclo } = correr('T1 D1 M6\nG18\nG0 G90 X0 Y0 Z0\nG88 G98 X20 Z30 Y-5 I-25 J15 B10 C3 D0 F300\nG80\nM30', [{ numero: 1, diametro: 4 }]);
    const arcos = ciclo.filter((s) => s.tipo === 'arco');
    expect(arcos.length).toBeGreaterThan(0);
    expect(arcos.every((s) => s.plano === 'ZX')).toBe(true);
    const radios = ciclo.filter((s) => s.tipo !== 'rapido').flatMap((s) => puntosDelTramo(s, 'ZX', 0.005)).map((p) => Math.hypot(p.z - 30, p.x - 20));
    expect(Math.max(...radios)).toBeCloseTo(13, 1);
  });
  it('pulgadas (G70): J, K, Z e I en pulgadas; el diámetro de la tabla, en mm', () => {
    // Fresa de 0,25" = 6,35 mm. J1" = 25,4: llega a 25,4 − 3,175 en X.
    const { ciclo } = correr('G70\nT1 D1 M6\nG0 G90 X0 Y0 Z0\nG87 G98 X1 Y1 Z0.1 I-0.5 J1 K0.5 B0.25 C0.1 D0 F10\nG80\nM30', [{ numero: 1, diametro: 6.35 }]);
    expect(bajadas(ciclo).map((z) => r4(z))).toEqual([-2.54, -7.62, -12.7]);
    const p = relativos(ciclo, 25.4, 25.4);
    expect(Math.max(...p.map((q) => Math.abs(q.u)))).toBeCloseTo(25.4 - 3.175, 3);
    expect(Math.max(...p.map((q) => Math.abs(q.v)))).toBeCloseTo(12.7 - 3.175, 3);
  });
  it('repetición modal (pág. 145): el bloque siguiente con X e Y repite la cajera en otro punto', () => {
    const { ciclo } = correr(`${cab}G88 G98 X30 Y30 Z2 I-10 J15 B5 C6 D0 L2 F300\nX100 Y30\nG80\nM30`);
    const descensos = ciclo.filter((s) => s.tipo === 'lineal' && s.desde.z !== s.hasta.z);
    expect(descensos.map((s) => [s.hasta.x, s.hasta.y, r4(s.hasta.z)])).toEqual([[30, 30, -2], [30, 30, -6], [30, 30, -10], [100, 30, -2], [100, 30, -6], [100, 30, -10]]);
    // El segundo ciclo parte de la partida (G98: Z0 de la definición).
    expect(ciclo.filter((s) => s.hasta.x === 100 && s.tipo === 'rapido')[0]?.hasta).toEqual({ x: 100, y: 30, z: 2 });
  });
});

describe('casos sin diámetro o que el CNC rechaza', () => {
  const cab = 'T1 D1 M6\nG0 G90 X0 Y0 Z0\n';
  const g87 = 'G87 G98 X90 Y60 Z-48 I-90 J52.5 K37.5 B12 C10 D2 L5 F300';
  it('sin diámetro en la tabla: no se dibuja y se dice qué falta (no es una duda)', () => {
    for (const tabla of [[], [{ numero: 1 }], [{ numero: 2, diametro: 8 }]]) {
      const { ciclo, incidencias } = correr(`${cab}${g87}\nG80\nM30`, tabla);
      expect(ciclo).toEqual([]);
      const i = incidencias.find((x) => x.tipo === 'noSimulado');
      expect(i?.detalle).toContain('Añade el diámetro de T1 en la tabla de herramientas para dibujar la cajera G87');
      expect(i?.idDuda).toBeUndefined();
    }
  });
  it('G88 sin diámetro: lo mismo', () => {
    const { ciclo, incidencias } = correr(`${cab}G88 G98 X90 Y80 Z-48 I-90 J70 B12 C10 D2 L5 F300\nG80\nM30`, []);
    expect(ciclo).toEqual([]);
    expect(incidencias.find((x) => x.tipo === 'noSimulado')?.detalle).toContain('para dibujar la cajera G88');
  });
  it('sin B (o I, J, K): el ciclo está incompleto', () => {
    for (const falta of ['B12', 'I-90', 'J52.5', 'K37.5']) {
      const { ciclo, incidencias } = correr(`${cab}${g87.replace(falta, '')}\nG80\nM30`);
      expect(ciclo, falta).toEqual([]);
      expect(incidencias.map((i) => i.tipo), falta).toContain('cicloIncompleto');
    }
    expect(correr(`${cab}G88 G98 X90 Y80 Z-48 I-90 J70 C10 F300\nG80\nM30`).incidencias.map((i) => i.tipo)).toContain('cicloIncompleto');
  });
  it('fresa que no cabe: no se dibuja y se explica (D-069)', () => {
    const { ciclo, incidencias } = correr(`${cab}${g87}\nG80\nM30`, [{ numero: 1, diametro: 80 }]);
    expect(ciclo).toEqual([]);
    const i = incidencias.find((x) => x.tipo === 'noSimulado');
    expect(i?.detalle).toContain('no cabe en la cajera rectangular G87');
    expect(i?.idDuda).toBe('D-069');
    const g = correr(`${cab}G88 G98 X90 Y80 Z-48 I-90 J30 B12 C10 D2 L5 F300\nG80\nM30`, [{ numero: 1, diametro: 80 }]);
    expect(g.ciclo).toEqual([]);
    expect(g.incidencias.map((x) => x.tipo)).toContain('noSimulado');
  });
  it('L mayor que lo que queda hasta el centro, B0 y profundidad que no pasa de la superficie: no se dibujan (D-069)', () => {
    for (const cambio of [['L5', 'L50'], ['B12', 'B0'], ['I-90', 'I-49'], ['J52.5', 'J0']] as const) {
      const { ciclo, incidencias } = correr(`${cab}${g87.replace(cambio[0], cambio[1])}\nG80\nM30`);
      expect(ciclo, cambio[1]).toEqual([]);
      expect(incidencias.find((i) => i.tipo === 'noSimulado')?.idDuda, cambio[1]).toBe('D-069');
    }
  });
  it('fresa justo del ancho de la cajera: solo baja en el centro (J = radio)', () => {
    const { ciclo, incidencias } = correr(`${cab}G88 G98 X90 Y80 Z-48 I-60 J6 B12 C10 D0 F300\nG80\nM30`);
    expect(bajadas(ciclo)).toEqual([-60]);
    expect(ciclo.filter((s) => s.tipo === 'arco')).toEqual([]);
    expect(incidencias.some((i) => i.tipo === 'noSimulado')).toBe(false);
  });
});
