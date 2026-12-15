import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { simularPieza } from '../../src/material/pieza';
import { puntosDelTramo } from '../../src/material/trayectos';
import { interpretar, type Traza } from '../../src/nucleo/interprete';
import { analizar } from '../../src/nucleo/parser';

/*
 * G12 y G13 de la fresa Haas (manual HAAS-FRESA, págs. 368-370): ejemplos O60121 y O60131 en pulgadas. La fresa del primero
 * es de 0,25" (6,35 mm) y la del segundo de 0,5" (12,7 mm); el diámetro llega por la tabla del alumno, en mm.
 */
const haas = cargarDialecto('haas-fresa');
const mm = (v: number): number => v * 25.4;
function correr(texto: string, herramientas: { numero: number; diametro?: number }[] = [{ numero: 1, diametro: 6.35 }]) {
  const traza = interpretar(analizar(texto, haas.sintaxis), haas, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000, herramientas });
  const ciclo = traza.pasos.flatMap((p) => p.segmentos).filter((s) => s.deCiclo);
  return { traza, ciclo, incidencias: traza.pasos.flatMap((p) => p.incidencias) };
}
const radiosDe = (ss: ReturnType<typeof correr>['ciclo'], cx: number, cy: number): number[] =>
  [...new Set(ss.filter((s) => s.tipo === 'arco').map((s) => Math.round(Math.hypot(s.desde.x - cx, s.desde.y - cy) * 1e4) / 1e4))].sort((a, b) => a - b);

const O60121 = `G20
T1 M06
G00 G90 G40 G49 G54
G00 G54 X0 Y0
S1000 M03
G43 H01 Z0.1
M08
G12 I0.75 F10. Z-1.2 D01
G00 Z0.1
X5.
G12 I0.3 K1.5 Q1. F10. Z-1.2 D01
G00 Z0.1
X10.
G13 I1.5 F10. Z-1.2 D01
G00 Z0.1
X15.
G13 I0.3 K1.5 Q0.3 F10. Z-1.2 D01
G00 Z0.1 M09
M30`;

describe('O60121 (pág. 369)', () => {
  const { ciclo, incidencias, traza } = correr(O60121);
  const g = (c: string, n = 0) => {
    const por: typeof ciclo[] = [];
    let actual: typeof ciclo = [];
    for (const p of traza.pasos) {
      const s = p.segmentos.filter((x) => x.deCiclo === c);
      if (s.length) { por.push(s); actual = s; }
    }
    void actual;
    return por[n]!;
  };
  it('cuatro cavidades en X0, X5, X10 y X15, a la profundidad Z-1,2"', () => {
    const centros = ciclo.filter((s) => s.tipo === 'lineal' && s.desde.z !== s.hasta.z);
    expect(centros.map((s) => [s.hasta.x / 25.4, s.hasta.z / 25.4])).toEqual([[0, -1.2], [5, -1.2], [10, -1.2], [15, -1.2]]);
  });
  it('solo I: un círculo de radio I − r (0,75" − 0,125") y sentido horario en G12', () => {
    expect(radiosDe(g('G12', 0), 0, 0)).toEqual([Math.round((mm(0.75) - 3.175) * 1e4) / 1e4]);
    expect(g('G12', 0).filter((s) => s.tipo === 'arco').every((s) => s.sentido === 'horario')).toBe(true);
  });
  it('I, K y Q: círculos de 0,3", 1,3" y 1,5" (acabado en K); antihorario en G13', () => {
    const esperado = [0.3, 1.3, 1.5].map((v) => Math.round((mm(v) - 3.175) * 1e4) / 1e4);
    expect(radiosDe(g('G12', 1), mm(5), 0)).toEqual(esperado);
    expect(radiosDe(g('G13', 1), mm(15), 0)).toEqual([0.3, 0.6, 0.9, 1.2, 1.5].map((v) => Math.round((mm(v) - 3.175) * 1e4) / 1e4));
    expect(g('G13', 0).filter((s) => s.tipo === 'arco').every((s) => s.sentido === 'antihorario')).toBe(true);
  });
  it('acaba en el centro a la profundidad (los ejemplos retiran con G00 Z0.1) y avisa de D-070', () => {
    expect(traza.pasos.find((p) => p.segmentos.some((s) => s.deCiclo))?.despues.posicion).toMatchObject({ x: 0, y: 0 });
    expect(incidencias.filter((i) => i.tipo === 'pendienteValidar').map((i) => i.idDuda)).toContain('D-070');
    expect(incidencias.filter((i) => i.tipo !== 'pendienteValidar')).toEqual([]);
  });
});

