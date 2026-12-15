// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { contextoM, validarCon } from './ayuda';
import { E060 } from '../../src/validador/reglas/E060-rapido-en-el-bruto';

describe('figura de E060 en la fresa', () => {
  it('dibuja el corte XZ con el material, el rápido y el punto del choque, y la leyenda X/Z', () => {
    const ctx = { ...contextoM('G90 G71 G17 G94 G54\nG00 X-10 Y-10 Z5\nG00 X20 Y20 Z-5\nM30\n'), bruto: { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } } as const };
    const svg = validarCon(E060, ctx)[0]!.figura!();
    for (const p of ['bruto', 'material', 'rapido', 'interseccion', 'final-rapido']) expect(svg.querySelector(`[data-papel="${p}"]`), p).not.toBeNull();
    expect(svg.querySelector('[data-papel="eje-z"]')?.textContent).toBe('+X');
    expect(svg.querySelector('[data-papel="eje-x"]')?.textContent).toBe('+Z');
    expect(svg.querySelector('title')?.textContent).toBe('Rápido que entra en el bruto');
  });
});
