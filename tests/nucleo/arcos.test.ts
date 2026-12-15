import { describe, it, expect } from 'vitest';
import { calcularArco, type ConvencionArco, type DatosArco } from '../../src/nucleo/arcos';
import { CONVENCION_ARCO_8055T, CONVENCION_ARCO_8055T_G06 } from '../../src/dialectos/fagor-8055t/arcos';

const TOL = 0.01;
const conv: ConvencionArco = { centro: 'incremental', signoRMayor: 'negativo' };
const P = (x: number, y: number, z = 0) => ({ x, y, z });

function arcoXY(extra: Partial<DatosArco>): DatosArco {
  return { desde: P(10, 0), hasta: P(0, 10), plano: 'XY', sentido: 'antihorario', convencion: conv, ...extra };
}

describe('calcularArco: centro por I/J/K', () => {
  it('cuarto de círculo exacto → ok, error 0', () => {
    const r = calcularArco(arcoXY({ centro: { i: -10, j: 0 } }), TOL);
    expect(r).toMatchObject({ ok: true, radio: 10, error: 0 });
    if (r.ok) expect(r.centro).toEqual(P(0, 0));
  });

  it('punto final desplazado 0,02 con tolerancia 0,01 → puntoFueraCircunferencia', () => {
    const r = calcularArco(arcoXY({ hasta: P(0, 10.02), centro: { i: -10, j: 0 } }), TOL);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.motivo).toBe('puntoFueraCircunferencia');
      expect(r.radioInicio).toBeCloseTo(10, 9);
      expect(r.radioFin).toBeCloseTo(10.02, 9);
      expect(r.error).toBeCloseTo(0.02, 9);
    }
  });

  it('punto final desplazado 0,0099 → ok', () => {
    const r = calcularArco(arcoXY({ hasta: P(0, 10.0099), centro: { i: -10, j: 0 } }), TOL);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.error).toBeCloseTo(0.0099, 9);
  });

  it('circunferencia completa (desde = hasta) con centro → ok', () => {
    const r = calcularArco(arcoXY({ hasta: P(10, 0), centro: { i: -10, j: 0 } }), TOL);
    expect(r).toMatchObject({ ok: true, radio: 10, error: 0 });
  });

  it('centro absoluto (G06): mismas cotas que el incremental', () => {
    const r = calcularArco(arcoXY({ centro: { i: 0, j: 0 }, convencion: { ...conv, centro: 'absoluto' } }), TOL);
    expect(r).toMatchObject({ ok: true, radio: 10 });
    if (r.ok) expect(r.centro).toEqual(P(0, 0));
  });

  it('el eje que no es del plano conserva la cota del punto de partida', () => {
    const r = calcularArco(arcoXY({ desde: P(10, 0, 7), hasta: P(0, 10, 7), centro: { i: -10, j: 0 } }), TOL);
    if (r.ok) expect(r.centro.z).toBe(7);
    else throw new Error('debía ser ok');
  });
});

describe('calcularArco: centro por radio R', () => {
  const semi = (extra: Partial<DatosArco>) => arcoXY({ desde: P(-10, 0), hasta: P(10, 0), ...extra });

  it('semicircunferencia con R exacto → ok y centro único en el punto medio', () => {
    for (const sentido of ['horario', 'antihorario'] as const) {
      for (const radio of [10, -10]) {
        const r = calcularArco(semi({ sentido, radio }), TOL);
        expect(r).toMatchObject({ ok: true, radio: 10 });
        if (r.ok) { expect(r.centro.x).toBeCloseTo(0, 9); expect(r.centro.y).toBeCloseTo(0, 9); }
      }
    }
  });

  it('R menor que la mitad de la cuerda → radioPequeno', () => {
    const r = calcularArco(semi({ radio: 9 }), TOL);
    expect(r).toMatchObject({ ok: false, motivo: 'radioPequeno' });
  });

  it('R = 0,05 sobre una cuerda de 0,1 → ok', () => {
    const r = calcularArco(arcoXY({ desde: P(0, 0), hasta: P(0.1, 0), radio: 0.05 }), TOL);
    expect(r).toMatchObject({ ok: true });
  });

  it('con R, el signo elige el arco menor o el mayor (4 arcos de la pág. 296)', () => {
    // Cuerda de (0,0) a (10,0), R = 10: los centros posibles son (5, ±8,66).
    const centro = (sentido: 'horario' | 'antihorario', radio: number) => {
      const r = calcularArco({ desde: P(0, 0), hasta: P(10, 0), plano: 'XY', sentido, radio, convencion: conv }, TOL);
      if (!r.ok) throw new Error('debía ser ok');
      return r.centro.y;
    };
    // Antihorario y arco menor (R+): el centro queda a la izquierda de la cuerda (y > 0).
    expect(centro('antihorario', 10)).toBeCloseTo(8.66, 2);
    expect(centro('antihorario', -10)).toBeCloseTo(-8.66, 2);
    expect(centro('horario', 10)).toBeCloseTo(-8.66, 2);
    expect(centro('horario', -10)).toBeCloseTo(8.66, 2);
  });

  it('signoRMayor positivo invierte la elección', () => {
    const r = calcularArco({ desde: P(0, 0), hasta: P(10, 0), plano: 'XY', sentido: 'antihorario', radio: 10,
      convencion: { ...conv, signoRMayor: 'positivo' } }, TOL);
    if (r.ok) expect(r.centro.y).toBeCloseTo(-8.66, 2); else throw new Error('debía ser ok');
  });

  it('circunferencia completa con R → error (infinitas soluciones, pág. 296)', () => {
    const r = calcularArco(arcoXY({ desde: P(5, 5), hasta: P(5, 5), radio: 10 }), TOL);
    expect(r).toMatchObject({ ok: false, motivo: 'datosInsuficientes' });
  });
});