describe('O60131 (pág. 370): G13 con G91 y L4', () => {
  const prog = `G20
T1 M06
G00 G90 G40 G49 G54
G00 G54 X0 Y0
S1000 M03
G43 H01 Z0.1
G13 G91 Z-.5 I.400 K2.0 Q.400 L4 D01 F20.
G00 G90 Z0.1 M09
M30`;
  const { ciclo, traza } = correr(prog, [{ numero: 1, diametro: 12.7 }]);
  it('cuatro repeticiones, cada una 0,5" más abajo', () => {
    const bajadas = ciclo.filter((s) => s.tipo === 'lineal' && s.desde.z !== s.hasta.z && s.desde.x === 0).map((s) => Math.round(s.hasta.z / 25.4 * 1e4) / 1e4);
    expect(bajadas).toEqual([-0.4, -0.9, -1.4, -1.9]);
  });
  it('cinco círculos por repetición (0,4, 0,8, 1,2, 1,6 y 2,0")', () => {
    expect(ciclo.filter((s) => s.tipo === 'arco')).toHaveLength(4 * 5 * 2);
    expect(radiosDe(ciclo, 0, 0)).toEqual([0.4, 0.8, 1.2, 1.6, 2.0].map((v) => Math.round((mm(v) - 6.35) * 1e4) / 1e4));
  });
  it('la envolvente más el radio da el círculo programado y no se sale', () => {
    const rmax = Math.max(...ciclo.filter((s) => s.tipo !== 'rapido').flatMap((s) => puntosDelTramo(s, 'XY', 0.005)).map((q) => Math.hypot(q.x, q.y)));
    expect(rmax + 6.35).toBeCloseTo(mm(2.0), 3);
  });
  it('con G91 el último paso deja la herramienta en el centro', () => {
    expect(traza.pasos.find((p) => p.segmentos.some((s) => s.deCiclo))!.despues.posicion.z / 25.4).toBeCloseTo(-1.9);
  });
});

describe('D, sentido y material', () => {
  const cab = 'G21\nT1 M06\nG00 G90 G54 X50 Y50\nS1000 M03\nG43 H01 Z2.\n';
  it('D0: sin corrección, la trayectoria es la programada; D del último bloque si falta', () => {
    expect(radiosDe(correr(`${cab}G12 I10. F100. Z-3. D0\nM30`).ciclo, 50, 50)).toEqual([10]);
    expect(radiosDe(correr(`${cab}G12 I10. F100. Z-3. D1\nG00 Z2.\nG12 I10. F100. Z-5.\nM30`, [{ numero: 1, diametro: 6 }]).ciclo, 50, 50)).toEqual([7]);
  });
  it('sin D nunca programado: no se dibuja y se avisa (D-070)', () => {
    const { ciclo, incidencias } = correr(`${cab}G12 I10. F100. Z-3.\nM30`);
    expect(ciclo).toEqual([]);
    expect(incidencias.find((i) => i.tipo === 'noSimulado')?.idDuda).toBe('D-070');
  });
  it('sin diámetro en la tabla: noSimulado con el mensaje de qué falta', () => {
    const { ciclo, incidencias } = correr(`${cab}G13 I10. F100. Z-3. D1\nM30`, []);
    expect(ciclo).toEqual([]);
    expect(incidencias.find((i) => i.tipo === 'noSimulado')?.detalle).toContain('Añade el diámetro de T1 en la tabla de herramientas');
  });
  it('parámetros que el manual no admite', () => {
    const t = (b: string) => correr(`${cab}${b}\nM30`, [{ numero: 1, diametro: 6 }]).incidencias.map((i) => i.tipo);
    expect(t('G12 I2. F100. Z-3. D1')).toContain('cicloInvalido'); // I ≤ radio de la herramienta
    expect(t('G12 I10. Q2. F100. Z-3. D1')).toContain('cicloInvalido'); // Q sin K
    expect(t('G12 I10. K8. Q2. F100. Z-3. D1')).toContain('cicloInvalido'); // K ≤ I
    expect(t('G12 I5. K10. F100. Z-3. D1')).toContain('noSimulado'); // K sin Q
    expect(t('G12 I5. F100. Z-3. D1 L0')).toContain('noSimulado');
    expect(t('G12 F100. Z-3. D1')).toContain('cicloIncompleto');
    expect(t('G18\nG12 I5. F100. Z-3. D1')).toContain('noSimulado');
  });
  it('material: cavidad con I, K y Q sin islas, fondo a Z-3 y pared en su sitio', () => {
    const { traza } = correr(`${cab}G12 I4. K20. Q4. F100. Z-3. D1\nM30`, [{ numero: 1, diametro: 6 }]);
    const est = simularPieza(traza as Traza, { tipo: 'prisma', min: { x: 0, y: 0, z: -10 }, max: { x: 100, y: 100, z: 0 } }, [{ numero: 1, diametro: 6 }]).hasta(null);
    if (est.tipo !== 'fresa') throw new Error('fresa');
    const p = est.pieza;
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) {
      const { x, y } = p.centro(ix, iy);
      const r = Math.hypot(x - 50, y - 50);
      const z = p.cotas[iy * p.nx + ix]!;
      if (r <= 20 - 1.5 * p.celda) expect(z, `${x},${y}`).toBeCloseTo(-3, 3);
      if (r > 20 + 1.5 * p.celda) expect(z).toBe(0);
    }
  });
  it('solo I: la corona queda y la isla central permanece más allá de r', () => {
    const { traza } = correr(`${cab}G13 I20. F100. Z-3. D1\nM30`, [{ numero: 1, diametro: 6 }]);
    const est = simularPieza(traza as Traza, { tipo: 'prisma', min: { x: 0, y: 0, z: -10 }, max: { x: 100, y: 100, z: 0 } }, [{ numero: 1, diametro: 6 }]).hasta(null);
    if (est.tipo !== 'fresa') throw new Error('fresa');
    expect(est.pieza.alturaEn(50, 50 + 10)).toBe(0); // isla; solo la entrada recta por +X (D-070) la ranura
    expect(est.pieza.alturaEn(50 + 17, 50)).toBeCloseTo(-3, 3);
    expect(est.pieza.alturaEn(50 + 21, 50)).toBe(0);
  });
});
