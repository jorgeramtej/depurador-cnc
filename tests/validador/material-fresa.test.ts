import { describe, expect, it } from 'vitest';
import type { Segmento } from '../../src/nucleo/trayectoria';
import { MaterialFresa } from '../../src/validador/material-fresa';

const bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } } as const;
const seg = (desde: [number, number, number], hasta: [number, number, number], tipo: Segmento['tipo'] = 'lineal'): Segmento => ({
  tipo, desde: { x: desde[0], y: desde[1], z: desde[2] }, hasta: { x: hasta[0], y: hasta[1], z: hasta[2] }, herramienta: 1, indiceBloque: 0,
});

describe('MaterialFresa', () => {
  it('al empezar hay material bajo la cara superior y no por encima ni fuera del prisma', () => {
    const m = new MaterialFresa(bruto);
    expect(m.hayMaterialEn({ x: 50, y: 30, z: -5 })).toBe(true);
    expect(m.hayMaterialEn({ x: 50, y: 30, z: 2 })).toBe(false);
    expect(m.hayMaterialEn({ x: 150, y: 30, z: -5 })).toBe(false);
    expect(m.hayMaterialEn({ x: 50, y: 30, z: -25 })).toBe(false);
  });

  it('una cajera cortada deja pasar un rápido por ella; el material sin cortar, no', () => {
    const m = new MaterialFresa(bruto);
    m.cortar(seg([10, 10, 5], [10, 10, -10]), 5); // penetración
    m.cortar(seg([10, 10, -10], [40, 10, -10]), 5); // ranura
    expect(m.primerChoque({ x: 10, y: 10, z: -5 }, { x: 40, y: 10, z: -5 })).toBeNull();
    expect(m.primerChoque({ x: 10, y: 10, z: -10 }, { x: 40, y: 10, z: -10 })).toBeNull();
    const c = m.primerChoque({ x: 10, y: 10, z: -5 }, { x: 10, y: 40, z: -5 });
    expect(c).not.toBeNull();
    expect(c!.entra).toBe(true);
    expect(c!.dudoso).toBe(false);
  });

  it('más profundo que lo cortado sigue chocando', () => {
    const m = new MaterialFresa(bruto);
    m.cortar(seg([10, 10, -5], [40, 10, -5]), 3);
    expect(m.primerChoque({ x: 20, y: 10, z: -4 }, { x: 20, y: 10, z: -12 })?.punto.z).toBeLessThan(-5);
  });

  it('tras un corte con herramienta sin diámetro, cualquier choque es dudoso, sin umbral de distancia', () => {
    const m = new MaterialFresa(bruto);
    expect(m.sinDiametro).toBeUndefined();
    m.cortar(seg([10, 10, -5], [40, 10, -5]), undefined);
    expect(m.sinDiametro).toEqual({ herramienta: 1 });
    expect(m.primerChoque(undefined, { x: 25, y: 14, z: -3 })?.dudoso).toBe(true);
    expect(m.primerChoque(undefined, { x: 25, y: 50, z: -3 })?.dudoso).toBe(true);
  });

  it('sin cortes de herramienta sin diámetro, el choque no es dudoso', () => {
    const m = new MaterialFresa(bruto);
    m.cortar(seg([10, 10, -5], [40, 10, -5]), 3);
    expect(m.primerChoque(undefined, { x: 25, y: 50, z: -3 })?.dudoso).toBe(false);
  });

  it('un arco corta a lo largo de su recorrido', () => {
    const m = new MaterialFresa(bruto);
    const arco: Segmento = { ...seg([50, 10, -5], [50, 10, -5], 'arco'), centro: { x: 50, y: 30, z: -5 }, sentido: 'antihorario', plano: 'XY' };
    m.cortar(arco, 1);
    expect(m.alturaEn(70, 30)).toBeLessThanOrEqual(-5);
    expect(m.alturaEn(50, 30)).toBe(0);
  });
});