describe('calcularArco: casos límite', () => {
  it('error exactamente igual a la tolerancia → ok; un poco más → falla', () => {
    expect(calcularArco(arcoXY({ hasta: P(0, 10.01), centro: { i: -10, j: 0 } }), TOL).ok).toBe(true);
    expect(calcularArco(arcoXY({ hasta: P(0, 10.010001), centro: { i: -10, j: 0 } }), TOL).ok).toBe(false);
  });

  it('desde = hasta con I = K = 0 (radio nulo) → radioPequeno', () => {
    const r = calcularArco(arcoXY({ hasta: P(10, 0), centro: { i: 0, j: 0 } }), TOL);
    expect(r).toMatchObject({ ok: false, motivo: 'radioPequeno' });
  });

  it('R corto dentro de la tolerancia: radio = media cuerda y error = déficit', () => {
    const r = calcularArco(arcoXY({ desde: P(-10, 0), hasta: P(10, 0), radio: 9.995 }), TOL);
    expect(r).toMatchObject({ ok: true, radio: 10 });
    if (r.ok) { expect(r.error).toBeCloseTo(0.005, 9); expect(r.centro.x).toBeCloseTo(0, 9); }
    const r2 = calcularArco(arcoXY({ desde: P(0, 0), hasta: P(0.02, 0), radio: 0.001 }), TOL);
    expect(r2).toMatchObject({ ok: true, radio: 0.01 });
    if (r2.ok) expect(r2.error).toBeCloseTo(0.009, 9);
  });
});

describe('calcularArco: datos insuficientes', () => {
  it('sin centro ni R → datosInsuficientes', () => {
    expect(calcularArco(arcoXY({}), TOL)).toMatchObject({ ok: false, motivo: 'datosInsuficientes' });
  });
});

describe('calcularArco: plano ZX del 8055T (manual págs. 297 y 299)', () => {
  // Pág. 297, eje X en radios, punto inicial X40 Z60:
  //   G90 G03 X90 Z110 I50 K0  /  X40 Z160 I0 K50
  const inicio = P(40, 0, 60);
  const medio = P(90, 0, 110);
  const fin = P(40, 0, 160);

  it('G03 X90 Z110 I50 K0 → centro X90 Z60, radio 50 (pág. 297)', () => {
    const r = calcularArco({ desde: inicio, hasta: medio, plano: 'ZX', sentido: 'antihorario', centro: { i: 50, k: 0 }, convencion: CONVENCION_ARCO_8055T }, TOL);
    expect(r).toMatchObject({ ok: true, radio: 50 });
    if (r.ok) { expect(r.centro.x).toBeCloseTo(90, 9); expect(r.centro.z).toBeCloseTo(60, 9); }
  });

  it('segundo arco X40 Z160 I0 K50 → centro X90 Z160 (pág. 297)', () => {
    const r = calcularArco({ desde: medio, hasta: fin, plano: 'ZX', sentido: 'antihorario', centro: { i: 0, k: 50 }, convencion: CONVENCION_ARCO_8055T }, TOL);
    expect(r).toMatchObject({ ok: true, radio: 50 });
    if (r.ok) { expect(r.centro.x).toBeCloseTo(90, 9); expect(r.centro.z).toBeCloseTo(160, 9); }
  });

  it('G03 X90 Z110 R50 da el mismo centro que con I/K (pág. 297)', () => {
    const r = calcularArco({ desde: inicio, hasta: medio, plano: 'ZX', sentido: 'antihorario', radio: 50, convencion: CONVENCION_ARCO_8055T }, TOL);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.centro.x).toBeCloseTo(90, 9); expect(r.centro.z).toBeCloseTo(60, 9); }
  });

  it('segundo bloque con R: X40 Z160 R50 desde X90 Z110 → centro X90 Z160 (pág. 297)', () => {
    const r = calcularArco({ desde: medio, hasta: fin, plano: 'ZX', sentido: 'antihorario', radio: 50, convencion: CONVENCION_ARCO_8055T }, TOL);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.centro.x).toBeCloseTo(90, 9); expect(r.centro.z).toBeCloseTo(160, 9); }
  });

  it('G06 G03 X90 Z110 I90 K60 (centro absoluto) da el mismo arco (pág. 299)', () => {
    const r = calcularArco({ desde: inicio, hasta: medio, plano: 'ZX', sentido: 'antihorario', centro: { i: 90, k: 60 }, convencion: CONVENCION_ARCO_8055T_G06 }, TOL);
    expect(r).toMatchObject({ ok: true, radio: 50 });
    if (r.ok) { expect(r.centro.x).toBeCloseTo(90, 9); expect(r.centro.z).toBeCloseTo(60, 9); }
  });

  it('el mismo arco con G02 y R+ (arco menor) pone el centro al otro lado de la cuerda', () => {
    const r = calcularArco({ desde: inicio, hasta: medio, plano: 'ZX', sentido: 'horario', radio: 50, convencion: CONVENCION_ARCO_8055T }, TOL);
    expect(r.ok).toBe(true);
    // G02 con R+ (arco menor) → centro al otro lado de la cuerda: X40 Z110.
    if (r.ok) { expect(r.centro.x).toBeCloseTo(40, 9); expect(r.centro.z).toBeCloseTo(110, 9); }
  });
});
