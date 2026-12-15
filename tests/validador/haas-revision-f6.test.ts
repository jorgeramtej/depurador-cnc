import { describe, expect, it } from 'vitest';
import { depurar } from '../../src/validador/depurar';
import { simularPieza } from '../../src/material/pieza';
import type { IdDialecto } from '../../src/nucleo/tipos';

const correr = (id: IdDialecto, lineas: string[], opciones = {}) => depurar(lineas.join('\n'), id, opciones);
const tramosDe = (r: ReturnType<typeof correr>, linea: number) => r.contexto.traza.pasos.filter((p) => r.contexto.programa.bloques[p.indiceBloque]!.linea === linea).flatMap((p) => p.segmentos);

describe('fresa Haas: la T solo prepara y M06 cambia (pág. 245)', () => {
  const herramientas = [{ numero: 1, diametro: 20 }, { numero: 2, diametro: 4 }];
  it('preseleccionar T2 no cambia la herramienta que corta', () => {
    const r = correr('haas-fresa', ['%', 'O1', 'G21 G90 G17 G54', 'T1 M06', 'T2', 'S1000 M03', 'G43 H01 Z5.', 'G00 X0 Y0', 'G13 I15. F100. Z-5. D01', 'M06', 'G01 X50. F100.', 'M30', '%'], { herramientas });
    const g13 = tramosDe(r, 9);
    expect(Math.max(...g13.map((s) => Math.abs(s.hasta.x)))).toBeCloseTo(5, 6); // 15 − 10
    expect(new Set(g13.map((s) => s.herramienta))).toEqual(new Set([1]));
    expect(tramosDe(r, 11)[0]!.herramienta).toBe(2); // M06 solo: entra la preparada
  });
});

describe('torno Haas: las cotas de G28, G53, G04 y G10 no repiten el ciclo activo', () => {
  it.each(['G53 X0 Z0', 'G04 X1.', 'G28 U0', 'G28 U0 W0', 'G10 L2 P1 Z0'])('%s', (bloque) => {
    for (const ciclo of ['G90 X40. Z-30. F0.2', 'G94 X20. Z-5. F0.2', 'G81 Z-20. R2. F0.1']) {
      const r = correr('haas-torno', ['%', 'O1', 'G18 G21 G40 G99', 'T101', 'G97 S500 M03', 'G00 X52. Z5.', ciclo, bloque, 'M30', '%']);
      expect(tramosDe(r, 8), ciclo).toEqual([]);
      expect(tramosDe(r, 7).length, ciclo).toBeGreaterThan(0);
    }
  });
  it('tras G28 U0 la X queda incierta', () => {
    const r = correr('haas-torno', ['%', 'O1', 'G18 G21 G40 G99', 'G00 X52. Z5.', 'G28 U0', 'M30', '%']);
    expect(r.contexto.traza.pasos.at(-1)!.despues.posicionIncierta.has('x')).toBe(true);
  });
});

describe('fresa con G41: G40 solo en su bloque', () => {
  const pieza = (...salida: string[]) => {
    const bruto = { tipo: 'prisma' as const, min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
    const herramientas = [{ numero: 1, diametro: 10 }];
    const r = correr('fagor-8055m', ['G90 G17 G71 G94 G40 G54', 'T1 D1 M6', 'S1000 M3', 'G0 X-20 Y-20 Z5', 'G1 Z-5 F100', 'G41 G1 X10 Y10', 'X10 Y50', 'X60', 'Y10', 'X10', ...salida, 'M30'], { bruto, herramientas });
    const fin = simularPieza(r.contexto.traza, bruto, herramientas).hasta(null);
    if (fin.tipo !== 'fresa') throw new Error('fresa');
    return (x: number, y: number) => fin.pieza.alturaEn(x, y);
  };
  it.each([[['G40 G1 X-20 Y-20']], [['G40', 'G1 X-20 Y-20']], [['G40', 'G1 Z5', 'G0 X-20 Y-20']]])('%j no come la esquina', (salida) => {
    const z = pieza(...salida);
    for (const [x, y] of [[12, 12], [14, 11], [30, 30]] as const) expect(z(x, y), `${x},${y}`).toBe(0);
    expect(z(30, 7)).toBe(-5);
  });
});
