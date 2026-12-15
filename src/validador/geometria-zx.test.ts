import { describe, expect, it } from 'vitest';
import type { Segmento } from '../nucleo/trayectoria';
import {
  arcoCortaRectangulo, encoger, extremosArco, extremosTramo, segmentoCortaRectangulo, tramoCortaRectangulo,
  type ArcoZX, type RectanguloZX,
} from './geometria-zx';

const R: RectanguloZX = { zMin: -50, zMax: 0, xMin: -25, xMax: 25 };

describe('segmento contra rectángulo en ZX', () => {
  it('atraviesa, entra, queda fuera y roza el borde', () => {
    expect(segmentoCortaRectangulo({ z: 5, x: 10 }, { z: -60, x: 10 }, R)).toBe(true); // atraviesa
    expect(segmentoCortaRectangulo({ z: 5, x: 30 }, { z: -10, x: 20 }, R)).toBe(true); // entra
    expect(segmentoCortaRectangulo({ z: 5, x: 30 }, { z: 5, x: -30 }, R)).toBe(false); // por delante de la cara
    expect(segmentoCortaRectangulo({ z: 5, x: 30 }, { z: -60, x: 30 }, R)).toBe(false); // por encima
    expect(segmentoCortaRectangulo({ z: 5, x: 25 }, { z: -60, x: 25 }, R)).toBe(true); // borde cerrado
    expect(segmentoCortaRectangulo({ z: 5, x: 25 }, { z: -60, x: 25 }, encoger(R, 0.01))).toBe(false);
  });

  it('un punto (segmento degenerado) cuenta si está dentro', () => {
    expect(segmentoCortaRectangulo({ z: -1, x: 1 }, { z: -1, x: 1 }, R)).toBe(true);
    expect(segmentoCortaRectangulo({ z: 1, x: 1 }, { z: 1, x: 1 }, R)).toBe(false);
  });

  it('admite bordes infinitos (semiplanos)', () => {
    const detras: RectanguloZX = { zMin: -Infinity, zMax: -60, xMin: -Infinity, xMax: Infinity };
    expect(segmentoCortaRectangulo({ z: 0, x: 10 }, { z: -70, x: 10 }, detras)).toBe(true);
    expect(segmentoCortaRectangulo({ z: 0, x: 10 }, { z: -59, x: 100 }, detras)).toBe(false);
    const bajoEje: RectanguloZX = { zMin: -Infinity, zMax: Infinity, xMin: -Infinity, xMax: -0.01 };
    expect(segmentoCortaRectangulo({ z: 0, x: 10 }, { z: 0, x: 0 }, bajoEje)).toBe(false);
    expect(segmentoCortaRectangulo({ z: 0, x: 10 }, { z: 0, x: -1 }, bajoEje)).toBe(true);
  });
});

describe('arcos en ZX', () => {
  // Cuarto de circunferencia de radio 10 con centro en (0, 0): de (10, 0) a (0, 10), antihorario (de Z hacia X).
  const cuarto: ArcoZX = { desde: { z: 10, x: 0 }, hasta: { z: 0, x: 10 }, centro: { z: 0, x: 0 }, sentido: 'antihorario' };
  const resto: ArcoZX = { ...cuarto, sentido: 'horario' };

  it('extremos de un cuarto de arco y de los tres cuartos complementarios', () => {
    expect(extremosArco(cuarto)).toEqual({ zMin: 0, zMax: 10, xMin: 0, xMax: 10 });
    expect(extremosArco(resto)).toEqual({ zMin: -10, zMax: 10, xMin: -10, xMax: 10 });
  });

  it('circunferencia completa (desde = hasta)', () => {
    const c: ArcoZX = { desde: { z: 10, x: 0 }, hasta: { z: 10, x: 0 }, centro: { z: 0, x: 0 }, sentido: 'horario' };
    expect(extremosArco(c)).toEqual({ zMin: -10, zMax: 10, xMin: -10, xMax: 10 });
  });

  it('corta un rectángulo solo si la curva pasa por él', () => {
    const abajo: RectanguloZX = { zMin: -2, zMax: 2, xMin: -12, xMax: -8 };
    expect(arcoCortaRectangulo(cuarto, abajo)).toBe(false);
    expect(arcoCortaRectangulo(resto, abajo)).toBe(true);
    // Rectángulo dentro del círculo sin tocar la curva.
    expect(arcoCortaRectangulo(resto, { zMin: -1, zMax: 1, xMin: -1, xMax: 1 })).toBe(false);
    // Un extremo dentro.
    expect(arcoCortaRectangulo(cuarto, { zMin: 9, zMax: 11, xMin: -1, xMax: 1 })).toBe(true);
    // Semiplano X < 0: solo el arco largo baja del eje.
    const bajoEje: RectanguloZX = { zMin: -Infinity, zMax: Infinity, xMin: -Infinity, xMax: -0.01 };
    expect(arcoCortaRectangulo(cuarto, bajoEje)).toBe(false);
    expect(arcoCortaRectangulo(resto, bajoEje)).toBe(true);
  });
});

describe('tramos de la traza', () => {
  const base = { herramienta: 1, indiceBloque: 0 };
  it('recta y arco en ZX (posiciones internas: X en radio)', () => {
    const recta: Segmento = { ...base, tipo: 'rapido', desde: { x: 30, y: 0, z: 5 }, hasta: { x: 10, y: 0, z: -10 } };
    expect(extremosTramo(recta)).toEqual({ zMin: -10, zMax: 5, xMin: 10, xMax: 30 });
    expect(tramoCortaRectangulo(recta, R)).toBe(true);
    const arco: Segmento = {
      ...base, tipo: 'arco', desde: { x: 0, y: 0, z: 10 }, hasta: { x: 10, y: 0, z: 0 }, centro: { x: 0, y: 0, z: 0 }, sentido: 'horario', plano: 'ZX',
    };
    expect(extremosTramo(arco).xMin).toBeCloseTo(-10);
    expect(tramoCortaRectangulo(arco, { zMin: -Infinity, zMax: Infinity, xMin: -Infinity, xMax: -0.01 })).toBe(true);
  });
});
