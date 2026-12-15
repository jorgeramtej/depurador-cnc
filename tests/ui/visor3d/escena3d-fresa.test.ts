import { describe, expect, it } from 'vitest';
import { contornoEncuadre, encuadre3d, geometria3d, tresDesdeMaquina } from '../../../src/ui/visor3d/escena3d';
import { construirEscena } from '../../../src/ui/visor2d/escena';
import { depurar } from '../../../src/validador/depurar';
import type { Bruto } from '../../../src/validador/regla';

const PRISMA: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
const PROGRAMA = 'G17 G90 G0 X0 Y0 Z50\nT1 M6\nG0 X10 Y10 Z5\nG81 G99 X10 Y10 Z2 I-5 F100\nX40 Y30\nG80\nG0 Z200';
const escena = (plano: 'XY' | 'XZ' = 'XY', bruto?: Bruto) =>
  construirEscena(depurar(PROGRAMA, 'fagor-8055m').contexto.traza, bruto, 'radio', undefined, plano);

describe('geometria3d de la fresa', () => {
  it('el bruto es una caja con las esquinas del prisma, no un cilindro', () => {
    const g = geometria3d(escena('XY', PRISMA));
    expect(g.modo).toBe('fresa');
    expect(g.bruto).toBeUndefined();
    expect(g.amarre).toBeUndefined();
    expect(g.caja).toEqual({ min: [0, -20, -60], max: [100, 0, 0] });
  });
  it('sin bruto no hay caja', () => {
    expect(geometria3d(escena()).caja).toBeUndefined();
  });
  it('la trayectoria es 3D real, igual con la vista XY que con la XZ, y sin girar', () => {
    const a = geometria3d(escena('XY'), 0);
    const b = geometria3d(escena('XZ'), 90);
    expect(b.lineas.map((l) => l.puntos)).toEqual(a.lineas.map((l) => l.puntos));
    const bajada = a.lineas.find((l) => l.puntos.some((p) => p[1] === -5))!;
    // Máquina (10, 10, -5) -> three (x = X, y = Z hacia arriba, z = -Y).
    expect(bajada.puntos).toContainEqual(tresDesdeMaquina({ x: 10, y: 10, z: -5 }));
    expect(tresDesdeMaquina({ x: 10, y: 20, z: -5 })).toEqual([10, -5, -20]);
  });
  it('encuadre: las 8 esquinas del bruto y los avances, sin la retirada lejana', () => {
    const e = encuadre3d(escena('XY', PRISMA));
    const c = contornoEncuadre(e);
    expect(c).toHaveLength(8);
    const ys = c.map((p) => p[1]);
    expect(Math.max(...ys)).toBeLessThan(100);
    expect(Math.min(...ys)).toBeLessThanOrEqual(-20);
    expect(e.radio).toBeGreaterThan(50);
  });
  it('el torno no cambia de modo', () => {
    const t = construirEscena(depurar('G0 X10 Z5', 'fagor-8055t').contexto.traza, undefined, 'diametro');
    expect(geometria3d(t).modo).toBe('revolucion');
  });
});

describe('torno con fresa elegida y al revés: la 3D no se rompe', () => {
  it('un programa de torno con el plano de fresa y uno de fresa con el del torno dan geometría finita', () => {
    const torno = depurar('G90 G0 X60 Z5\nT1.1\nG1 X40 Z-20 F0.2\nG0 X100 Z100', 'fagor-8055m').contexto.traza;
    const cil: Bruto = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 0, zAmarre: -60 };
    const a = construirEscena(torno, cil, 'diametro', undefined, 'XY');
    const fresa = depurar(PROGRAMA, 'fagor-8055t').contexto.traza;
    const b = construirEscena(fresa, PRISMA, 'diametro', undefined, 'ZX');
    for (const e of [a, b]) {
      const g = geometria3d(e);
      expect(g.lineas.every((l) => l.puntos.every((p) => p.every(Number.isFinite)))).toBe(true);
      const c = contornoEncuadre(encuadre3d(e));
      expect(c.every((p) => p.every(Number.isFinite))).toBe(true);
    }
    expect(geometria3d(a).caja).toBeUndefined();
  });
});
