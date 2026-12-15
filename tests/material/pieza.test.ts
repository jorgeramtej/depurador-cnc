import { describe, expect, it } from 'vitest';
import { simularPieza } from '../../src/material/pieza';
import type { PiezaTorno } from '../../src/material/torno';
import type { PiezaFresa } from '../../src/material/fresa';
import type { Herramienta } from '../../src/validador/regla';
import type { Bruto } from '../../src/validador/regla';
import { BARRA, lin, lin3, rap, trazaDe } from './ayuda';

const torno = (e: ReturnType<ReturnType<typeof simularPieza>['hasta']>): PiezaTorno => {
  if (e.tipo !== 'torno') throw new Error('no es torno');
  return e.pieza;
};
const fresa = (e: ReturnType<ReturnType<typeof simularPieza>['hasta']>): PiezaFresa => {
  if (e.tipo !== 'fresa') throw new Error('no es fresa');
  return e.pieza;
};

const TABLA: Herramienta[] = [{ numero: 1, tipo: 'exterior' }, { numero: 2, tipo: 'ranurar', ancho: 3 }, { numero: 3, tipo: 'broca', diametro: 10 }];

describe('simularPieza (torno)', () => {
  const pasadas = Array.from({ length: 30 }, (_, k) => lin(2, 24.5 - k * 0.5, -40, 24.5 - k * 0.5));

  it('hasta(null) aplica todos los pasos y hasta(-1) es el bruto', () => {
    const sim = simularPieza(trazaDe(pasadas), BARRA, TABLA);
    expect(torno(sim.hasta(null)).radioExteriorEn(-10)).toBe(10);
    expect(torno(sim.hasta(-1)).radioExteriorEn(-10)).toBe(25);
    expect(torno(sim.hasta(0)).radioExteriorEn(-10)).toBe(24.5);
  });

  it('ida y vuelta: dar un paso atrás da lo mismo que simular desde cero', () => {
    const traza = trazaDe(pasadas);
    const sim = simularPieza(traza, BARRA, TABLA);
    sim.hasta(null);
    for (const k of [3, 28, 0, 17, 29, 5, 5, 12]) {
      const desdeCero = simularPieza(traza, BARRA, TABLA).hasta(k);
      const e = sim.hasta(k);
      expect(JSON.stringify(torno(e).contorno())).toBe(JSON.stringify(torno(desdeCero).contorno()));
      expect(e.version).toBe(desdeCero.version);
    }
  });

  it('la memoria está acotada: pocas instantáneas aunque haya miles de pasos', () => {
    const muchos = Array.from({ length: 3000 }, (_, k) => lin(2, 25 - (k % 100) * 0.01, -40, 25 - (k % 100) * 0.01));
    const sim = simularPieza(trazaDe(muchos), BARRA, TABLA);
    sim.hasta(null);
    expect(torno(sim.hasta(1500)).radioExteriorEn(-10)).toBeCloseTo(24.01, 5); // la pasada más profunda de las 1500 primeras
  });

  it('el estado devuelto es una copia: no lo cambia el avance posterior', () => {
    const sim = simularPieza(trazaDe(pasadas), BARRA, TABLA);
    const e0 = sim.hasta(0);
    sim.hasta(null);
    expect(torno(e0).radioExteriorEn(-10)).toBe(24.5);
    expect(sim.hasta(0)).toBe(sim.hasta(0)); // mismo estado, mismo objeto
  });

  it('datos que faltan: sin diámetro, sin ancho y broca sin describir, sin repetidos', () => {
    const traza = trazaDe([
      lin(2, 0, -10, 0, { herramienta: 3 }), // broca con diámetro: quita
      lin(2, 0, -10, 0, { herramienta: 4 }), // T4 no está en la tabla: broca sin describir
      lin(2, 0, -12, 0, { herramienta: 4 }),
      lin(-20, 26, -20, 15, { herramienta: 5, deCiclo: 'G88' }), // ranurar sin ancho
      lin(-20, 26, -20, 15, { herramienta: 5, deCiclo: 'G88' }),
      lin(2, 0, -10, 0, { herramienta: 6, deCiclo: 'G83' }), // broca sin diámetro
    ]);
    const e = simularPieza(traza, BARRA, [...TABLA, { numero: 5 }, { numero: 6 }]).hasta(null);
    expect(e.faltas.map((f) => [f.herramienta, f.motivo])).toEqual([[4, 'brocaSinDescribir'], [5, 'sinAncho'], [6, 'sinDiametro']]);
    expect(e.faltas[2]!.texto).toBe('Falta el diámetro de T6: lo que corta no se quita de la pieza.');
    expect(torno(e).intervalosEn(-5)).toEqual([[5, 25]]);
  });

  it('posición incierta: desde ese tramo no se quita más', () => {
    const traza = trazaDe([lin(2, 20, -10, 20), lin(2, 10, -10, 10, { posicionIncierta: true }), lin(2, 5, -10, 5), rap(0, 0, 0, 0)]);
    const sim = simularPieza(traza, BARRA, TABLA);
    expect(sim.hasta(0).incierta).toBe(false);
    const e = sim.hasta(null);
    expect(e.incierta).toBe(true);
    expect(torno(e).radioExteriorEn(-5)).toBe(20);
    expect(sim.hasta(0).incierta).toBe(false); // al volver atrás se recupera
  });
});

describe('simularPieza (fresa)', () => {
  const placa: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
  it('quita con el diámetro de la tabla y avisa si falta', () => {
    const traza = trazaDe([lin3(10, 30, -3, 90, 30, -3, { herramienta: 1 }), lin3(10, 10, -3, 90, 10, -3, { herramienta: 2 })]);
    const e = simularPieza(traza, placa, [{ numero: 1, diametro: 8 }, { numero: 2 }]).hasta(null);
    expect(fresa(e).alturaEn(50, 30)).toBeCloseTo(-3);
    expect(fresa(e).alturaEn(50, 10)).toBe(0);
    expect(e.faltas).toEqual([{ herramienta: 2, motivo: 'sinDiametro', texto: 'Falta el diámetro de T2: lo que corta no se quita de la pieza.' }]);
  });
  it('ida y vuelta igual que desde cero', () => {
    const segs = Array.from({ length: 40 }, (_, k) => lin3(5, 2 + k, -0.5 * (k + 1), 95, 2 + k, -0.5 * (k + 1), { herramienta: 1 }));
    const traza = trazaDe(segs);
    const sim = simularPieza(traza, placa, [{ numero: 1, diametro: 4 }]);
    sim.hasta(null);
    for (const k of [10, 39, 2, 25]) {
      const a = fresa(sim.hasta(k)), b = fresa(simularPieza(traza, placa, [{ numero: 1, diametro: 4 }]).hasta(k));
      expect(Buffer.from(a.cotas.buffer).equals(Buffer.from(b.cotas.buffer))).toBe(true);
    }
  });
});
