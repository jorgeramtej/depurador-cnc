import { describe, expect, it } from 'vitest';
import { simularPieza } from '../../src/material/pieza';
import type { PiezaFresa } from '../../src/material/fresa';
import type { Bruto } from '../../src/validador/regla';
import type { Segmento } from '../../src/nucleo/trayectoria';
import { lin3, perfilCompensado, pos, trazaConComp } from './ayuda';

const PLACA: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
const FRESA = [{ numero: 1, diametro: 10 }];
const CUADRADO: [number, number][] = [[50, 10], [80, 10], [80, 50], [20, 50], [20, 10], [50, 10]]; // empieza y acaba a mitad de una pared
const alt = (p: PiezaFresa, x: number, y: number): number => p.alturaEn(x, y)!;

function simular(pasos: Parameters<typeof trazaConComp>[0], plano: 'XY' | 'ZX' | 'YZ' = 'XY', tabla: { numero: number; diametro?: number }[] = FRESA) {
  const sim = simularPieza(trazaConComp(pasos, plano), PLACA, tabla);
  const e = sim.hasta(null);
  if (e.tipo !== 'fresa') throw new Error('fresa');
  return { sim, e, p: e.pieza };
}

describe('compensación de radio en la fresa', () => {
  it('G41 en un cuadrado antihorario: la fresa va por dentro, la pared queda en el perfil y las esquinas con el radio', () => {
    const { p } = simular(perfilCompensado(CUADRADO, 'izquierda', -3, [10, 10], [10, 10]));
    expect(alt(p, 19.5, 30)).toBe(0); // fuera del perfil
    expect(alt(p, 20.5, 30)).toBeCloseTo(-3);
    expect(alt(p, 29.5, 30)).toBeCloseTo(-3);
    expect(alt(p, 30.5, 30)).toBe(0); // más allá del ancho de la fresa (10)
    expect(alt(p, 50, 10.5)).toBeCloseTo(-3);
    expect(alt(p, 50, 9.5)).toBe(0);
    // Esquina interior redondeada con el radio de la fresa: el rincón queda sin cortar.
    expect(alt(p, 20.4, 10.4)).toBe(0);
    expect(alt(p, 22.5, 12.5)).toBeCloseTo(-3);
  });

  it('G42 en un cuadrado antihorario: la fresa va por fuera y rodea las esquinas', () => {
    const { p } = simular(perfilCompensado(CUADRADO, 'derecha', -3, [10, 5], [10, 5]));
    expect(alt(p, 19.5, 30)).toBeCloseTo(-3);
    expect(alt(p, 20.5, 30)).toBe(0);
    expect(alt(p, 80.5, 30)).toBeCloseTo(-3);
    expect(alt(p, 79.5, 30)).toBe(0);
    expect(alt(p, 50, 9.5)).toBeCloseTo(-3);
    expect(alt(p, 50, 10.5)).toBe(0);
    // La fresa rodea el vértice: el corte acaba redondeado a 10 mm del vértice (un cuadrado desplazado llegaría a (11, 1)).
    expect(alt(p, 11, 1)).toBe(0);
    expect(alt(p, 13, 3)).toBeCloseTo(-3);
    expect(alt(p, 20.4, 10.4)).toBe(0); // y la esquina de la pieza queda viva
  });

  it('G41 y G42 en un cuadrado horario son al revés', () => {
    const horario: [number, number][] = [[50, 10], [20, 10], [20, 50], [80, 50], [80, 10], [50, 10]];
    const dentro = simular(perfilCompensado(horario, 'derecha', -3, [10, 10], [10, 10])).p;
    expect(alt(dentro, 20.5, 30)).toBeCloseTo(-3);
    expect(alt(dentro, 19.5, 30)).toBe(0);
    const fuera = simular(perfilCompensado(horario, 'izquierda', -3, [10, 5], [10, 5])).p;
    expect(alt(fuera, 19.5, 30)).toBeCloseTo(-3);
    expect(alt(fuera, 20.5, 30)).toBe(0);
  });

  const circulo = (r: number): Segmento => ({
    tipo: 'arco', desde: pos(50 + r, 30, -3), hasta: pos(50 + r, 30, -3), centro: pos(50, 30, -3), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 0,
  });
  it('círculo: G41 por dentro y G42 por fuera', () => {
    const entrada = (x: number): Segmento => lin3(x - 10, 30, -3, x, 30, -3, { tipo: 'rapido' });
    const mk = (comp: 'izquierda' | 'derecha') => [
      { segs: [lin3(60, 30, -3, 60, 30, -3, { tipo: 'rapido' })], comp: 'ninguna' as const },
      { segs: [entrada(70)], comp },
      { segs: [circulo(20)], comp },
      { segs: [lin3(70, 30, -3, 75, 30, -3, { tipo: 'rapido' })], comp: 'ninguna' as const },
    ];
    const a = simular(mk('izquierda')).p;
    expect(alt(a, 50 + 19.5, 30)).toBeCloseTo(-3);
    expect(alt(a, 50 + 20.5, 30)).toBe(0);
    expect(alt(a, 50, 30 + 10.5)).toBeCloseTo(-3);
    expect(alt(a, 50, 30 + 9)).toBe(0);
    const b = simular(mk('derecha')).p;
    expect(alt(b, 50 + 19.5, 30)).toBe(0);
    expect(alt(b, 50 + 20.5, 30)).toBeCloseTo(-3);
  });

  it('recta y arco tangente (G42): la pared sigue el perfil en los dos', () => {
    const arco: Segmento = { tipo: 'arco', desde: pos(60, 10, -3), hasta: pos(70, 20, -3), centro: pos(60, 20, -3), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 0 };
    const { p } = simular([
      { segs: [lin3(10, 0, -3, 10, 0, -3, { tipo: 'rapido' })], comp: 'ninguna' },
      { segs: [lin3(10, 0, -3, 20, 10, -3, { tipo: 'rapido' })], comp: 'derecha' },
      { segs: [lin3(20, 10, -3, 60, 10, -3)], comp: 'derecha' },
      { segs: [arco], comp: 'derecha' },
      { segs: [lin3(70, 20, -3, 70, 30, -3, { tipo: 'rapido' })], comp: 'ninguna' },
    ]);
    expect(alt(p, 40, 9.5)).toBeCloseTo(-3);
    expect(alt(p, 40, 10.5)).toBe(0);
    const c = 60 + 10 * Math.cos(-Math.PI / 4), d = 20 + 10 * Math.sin(-Math.PI / 4);
    const n = [Math.cos(-Math.PI / 4), Math.sin(-Math.PI / 4)] as const;
    expect(alt(p, c + n[0] * 0.6, d + n[1] * 0.6)).toBeCloseTo(-3); // fuera del perfil (lado de la fresa)
    expect(alt(p, c - n[0] * 0.6, d - n[1] * 0.6)).toBe(0); // dentro de la pieza
  });

  it('sin compensación (G40) la fresa va por la trayectoria programada', () => {
    const { p } = simular([{ segs: [lin3(10, 30, -3, 90, 30, -3)], comp: 'ninguna' }]);
    expect(alt(p, 50, 30)).toBeCloseTo(-3);
    expect(alt(p, 50, 34.5)).toBeCloseTo(-3);
    expect(alt(p, 50, 35.5)).toBe(0);
  });

  it('la entrada y la salida no desplazan el perfil: la entrada llega al punto compensado', () => {
    const { p } = simular(perfilCompensado(CUADRADO, 'izquierda', -3, [10, 10], [10, 10]));
    // La entrada es un rápido: no corta fuera del perfil.
    expect(alt(p, 15, 12)).toBe(0);
    expect(alt(p, 10, 10)).toBe(0);
  });

  it('un tramo solo en Z dentro del grupo usa la normal del siguiente (se baja ya compensado)', () => {
    const pasos = [
      { segs: [lin3(10, 10, 5, 10, 10, 5, { tipo: 'rapido' })], comp: 'ninguna' as const },
      { segs: [lin3(10, 10, 5, 20, 10, 5, { tipo: 'rapido' })], comp: 'izquierda' as const },
      { segs: [lin3(20, 10, 5, 20, 10, -3)], comp: 'izquierda' as const }, // bajada en Z
      { segs: [lin3(20, 10, -3, 80, 10, -3)], comp: 'izquierda' as const },
      { segs: [lin3(80, 10, -3, 80, 10, 5, { tipo: 'rapido' })], comp: 'izquierda' as const },
      { segs: [lin3(80, 10, 5, 90, 10, 5, { tipo: 'rapido' })], comp: 'ninguna' as const },
    ];
    const { p } = simular(pasos);
    expect(alt(p, 50, 10.5)).toBeCloseTo(-3);
    expect(alt(p, 50, 9.5)).toBe(0);
    expect(alt(p, 22, 12)).toBeCloseTo(-3); // el pozo de bajada está a un radio del perfil, no sobre él
    expect(alt(p, 20.5, 8)).toBe(0);
  });

  it('un arco interior más pequeño que la fresa no cabe: no se quita y se avisa', () => {
    const arco: Segmento = { tipo: 'arco', desde: pos(50, 30, -3), hasta: pos(56, 30, -3), centro: pos(53, 30, -3), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 7 };
    const { e, p } = simular([
      { segs: [lin3(40, 30, -3, 40, 30, -3, { tipo: 'rapido' })], comp: 'ninguna' },
      { segs: [lin3(40, 30, -3, 50, 30, -3, { tipo: 'rapido' })], comp: 'izquierda' },
      { segs: [arco], comp: 'izquierda' },
      { segs: [lin3(56, 30, -3, 60, 30, -3, { tipo: 'rapido' })], comp: 'ninguna' },
    ]);
    expect(e.faltas.map((f) => f.motivo)).toEqual(['noCabe']);
    expect(e.faltas[0]!.texto).toContain('T1');
    expect(e.version).toBe(0);
    expect(alt(p, 53, 30)).toBe(0);
  });

  it('sin diámetro: sinDiametro y nada cambia', () => {
    const { e } = simular(perfilCompensado(CUADRADO, 'izquierda', -3, [10, 10], [10, 10]), 'XY', [{ numero: 1 }]);
    expect(e.faltas.map((f) => f.motivo)).toEqual(['sinDiametro']);
    expect(e.version).toBe(0);
  });

  it('ida y vuelta de hasta() igual que desde cero', () => {
    const pasos = perfilCompensado(CUADRADO, 'derecha', -3, [10, 5], [10, 5]);
    const traza = trazaConComp(pasos);
    const sim = simularPieza(traza, PLACA, FRESA);
    sim.hasta(null);
    for (const k of [3, 0, 5, 2, 6]) {
      const a = sim.hasta(k), b = simularPieza(traza, PLACA, FRESA).hasta(k);
      if (a.tipo !== 'fresa' || b.tipo !== 'fresa') throw new Error('fresa');
      expect(Buffer.from(a.pieza.cotas.buffer).equals(Buffer.from(b.pieza.cotas.buffer))).toBe(true);
    }
  });

  it('2000 tramos compensados en menos de 1 s', () => {
    const n = 2000;
    const v: [number, number][] = [];
    for (let k = 0; k <= n; k++) v.push([50 + 40 * Math.cos((2 * Math.PI * k) / n), 30 + 25 * Math.sin((2 * Math.PI * k) / n)]);
    const pasos = perfilCompensado(v, 'izquierda', -3, [5, 5], [5, 5]);
    const t0 = performance.now();
    const e = simularPieza(trazaConComp(pasos), PLACA, FRESA).hasta(null);
    const ms = performance.now() - t0;
    console.log(`2000 tramos compensados: ${ms.toFixed(0)} ms`);
    expect(e.tipo).toBe('fresa');
    expect(ms).toBeLessThan(1000);
  });
});
